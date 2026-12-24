// Frequency-domain processing of the existing normalized, regularly sampled working grid.
// Time is seconds; horizontal wavenumber is cycles per working trace (no assumed geometry).
import FFT from "fft.js";
import type { Grid } from "./processing";

const pow2 = (n: number) => 2 ** Math.ceil(Math.log2(Math.max(2, n)));
const signedBin = (i: number, n: number) => (i <= n / 2 ? i : i - n);
const taper = (x: number) => 0.5 - 0.5 * Math.cos(Math.PI * Math.max(0, Math.min(1, x)));
const validDt = (ms: number) => {
  if (!Number.isFinite(ms) || ms <= 0) throw new Error("A positive sampling interval is required.");
  return ms / 1000;
};
export interface Spectrum {
  hz: number[];
  db: number[];
  peakHz: number;
  traceCount: number;
  nyquist: number;
}
export function temporalSpectrum(g: Grid, ms: number, trace?: number): Spectrum {
  const dt = validDt(ms),
    n = pow2(g.height),
    fft = new FFT(n);
  const a = fft.createComplexArray(),
    b = fft.createComplexArray();
  const power = new Float64Array(n / 2 + 1);
  const window = Float64Array.from({ length: g.height }, (_, y) =>
    g.height < 3 ? 1 : 0.5 - 0.5 * Math.cos((2 * Math.PI * y) / (g.height - 1)),
  );
  const winEnergy = window.reduce((s, v) => s + v * v, 0) || 1;
  const count = trace === undefined ? Math.min(g.width, 64) : 1;
  for (let t = 0; t < count; t++) {
    const x =
      trace === undefined
        ? Math.floor((t * g.width) / count)
        : Math.max(0, Math.min(g.width - 1, Math.round(trace)));
    let mean = 0;
    for (let y = 0; y < g.height; y++) mean += g.data[y * g.width + x];
    mean /= g.height;
    for (let y = 0; y < n; y++) {
      a[2 * y] = y < g.height ? (g.data[y * g.width + x] - mean) * window[y] : 0;
      a[2 * y + 1] = 0;
    }
    fft.transform(b, a);
    for (let k = 0; k <= n / 2; k++)
      power[k] +=
        ((((b[2 * k] ** 2 + b[2 * k + 1] ** 2) * dt) / winEnergy) *
          (k === 0 || k === n / 2 ? 1 : 2)) /
        count;
  }
  const hz = Array.from(power, (_, k) => k / (n * dt));
  const db = Array.from(power, (p) => 10 * Math.log10(Math.max(p, 1e-20)));
  let peak = 1;
  for (let k = 2; k < db.length; k++) if (db[k] > db[peak]) peak = k;
  return {
    hz,
    db,
    peakHz: power[peak] > 1e-20 ? hz[peak] : 0,
    traceCount: count,
    nyquist: 0.5 / dt,
  };
}
function frequencyWeight(f: number, low: number, high: number, transition: number) {
  return (
    (low <= 0 ? 1 : taper((f - (low - transition)) / transition)) *
    taper((high + transition - f) / transition)
  );
}
// Mean-removed trace FFT, cosine transitions, restore the normalized-grid neutral level.
export function temporalBandpass(
  g: Grid,
  ms: number,
  low: number,
  high: number,
  transition = 5,
): Grid {
  const dt = validDt(ms),
    nyq = 0.5 / dt,
    n = pow2(g.height),
    fft = new FFT(n);
  low = Math.max(0, Math.min(nyq, low));
  high = Math.max(low, Math.min(nyq, high));
  transition = Math.max(0.01, transition);
  const a = fft.createComplexArray(),
    b = fft.createComplexArray();
  const out = new Float32Array(g.data.length);
  for (let x = 0; x < g.width; x++) {
    let mean = 0;
    for (let y = 0; y < g.height; y++) mean += g.data[y * g.width + x];
    mean /= g.height;
    for (let y = 0; y < n; y++) {
      a[2 * y] = y < g.height ? g.data[y * g.width + x] - mean : 0;
      a[2 * y + 1] = 0;
    }
    fft.transform(b, a);
    for (let k = 0; k < n; k++) {
      const w = frequencyWeight(Math.abs(signedBin(k, n)) / (n * dt), low, high, transition);
      b[2 * k] *= w;
      b[2 * k + 1] *= w;
    }
    fft.inverseTransform(a, b);
    for (let y = 0; y < g.height; y++) out[y * g.width + x] = a[2 * y] + 0.5;
  }
  return { ...g, data: out };
}
export function temporalRgb(g: Grid, ms: number, a: number, b: number) {
  const nyq = 500 / ms,
    split1 = Math.max(0, Math.min(nyq, a)),
    split2 = Math.max(split1, Math.min(nyq, b));
  return {
    low: temporalBandpass(g, ms, 0, split1),
    mid: temporalBandpass(g, ms, split1, split2),
    high: temporalBandpass(g, ms, split2, nyq),
  };
}
// 2-D separable FFT, symmetric tapered fan. Max slope is ms per working trace.
// Positive and negative dips are treated identically; zero wavenumber is retained.
function fkTile(g: Grid, ms: number, maxSlope: number, softness: number): Grid {
  const dt = validDt(ms),
    w = pow2(g.width),
    h = pow2(g.height);
  const fx = new FFT(w),
    fy = new FFT(h);
  const z = new Float64Array(w * h * 2);
  let mean = 0;
  for (const v of g.data) mean += v;
  mean /= g.data.length;
  for (let y = 0; y < g.height; y++)
    for (let x = 0; x < g.width; x++) z[2 * (y * w + x)] = g.data[y * g.width + x] - mean;
  const ax = fx.createComplexArray(),
    bx = fx.createComplexArray(),
    ay = fy.createComplexArray(),
    by = fy.createComplexArray();
  const rows = (inverse: boolean) => {
    for (let y = 0; y < h; y++) {
      const off = y * w * 2;
      for (let i = 0; i < 2 * w; i++) ax[i] = z[off + i];
      if (inverse) fx.inverseTransform(bx, ax);
      else fx.transform(bx, ax);
      for (let i = 0; i < 2 * w; i++) z[off + i] = bx[i];
    }
  };
  const cols = (inverse: boolean) => {
    for (let x = 0; x < w; x++) {
      for (let y = 0; y < h; y++) {
        const i = 2 * (y * w + x);
        ay[2 * y] = z[i];
        ay[2 * y + 1] = z[i + 1];
      }
      if (inverse) fy.inverseTransform(by, ay);
      else fy.transform(by, ay);
      for (let y = 0; y < h; y++) {
        const i = 2 * (y * w + x);
        z[i] = by[2 * y];
        z[i + 1] = by[2 * y + 1];
      }
    }
  };
  rows(false);
  cols(false);
  for (let y = 0; y < h; y++) {
    const f = Math.abs(signedBin(y, h)) / (h * dt);
    for (let x = 0; x < w; x++) {
      const k = Math.abs(signedBin(x, w)) / w;
      const slope = f > 0 ? (1000 * k) / f : k === 0 ? 0 : Infinity;
      const weight = 1 - taper((slope - maxSlope) / Math.max(0.01, softness));
      const i = 2 * (y * w + x);
      z[i] *= weight;
      z[i + 1] *= weight;
    }
  }
  cols(true);
  rows(true);
  const out = new Float32Array(g.data.length);
  for (let y = 0; y < g.height; y++)
    for (let x = 0; x < g.width; x++) out[y * g.width + x] = z[2 * (y * w + x)] + mean;
  return { ...g, data: out };
}
// Bounded memory on large sections: overlapping 1024-sample/trace tiles, tapered blending.
export function fkFilter(g: Grid, ms: number, maxSlope: number, softness: number): Grid {
  if (g.width <= 1024 && g.height <= 1024) return fkTile(g, ms, maxSlope, softness);
  const out = new Float32Array(g.data.length),
    weights = new Float32Array(g.data.length);
  const tile = 1024,
    stride = 768;
  for (let y0 = 0; y0 < g.height; y0 += stride)
    for (let x0 = 0; x0 < g.width; x0 += stride) {
      const w = Math.min(tile, g.width - x0),
        h = Math.min(tile, g.height - y0);
      const d = new Float32Array(w * h);
      for (let y = 0; y < h; y++)
        d.set(g.data.subarray((y0 + y) * g.width + x0, (y0 + y) * g.width + x0 + w), y * w);
      const r = fkTile({ data: d, width: w, height: h }, ms, maxSlope, softness);
      for (let y = 0; y < h; y++)
        for (let x = 0; x < w; x++) {
          const wx =
            (x0 > 0 ? taper((x + 1) / (tile - stride)) : 1) *
            (x0 + w < g.width ? taper((w - x) / (tile - stride)) : 1);
          const wy =
            (y0 > 0 ? taper((y + 1) / (tile - stride)) : 1) *
            (y0 + h < g.height ? taper((h - y) / (tile - stride)) : 1);
          const i = (y0 + y) * g.width + x0 + x,
            weight = wx * wy;
          out[i] += r.data[y * w + x] * weight;
          weights[i] += weight;
        }
    }
  for (let i = 0; i < out.length; i++) out[i] /= weights[i] || 1;
  return { ...g, data: out };
}
