import { test } from "node:test";
import assert from "node:assert/strict";
import { registerHooks } from "node:module";

// Existing bundler-style extensionless TS imports are resolved for Node's test runner.
registerHooks({
  resolve(specifier, context, next) {
    try { return next(specifier, context); }
    catch (error) {
      if (error.code === "ERR_MODULE_NOT_FOUND" && specifier.startsWith(".") && !/\.[a-z]+$/i.test(specifier)) {
        return next(specifier + ".ts", context);
      }
      throw error;
    }
  },
});
const { createDemoSegyDataset } = await import("../src/lib/seismic/demo.ts");
const { parseSegy } = await import("../src/lib/seismic/segy.ts");
const { boxBlur, agc, medianFilter, frequencyBands, envelope, computeStats } = await import("../src/lib/seismic/processing.ts");

test("deterministic synthetic seismic and non-destructive processing", () => {
  const { grid } = createDemoSegyDataset(32, 64);
  const original = grid.data.slice();
  assert.deepEqual(original, createDemoSegyDataset(32, 64).grid.data);
  const bands = frequencyBands(grid, 0.1, 0.3);
  for (const result of [boxBlur(grid, 2), agc(grid, 9), medianFilter(grid, 3, "both"), envelope(grid), bands.low, bands.mid, bands.high]) {
    assert.equal(result.data.length, 32 * 64);
    assert.ok(result.data.every(Number.isFinite));
  }
  assert.deepEqual(grid.data, original);
  assert.ok(computeStats(grid));
});

test("synthetic IEEE SEG-Y import: sampling, trace order, normalization", () => {
  const b = new ArrayBuffer(3600 + 2 * (240 + 3 * 4));
  const view = new DataView(b);
  view.setUint16(3216, 2000);
  view.setUint16(3220, 3);
  view.setUint16(3224, 5);
  for (let t = 0; t < 2; t++) {
    for (let s = 0; s < 3; s++) view.setFloat32(3600 + t * 252 + 240 + 4 * s, t * 3 + s);
  }
  const parsed = parseSegy(b);
  assert.equal(parsed.traces, 2);
  assert.equal(parsed.samples, 3);
  assert.equal(parsed.msPerSample, 2);
  assert.equal(parsed.metadata.sampleFormat, 5);
  [0, 0.6, 0.2, 0.8, 0.4, 1].forEach((value,i) => assert.ok(Math.abs(parsed.grid.data[i] - value) < 1e-6));
});
