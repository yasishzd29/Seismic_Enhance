// Pure-JS seismic image/signal processing. Operates on a luminance grid
// (Float32Array, row-major, values 0..1). Non-destructive: callers pass copies.
import FFT from "fft.js";

export interface Grid {
  data: Float32Array; // length = width*height, values 0..1
  width: number;
  height: number;
}

export function cloneGrid(g: Grid): Grid {
  return { data: new Float32Array(g.data), width: g.width, height: g.height };
}

export function imageToGrid(img: ImageData): Grid {
  const { width, height, data } = img;
  const out = new Float32Array(width * height);
  for (let i = 0; i < width * height; i++) {
    const r = data[i * 4];
    const g = data[i * 4 + 1];
    const b = data[i * 4 + 2];
    out[i] = (0.299 * r + 0.587 * g + 0.114 * b) / 255;
  }
  return { data: out, width, height };
}

// 2D separable box blur, kernel size odd. Approximates gaussian when repeated.
export function boxBlur(g: Grid, radius: number): Grid {
  if (radius < 1) return cloneGrid(g);
  const { width, height } = g;
  const tmp = new Float32Array(width * height);
  const out = new Float32Array(width * height);
  const win = radius * 2 + 1;
  // horizontal
  for (let y = 0; y < height; y++) {
    let sum = 0;
    const row = y * width;
    for (let x = -radius; x <= radius; x++) sum += g.data[row + clamp(x, 0, width - 1)];
    for (let x = 0; x < width; x++) {
      tmp[row + x] = sum / win;
      const add = g.data[row + clamp(x + radius + 1, 0, width - 1)];
      const rem = g.data[row + clamp(x - radius, 0, width - 1)];
      sum += add - rem;
    }
  }
  // vertical
  for (let x = 0; x < width; x++) {
    let sum = 0;
    for (let y = -radius; y <= radius; y++) sum += tmp[clamp(y, 0, height - 1) * width + x];
    for (let y = 0; y < height; y++) {
      out[y * width + x] = sum / win;
      const add = tmp[clamp(y + radius + 1, 0, height - 1) * width + x];
      const rem = tmp[clamp(y - radius, 0, height - 1) * width + x];
      sum += add - rem;
    }
  }
  return { data: out, width, height };
}

function clamp(v: number, lo: number, hi: number) {
  return v < lo ? lo : v > hi ? hi : v;
}

// Column-wise AGC (treat each image column as a trace). Normalize to unit RMS
// in a sliding window of N samples.
export function agc(g: Grid, windowSamples: number): Grid {
  const { width, height } = g;
  const out = new Float32Array(width * height);
  const half = Math.max(1, Math.floor(windowSamples / 2));
  for (let x = 0; x < width; x++) {
    // demean per column first
    let mean = 0;
    for (let y = 0; y < height; y++) mean += g.data[y * width + x];
    mean /= height;
    for (let y = 0; y < height; y++) {
      let sumsq = 0;
      let cnt = 0;
      for (let k = -half; k <= half; k++) {
        const yy = y + k;
        if (yy < 0 || yy >= height) continue;
        const v = g.data[yy * width + x] - mean;
        sumsq += v * v;
        cnt++;
      }
      const rms = Math.sqrt(sumsq / Math.max(1, cnt)) || 1e-6;
      const v = (g.data[y * width + x] - mean) / (rms * 4);
      out[y * width + x] = clamp(0.5 + v, 0, 1);
    }
  }
  return { data: out, width, height };
}

export function applyClip(g: Grid, clipPct: number): Grid {
  if (clipPct <= 0) return cloneGrid(g);
  const sorted = Float32Array.from(g.data).sort();
  const n = sorted.length;
  const lo = sorted[Math.floor((clipPct / 100) * n)];
  const hi = sorted[Math.min(n - 1, Math.floor((1 - clipPct / 100) * n))];
  const range = hi - lo || 1;
  const out = new Float32Array(n);
  for (let i = 0; i < n; i++) out[i] = clamp((g.data[i] - lo) / range, 0, 1);
  return { data: out, width: g.width, height: g.height };
}

export function brightnessContrast(g: Grid, brightness: number, contrast: number): Grid {
  const b = brightness / 100; // -0.5..0.5
  const out = new Float32Array(g.data.length);
  for (let i = 0; i < g.data.length; i++) {
    out[i] = clamp((g.data[i] - 0.5) * contrast + 0.5 + b, 0, 1);
  }
  return { data: out, width: g.width, height: g.height };
}

// Median filter, directional.
export function medianFilter(g: Grid, size: number, dir: "h" | "v" | "both"): Grid {
  const { width, height } = g;
  const out = new Float32Array(width * height);
  const r = Math.floor(size / 2);
  const buf: number[] = [];
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      buf.length = 0;
      if (dir === "h" || dir === "both") {
        for (let dx = -r; dx <= r; dx++) buf.push(g.data[y * width + clamp(x + dx, 0, width - 1)]);
      }
      if (dir === "v" || dir === "both") {
        for (let dy = -r; dy <= r; dy++) buf.push(g.data[clamp(y + dy, 0, height - 1) * width + x]);
      }
      buf.sort((a, b) => a - b);
      out[y * width + x] = buf[Math.floor(buf.length / 2)];
    }
  }
  return { data: out, width, height };
}

// Unsharp mask.
export function unsharpMask(g: Grid, radius: number, amount: number): Grid {
  const blurred = boxBlur(g, Math.max(1, Math.round(radius)));
  const out = new Float32Array(g.data.length);
  for (let i = 0; i < g.data.length; i++) {
    out[i] = clamp(g.data[i] + amount * (g.data[i] - blurred.data[i]), 0, 1);
  }
  return { data: out, width: g.width, height: g.height };
}

// Structure-oriented (along-dip) smoothing. Estimate local dip from gradients,
// then smooth along the dip direction.
export function dipSmooth(g: Grid, strength: number): Grid {
  const { width, height } = g;
  const smooth = boxBlur(g, 1);
  const out = new Float32Array(width * height);
  const steps = Math.round(strength);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      // gradient
      const gx =
        smooth.data[y * width + clamp(x + 1, 0, width - 1)] -
        smooth.data[y * width + clamp(x - 1, 0, width - 1)];
      const gy =
        smooth.data[clamp(y + 1, 0, height - 1) * width + x] -
        smooth.data[clamp(y - 1, 0, height - 1) * width + x];
      // dip direction is perpendicular to gradient
      const mag = Math.hypot(gx, gy) || 1e-6;
      const dx = -gy / mag;
      const dy = gx / mag;
      let sum = g.data[y * width + x];
      let cnt = 1;
      for (let s = 1; s <= steps; s++) {
        for (const sign of [-1, 1]) {
          const sx = Math.round(x + dx * s * sign);
          const sy = Math.round(y + dy * s * sign);
          if (sx < 0 || sx >= width || sy < 0 || sy >= height) continue;
          sum += g.data[sy * width + sx];
          cnt++;
        }
      }
      out[y * width + x] = sum / cnt;
    }
  }
  return { data: out, width, height };
}

// Noise residual = original - smoothed. Returns abs residual normalized 0..1.
export function noiseResidual(g: Grid, kernel: number): Grid {
  const r = Math.max(1, Math.floor(kernel / 2));
  const blurred = boxBlur(g, r);
  const out = new Float32Array(g.data.length);
  let max = 1e-6;
  for (let i = 0; i < g.data.length; i++) {
    out[i] = Math.abs(g.data[i] - blurred.data[i]);
    if (out[i] > max) max = out[i];
  }
  for (let i = 0; i < out.length; i++) out[i] /= max;
  return { data: out, width: g.width, height: g.height };
}

// Incoherent noise amplifier: scale brightness by local trace-to-trace stddev.
export function incoherentAmplify(g: Grid, factor: number): Grid {
  const { width, height } = g;
  const out = new Float32Array(width * height);
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const left = g.data[y * width + clamp(x - 1, 0, width - 1)];
      const right = g.data[y * width + clamp(x + 1, 0, width - 1)];
      const here = g.data[y * width + x];
      const variation = (Math.abs(here - left) + Math.abs(here - right)) / 2;
      out[y * width + x] = clamp(here + variation * factor, 0, 1);
    }
  }
  return { data: out, width, height };
}

// Instantaneous amplitude envelope per column via Hilbert transform (FFT-based).
export function envelope(g: Grid): Grid {
  const { width, height } = g;
  const n = nextPow2(height);
  const fft = new FFT(n);
  const out = new Float32Array(width * height);
  const inp = fft.createComplexArray();
  const spec = fft.createComplexArray();
  let max = 1e-6;
  for (let x = 0; x < width; x++) {
    // load column, demean
    let mean = 0;
    for (let y = 0; y < height; y++) mean += g.data[y * width + x];
    mean /= height;
    for (let i = 0; i < n; i++) {
      inp[2 * i] = i < height ? g.data[i * width + x] - mean : 0;
      inp[2 * i + 1] = 0;
    }
    fft.transform(spec, inp);
    // analytic signal: zero negative freqs, double positive
    for (let i = 0; i < n; i++) {
      let h = 0;
      if (i === 0 || (n % 2 === 0 && i === n / 2)) h = 1;
      else if (i < n / 2) h = 2;
      spec[2 * i] *= h;
      spec[2 * i + 1] *= h;
    }
    fft.inverseTransform(inp, spec);
    for (let y = 0; y < height; y++) {
      const re = inp[2 * y] / n;
      const im = inp[2 * y + 1] / n;
      const env = Math.hypot(re, im);
      out[y * width + x] = env;
      if (env > max) max = env;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] /= max;
  return { data: out, width, height };
}

function nextPow2(n: number) {
  let p = 1;
  while (p < n) p <<= 1;
  return p;
}

// ===================== Seismic Attributes =====================
// Attribute identifiers. "none" leaves the amplitude display untouched.
export type AttributeKind =
  | "none"
  | "envelope"
  | "phase"
  | "frequency"
  | "cosphase"
  | "sweetness"
  | "rms"
  | "similarity";

export const ATTRIBUTE_LABELS: { value: AttributeKind; label: string }[] = [
  { value: "none", label: "None (Amplitude)" },
  { value: "envelope", label: "Instantaneous Amplitude" },
  { value: "phase", label: "Instantaneous Phase" },
  { value: "frequency", label: "Instantaneous Frequency" },
  { value: "cosphase", label: "Cosine of Phase" },
  { value: "sweetness", label: "Sweetness" },
  { value: "rms", label: "RMS Amplitude" },
  { value: "similarity", label: "Similarity (Coherence)" },
];

// Suggested colormap per attribute for sensible defaults.
export const ATTRIBUTE_COLORMAP: Record<AttributeKind, string> = {
  none: "Greys",
  envelope: "Plasma",
  phase: "Seismic",
  frequency: "Viridis",
  cosphase: "Seismic",
  sweetness: "Plasma",
  rms: "Plasma",
  similarity: "Greys",
};

// Compute the per-column analytic signal (real + Hilbert imaginary).
function analyticColumns(g: Grid): { re: Float32Array; im: Float32Array } {
  const { width, height } = g;
  const n = nextPow2(height);
  const fft = new FFT(n);
  const inp = fft.createComplexArray();
  const spec = fft.createComplexArray();
  const re = new Float32Array(width * height);
  const im = new Float32Array(width * height);
  for (let x = 0; x < width; x++) {
    let mean = 0;
    for (let y = 0; y < height; y++) mean += g.data[y * width + x];
    mean /= height;
    for (let i = 0; i < n; i++) {
      inp[2 * i] = i < height ? g.data[i * width + x] - mean : 0;
      inp[2 * i + 1] = 0;
    }
    fft.transform(spec, inp);
    for (let i = 0; i < n; i++) {
      let h = 0;
      if (i === 0 || (n % 2 === 0 && i === n / 2)) h = 1;
      else if (i < n / 2) h = 2;
      spec[2 * i] *= h;
      spec[2 * i + 1] *= h;
    }
    fft.inverseTransform(inp, spec);
    for (let y = 0; y < height; y++) {
      re[y * width + x] = inp[2 * y] / n;
      im[y * width + x] = inp[2 * y + 1] / n;
    }
  }
  return { re, im };
}

function normalize(out: Float32Array): void {
  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < out.length; i++) {
    if (out[i] < min) min = out[i];
    if (out[i] > max) max = out[i];
  }
  const range = max - min || 1;
  for (let i = 0; i < out.length; i++) out[i] = (out[i] - min) / range;
}

// Sliding-window RMS amplitude per column.
export function rmsAmplitude(g: Grid, windowSamples: number): Grid {
  const { width, height } = g;
  const out = new Float32Array(width * height);
  const half = Math.max(1, Math.floor(windowSamples / 2));
  for (let x = 0; x < width; x++) {
    let mean = 0;
    for (let y = 0; y < height; y++) mean += g.data[y * width + x];
    mean /= height;
    for (let y = 0; y < height; y++) {
      let sumsq = 0;
      let cnt = 0;
      for (let k = -half; k <= half; k++) {
        const yy = y + k;
        if (yy < 0 || yy >= height) continue;
        const v = g.data[yy * width + x] - mean;
        sumsq += v * v;
        cnt++;
      }
      out[y * width + x] = Math.sqrt(sumsq / Math.max(1, cnt));
    }
  }
  normalize(out);
  return { data: out, width, height };
}

// Similarity / coherence between adjacent traces in a vertical window.
export function similarity(g: Grid, windowSamples: number): Grid {
  const { width, height } = g;
  const out = new Float32Array(width * height);
  const half = Math.max(1, Math.floor(windowSamples / 2));
  for (let x = 0; x < width; x++) {
    const xr = clamp(x + 1, 0, width - 1);
    for (let y = 0; y < height; y++) {
      let dot = 0;
      let e1 = 0;
      let e2 = 0;
      for (let k = -half; k <= half; k++) {
        const yy = y + k;
        if (yy < 0 || yy >= height) continue;
        const a = g.data[yy * width + x] - 0.5;
        const b = g.data[yy * width + xr] - 0.5;
        dot += a * b;
        e1 += a * a;
        e2 += b * b;
      }
      const denom = Math.sqrt(e1 * e2) || 1e-6;
      out[y * width + x] = clamp(dot / denom, 0, 1);
    }
  }
  return { data: out, width, height };
}

// Master dispatcher: returns an attribute grid normalized 0..1.
export function computeAttribute(g: Grid, kind: AttributeKind, windowSamples = 50): Grid {
  const { width, height } = g;
  if (kind === "rms") return rmsAmplitude(g, windowSamples);
  if (kind === "similarity") return similarity(g, windowSamples);
  if (kind === "envelope") return envelope(g);

  const { re, im } = analyticColumns(g);
  const out = new Float32Array(width * height);

  if (kind === "phase") {
    for (let i = 0; i < out.length; i++) out[i] = (Math.atan2(im[i], re[i]) + Math.PI) / (2 * Math.PI);
    return { data: out, width, height };
  }
  if (kind === "cosphase") {
    for (let i = 0; i < out.length; i++) {
      const ph = Math.atan2(im[i], re[i]);
      out[i] = (Math.cos(ph) + 1) / 2;
    }
    return { data: out, width, height };
  }
  if (kind === "frequency") {
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        const i = y * width + x;
        const iPrev = clamp(y - 1, 0, height - 1) * width + x;
        let dphi = Math.atan2(im[i], re[i]) - Math.atan2(im[iPrev], re[iPrev]);
        while (dphi > Math.PI) dphi -= 2 * Math.PI;
        while (dphi < -Math.PI) dphi += 2 * Math.PI;
        out[i] = Math.abs(dphi);
      }
    }
    normalize(out);
    return { data: out, width, height };
  }
  if (kind === "sweetness") {
    // sweetness = envelope / sqrt(instantaneous frequency)
    for (let x = 0; x < width; x++) {
      for (let y = 0; y < height; y++) {
        const i = y * width + x;
        const iPrev = clamp(y - 1, 0, height - 1) * width + x;
        let dphi = Math.atan2(im[i], re[i]) - Math.atan2(im[iPrev], re[iPrev]);
        while (dphi > Math.PI) dphi -= 2 * Math.PI;
        while (dphi < -Math.PI) dphi += 2 * Math.PI;
        const env = Math.hypot(re[i], im[i]);
        out[i] = env / Math.sqrt(Math.abs(dphi) + 1e-3);
      }
    }
    normalize(out);
    return { data: out, width, height };
  }

  // none -> return a copy of the input
  return cloneGrid(g);
}

// Frequency decomposition into 3 vertical-direction bands -> RGB grid channels.
export function frequencyBands(
  g: Grid,
  lowMid: number,
  midHigh: number,
): { low: Grid; mid: Grid; high: Grid } {
  const low = boxBlur(g, Math.max(1, lowMid));
  const midBlur = boxBlur(g, Math.max(1, midHigh));
  const mid: Grid = { data: new Float32Array(g.data.length), width: g.width, height: g.height };
  const high: Grid = { data: new Float32Array(g.data.length), width: g.width, height: g.height };
  for (let i = 0; i < g.data.length; i++) {
    mid.data[i] = clamp(0.5 + (low.data[i] - midBlur.data[i]) * 3, 0, 1);
    high.data[i] = clamp(0.5 + (g.data[i] - midBlur.data[i]) * 3, 0, 1);
  }
  return { low, mid, high };
}

// SNR map: coherent energy (smoothed) vs incoherent (trace-diff RMS) in windows.
export function snrMap(g: Grid, win = 8): Grid {
  const { width, height } = g;
  const out = new Float32Array(width * height);
  const coh = boxBlur(g, win);
  let max = 1e-6;
  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const cohE = Math.abs(coh.data[y * width + x] - 0.5) + 0.02;
      let inc = 0;
      let cnt = 0;
      for (let dx = -win; dx <= win; dx++) {
        const a = g.data[y * width + clamp(x + dx, 0, width - 1)];
        const b = g.data[y * width + clamp(x + dx + 1, 0, width - 1)];
        inc += (a - b) * (a - b);
        cnt++;
      }
      inc = Math.sqrt(inc / cnt) + 1e-3;
      const snr = cohE / inc;
      out[y * width + x] = snr;
      if (snr > max) max = snr;
    }
  }
  for (let i = 0; i < out.length; i++) out[i] = clamp(out[i] / max, 0, 1);
  return { data: out, width, height };
}

// Amplitude spectrum from row averages (horizontal frequency content).
export function spectrum(g: Grid): { freq: number[]; powerDb: number[] } {
  const { width, height } = g;
  const n = nextPow2(width);
  const fft = new FFT(n);
  const inp = fft.createComplexArray();
  const out = fft.createComplexArray();
  // average over rows
  const rowAvg = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    let s = 0;
    for (let y = 0; y < height; y++) s += g.data[y * width + x];
    rowAvg[x] = s / height;
  }
  let mean = 0;
  for (let x = 0; x < width; x++) mean += rowAvg[x];
  mean /= width;
  for (let i = 0; i < n; i++) {
    inp[2 * i] = i < width ? rowAvg[i] - mean : 0;
    inp[2 * i + 1] = 0;
  }
  fft.transform(out, inp);
  const freq: number[] = [];
  const powerDb: number[] = [];
  for (let i = 1; i < n / 2; i++) {
    const re = out[2 * i];
    const im = out[2 * i + 1];
    const p = (re * re + im * im) / n;
    freq.push(i / n); // cycles/pixel
    powerDb.push(10 * Math.log10(p + 1e-9));
  }
  return { freq, powerDb };
}

export interface TraceStats {
  totalTraces: number;
  meanAmp: number;
  rmsAmp: number;
  noisePower: number;
  snrDb: number;
  pctLowSnr: number;
  noiseType: "coherent-dominant" | "random-dominant" | "coherent-noise";
  noiseLevel: "low" | "moderate" | "high";
}

export function computeStats(g: Grid): TraceStats {
  const { width, height } = g;
  let sum = 0;
  let sumsq = 0;
  for (let i = 0; i < g.data.length; i++) {
    sum += g.data[i];
    sumsq += g.data[i] * g.data[i];
  }
  const n = g.data.length;
  const mean = sum / n;
  const rms = Math.sqrt(sumsq / n);

  const resid = noiseResidual(g, 9);
  let residSum = 0;
  for (let i = 0; i < resid.data.length; i++) residSum += resid.data[i] * resid.data[i];
  const noisePower = residSum / n;

  const snr = snrMap(g);
  let low = 0;
  let snrMean = 0;
  for (let i = 0; i < snr.data.length; i++) {
    snrMean += snr.data[i];
    if (snr.data[i] < 0.33) low++;
  }
  snrMean /= snr.data.length;
  const snrDb = 10 * Math.log10(snrMean / (1 - snrMean + 1e-3) + 1e-3);
  const pctLowSnr = (low / snr.data.length) * 100;

  // Noise type heuristic.
  // trace-to-trace variance
  let traceVar = 0;
  for (let y = 0; y < height; y++)
    for (let x = 1; x < width; x++) {
      const d = g.data[y * width + x] - g.data[y * width + x - 1];
      traceVar += d * d;
    }
  traceVar /= width * height;
  // periodicity in time direction (autocorrelation of column avg)
  const colAvg = new Float32Array(height);
  for (let y = 0; y < height; y++) {
    let s = 0;
    for (let x = 0; x < width; x++) s += g.data[y * width + x];
    colAvg[y] = s / width;
  }
  let periodic = 0;
  for (let lag = 4; lag < Math.min(60, height / 2); lag++) {
    let c = 0;
    for (let y = 0; y < height - lag; y++) c += (colAvg[y] - mean) * (colAvg[y + lag] - mean);
    periodic = Math.max(periodic, Math.abs(c) / height);
  }
  // per-trace energy bursts
  let maxTraceE = 0;
  let meanTraceE = 0;
  const traceE = new Float32Array(width);
  for (let x = 0; x < width; x++) {
    let s = 0;
    for (let y = 0; y < height; y++) {
      const v = g.data[y * width + x] - mean;
      s += v * v;
    }
    traceE[x] = s / height;
    meanTraceE += traceE[x];
    if (traceE[x] > maxTraceE) maxTraceE = traceE[x];
  }
  meanTraceE /= width;
  const burstRatio = maxTraceE / (meanTraceE + 1e-6);

  // Axis 1 — noise TYPE (what kind of energy dominates), driven by spectral/
  // structural shape only. This does NOT describe how much noise is present.
  let noiseType: TraceStats["noiseType"] = "coherent-dominant";
  if (burstRatio > 4 || periodic > 0.01) noiseType = "coherent-noise";
  else if (traceVar > 0.004) noiseType = "random-dominant";
  else noiseType = "coherent-dominant";

  // Axis 2 — noise LEVEL (how much noise is present), driven ONLY by the
  // numeric SNR and % low-SNR values shown in the panel, so the badge can
  // never contradict those numbers.
  let noiseLevel: TraceStats["noiseLevel"] = "high";
  if (snrDb > 3 && pctLowSnr < 30) noiseLevel = "low";
  else if (snrDb > -3 && pctLowSnr < 60) noiseLevel = "moderate";
  else noiseLevel = "high";

  return {
    totalTraces: width,
    meanAmp: mean,
    rmsAmp: rms,
    noisePower,
    snrDb,
    pctLowSnr,
    noiseType,
    noiseLevel,
  };
}

// Render a luma grid into ImageData with display options.
import { COLORMAPS, heatColor } from "./colormaps";

export interface RenderOptions {
  mode: "grey" | "density" | "wiggle";
  colormap: string;
  reverse: boolean;
}

export function gridToImageData(
  g: Grid,
  opts: RenderOptions,
  overlay?: { grid: Grid; opacity: number; kind: "heat" | "envelope" },
  rgb?: { r: Grid; g: Grid; b: Grid },
): ImageData {
  const { width, height } = g;
  const img = new ImageData(width, height);
  const cmap = COLORMAPS[opts.colormap] || COLORMAPS.Greys;

  if (rgb) {
    for (let i = 0; i < width * height; i++) {
      img.data[i * 4] = rgb.r.data[i] * 255;
      img.data[i * 4 + 1] = rgb.g.data[i] * 255;
      img.data[i * 4 + 2] = rgb.b.data[i] * 255;
      img.data[i * 4 + 3] = 255;
    }
    return img;
  }

  if (opts.mode === "wiggle") {
    // approximate: fill background, draw column averages with positive fill
    for (let i = 0; i < img.data.length; i += 4) {
      img.data[i] = img.data[i + 1] = img.data[i + 2] = 13;
      img.data[i + 3] = 255;
    }
    const step = Math.max(2, Math.floor(width / 200));
    for (let x = 0; x < width; x += step) {
      for (let y = 0; y < height; y++) {
        const v = g.data[y * width + x] - 0.5;
        const draw = Math.round(v * step * 2);
        for (let k = 0; k <= Math.abs(draw); k++) {
          const xx = x + (draw > 0 ? k : -k);
          if (xx < 0 || xx >= width) continue;
          const idx = (y * width + xx) * 4;
          const shade = draw > 0 ? 200 : 90;
          img.data[idx] = img.data[idx + 1] = img.data[idx + 2] = shade;
        }
      }
    }
  } else {
    for (let i = 0; i < width * height; i++) {
      let t = g.data[i];
      if (opts.reverse) t = 1 - t;
      if (opts.mode === "grey") {
        const v = t * 255;
        img.data[i * 4] = img.data[i * 4 + 1] = img.data[i * 4 + 2] = v;
      } else {
        const c = cmap(t);
        img.data[i * 4] = c[0];
        img.data[i * 4 + 1] = c[1];
        img.data[i * 4 + 2] = c[2];
      }
      img.data[i * 4 + 3] = 255;
    }
  }

  if (overlay) {
    const op = overlay.opacity;
    for (let i = 0; i < width * height; i++) {
      const t = overlay.grid.data[i];
      let c: [number, number, number];
      let a = op;
      if (overlay.kind === "heat") {
        c = heatColor(t);
        a = op * t; // stronger where noise is high
      } else {
        c = [255, 230, 120];
        a = op * t;
      }
      img.data[i * 4] = img.data[i * 4] * (1 - a) + c[0] * a;
      img.data[i * 4 + 1] = img.data[i * 4 + 1] * (1 - a) + c[1] * a;
      img.data[i * 4 + 2] = img.data[i * 4 + 2] * (1 - a) + c[2] * a;
    }
  }

  return img;
}