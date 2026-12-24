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

const { temporalSpectrum, temporalBandpass, fkFilter, temporalRgb } = await import("../src/lib/seismic/spectral.ts");
const { trackHorizon, discontinuity } = await import("../src/lib/seismic/interpretation.ts");
const { encodeDerivedSegy } = await import("../src/lib/seismic/export.ts");
const makeGrid = (w,h,fn)=>({width:w,height:h,data:Float32Array.from({length:w*h},(_,i)=>fn(i%w,Math.floor(i/w)))});
const projection = (g,fn)=>g.data.reduce((sum,v,i)=>sum+(v-.5)*fn(i%g.width,Math.floor(i/g.width)),0)*2/g.data.length;

test("temporal PSD locates a known frequency in Hz, band-pass rejects out-of-band signal",()=>{
  const lo=(x,y)=>Math.sin(2*Math.PI*16*y/256),hi=(x,y)=>Math.sin(2*Math.PI*64*y/256);
  const g=makeGrid(32,256,(x,y)=>.5+.2*lo(x,y)+.12*hi(x,y));
  const spectrum=temporalSpectrum(g,2);
  assert.ok(Math.abs(spectrum.peakHz-31.25)<.01);
  assert.equal(spectrum.nyquist,250);
  const before=g.data.slice(),r=temporalBandpass(g,2,20,45);
  assert.ok(Math.abs(projection(r,lo)-.2)<.001);
  assert.ok(Math.abs(projection(r,hi))<.001);
  const rgb=temporalRgb(g,2,45,90);
  assert.ok(Math.abs(projection(rgb.low,lo))>.19);
  assert.ok(Math.abs(projection(rgb.high,hi))>.11);
  assert.deepEqual(g.data,before);
});

test("2-D F-K fan preserves flat reflection and rejects steep event in both directions",()=>{
  const flat=(x,y)=>Math.sin(2*Math.PI*8*y/128);
  const noise=(x,y)=>Math.cos(2*Math.PI*(8*y/128+24*x/128));
  const g=makeGrid(128,128,(x,y)=>.5+.2*flat(x,y)+.15*noise(x,y));
  const original=g.data.slice(),r=fkFilter(g,2,2,1);
  assert.ok(Math.abs(projection(r,flat)-.2)<.001);
  assert.ok(Math.abs(projection(r,noise))<.001);
  assert.deepEqual(g.data,original);
  const big=makeGrid(1100,16,()=>.5);
  assert.ok(fkFilter(big,2,5,2).data.every(v=>Number.isFinite(v)&&Math.abs(v-.5)<1e-5));
});

test("seeded horizon tracks a gently dipping synthetic reflector and decorrelation flags discontinuity",()=>{
  const g=makeGrid(40,100,(x,y)=>.5+.4*Math.exp(-((y-30-Math.floor(x/4))**2)/8));
  const picks=trackHorizon(g,{trace:20,time:35});
  assert.equal(picks.length,40);
  assert.ok(picks.every(p=>Math.abs(p.time-30-Math.floor(p.trace/4))<=1));
  const fault=makeGrid(20,80,(x,y)=>.5+.2*Math.sin(y*.35+(x>=10?Math.PI:0)));
  const map=discontinuity(fault,8);
  assert.ok(map.data[40*20+10]>.95);
  assert.ok(map.data[40*20+5]<.01);
});

test("derived SEG-Y writes finite working-grid samples, effective sampling and fixed trace headers",()=>{
  const g=makeGrid(3,8,(x,y)=>x/10+y/20);
  const b=encodeDerivedSegy(g,4),v=new DataView(b);
  assert.equal(v.getUint16(3216),4000);assert.equal(v.getUint16(3224),5);assert.equal(v.getUint16(3500),256);
  assert.equal(v.getUint16(3600+114),8);
  assert.ok(Math.abs(v.getFloat32(3600+240+4*3)-g.data[9])<1e-6);
  assert.equal(parseSegy(b).traces,3);
  assert.equal(parseSegy(b).msPerSample,4);
});
