// Minimal SEG-Y (Rev 1) reader. Parses traces into a luminance Grid (0..1).
// Supports IBM float (1), IEEE float (5), int32 (2), int16 (3), int8 (8).
import type { Grid } from "./processing";

function ibmToFloat(view: DataView, offset: number): number {
  const b0 = view.getUint8(offset);
  const b1 = view.getUint8(offset + 1);
  const b2 = view.getUint8(offset + 2);
  const b3 = view.getUint8(offset + 3);
  const sign = b0 & 0x80 ? -1 : 1;
  const exponent = b0 & 0x7f;
  const mantissa = (b1 << 16) | (b2 << 8) | b3;
  if (exponent === 0 && mantissa === 0) return 0;
  return sign * mantissa * Math.pow(16, exponent - 64 - 6);
}

export interface SegyResult {
  grid: Grid;
  sampleIntervalUs: number; // microseconds
  msPerSample: number; // effective ms per output sample (after downsampling)
  traces: number;
  samples: number;
  metadata: SegyMetadata;
}

export interface ParseOptions {
  maxDim?: number; // max traces or samples; downsample if exceeded
  onProgress?: (pct: number) => void;
}

export interface SegyMetadata {
  sampleIntervalUs: number;
  sampleFormat: number;
  sampleFormatName: string;
  textualHeaderPreview: string;
  traceHeaderSummary: {
    cdp: number;
    inline: number;
    crossline: number;
    offset: number;
    sourceX: number;
    sourceY: number;
  };
}

function sampleFormatName(format: number): string {
  switch (format) {
    case 1:
      return "IBM float";
    case 2:
      return "32-bit integer";
    case 3:
      return "16-bit integer";
    case 5:
      return "IEEE float";
    case 8:
      return "8-bit integer";
    default:
      return "Unknown";
  }
}

function decodeTextHeader(view: DataView): string {
  let out = "";
  for (let i = 0; i < 3200; i++) {
    const c = view.getUint8(i);
    out += c >= 32 && c <= 126 ? String.fromCharCode(c) : " ";
  }
  return out.replace(/\s+/g, " ").trim().slice(0, 240);
}

export function parseSegy(buffer: ArrayBuffer, opts: ParseOptions = {}): SegyResult {
  if (buffer.byteLength < 3840) throw new Error("SEG-Y is shorter than its file and trace headers.");
  const view = new DataView(buffer);
  // Binary file header is bytes 3200..3599
  const BIN = 3200;
  const sampleIntervalUs = view.getUint16(BIN + 16, false) || 4000;
  let samples = view.getUint16(BIN + 20, false);
  const format = view.getUint16(BIN + 24, false) || 1;

  if (![1,2,3,5,8].includes(format)) throw new Error("Unsupported SEG-Y sample format: " + format);
  const bytesPerSample = format === 3 ? 2 : format === 8 ? 1 : 4;

  // If header sample count is missing, infer from first trace header
  const TRACE_HDR = 240;
  const dataStart = 3600;
  if (!samples) {
    samples = view.getUint16(dataStart + 114, false);
  }
  if (!samples) throw new Error("Could not determine sample count from SEG-Y header.");

  const traceBytes = TRACE_HDR + samples * bytesPerSample;
  const total = buffer.byteLength - dataStart;
  const traces = Math.floor(total / traceBytes);
  if (traces < 1) throw new Error("No traces found in SEG-Y file.");

  const maxDim = opts.maxDim ?? 4096;

  // Downsample factors
  const traceStep = traces > maxDim ? Math.ceil(traces / maxDim) : 1;
  const sampleStep = samples > maxDim ? Math.ceil(samples / maxDim) : 1;
  const outTraces = Math.ceil(traces / traceStep);
  const outSamples = Math.ceil(samples / sampleStep);

  const data = new Float32Array(outTraces * outSamples);
  let min = Infinity;
  let max = -Infinity;

  for (let t = 0; t < traces; t++) {
    if (t % traceStep !== 0) continue;
    const outT = Math.floor(t / traceStep);
    const base = dataStart + t * traceBytes + TRACE_HDR;
    for (let s = 0; s < samples; s++) {
      if (s % sampleStep !== 0) continue;
      const outS = Math.floor(s / sampleStep);
      const off = base + s * bytesPerSample;
      let v: number;
      switch (format) {
        case 1:
          v = ibmToFloat(view, off);
          break;
        case 5:
          v = view.getFloat32(off, false);
          break;
        case 2:
          v = view.getInt32(off, false);
          break;
        case 3:
          v = view.getInt16(off, false);
          break;
        case 8:
          v = view.getInt8(off);
          break;
        default:
          v = view.getFloat32(off, false);
      }
      if (!isFinite(v)) v = 0;
      // grid is row-major: row = sample (time), col = trace
      data[outS * outTraces + outT] = v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
    if (opts.onProgress && t % 128 === 0) {
      opts.onProgress(Math.round((t / traces) * 80)); // first 80% for reading
    }
  }

  const range = max - min || 1;
  for (let i = 0; i < data.length; i++) data[i] = (data[i] - min) / range;

  if (opts.onProgress) opts.onProgress(100);

  const traceHeaderSummary = {
    cdp: view.getInt32(3600 + 20, false),
    inline: view.getInt32(3600 + 188, false),
    crossline: view.getInt32(3600 + 192, false),
    offset: view.getInt32(3600 + 36, false),
    sourceX: view.getInt32(3600 + 72, false),
    sourceY: view.getInt32(3600 + 76, false),
  };

  return {
    grid: { data, width: outTraces, height: outSamples },
    sampleIntervalUs,
    msPerSample: (sampleIntervalUs / 1000) * sampleStep,
    traces: outTraces,
    samples: outSamples,
    metadata: {
      sampleIntervalUs,
      sampleFormat: format,
      sampleFormatName: sampleFormatName(format),
      textualHeaderPreview: decodeTextHeader(view),
      traceHeaderSummary,
    },
  };
}
