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
  traces: number;
  samples: number;
}

export function parseSegy(buffer: ArrayBuffer): SegyResult {
  const view = new DataView(buffer);
  // Binary file header is bytes 3200..3599
  const BIN = 3200;
  const sampleIntervalUs = view.getUint16(BIN + 16, false) || 4000;
  let samples = view.getUint16(BIN + 20, false);
  const format = view.getUint16(BIN + 24, false) || 1;

  const bytesPerSample =
    format === 3 ? 2 : format === 8 ? 1 : 4;

  // If header sample count is missing, infer from first trace header
  const TRACE_HDR = 240;
  let dataStart = 3600;
  if (!samples) {
    samples = view.getUint16(dataStart + 114, false);
  }
  if (!samples) throw new Error("Could not determine sample count from SEG-Y header.");

  const traceBytes = TRACE_HDR + samples * bytesPerSample;
  const total = buffer.byteLength - dataStart;
  const traces = Math.floor(total / traceBytes);
  if (traces < 1) throw new Error("No traces found in SEG-Y file.");

  const data = new Float32Array(traces * samples);
  let min = Infinity;
  let max = -Infinity;

  for (let t = 0; t < traces; t++) {
    const base = dataStart + t * traceBytes + TRACE_HDR;
    for (let s = 0; s < samples; s++) {
      const off = base + s * bytesPerSample;
      let v: number;
      switch (format) {
        case 1: v = ibmToFloat(view, off); break;
        case 5: v = view.getFloat32(off, false); break;
        case 2: v = view.getInt32(off, false); break;
        case 3: v = view.getInt16(off, false); break;
        case 8: v = view.getInt8(off); break;
        default: v = view.getFloat32(off, false);
      }
      if (!isFinite(v)) v = 0;
      // grid is row-major: row = sample (time), col = trace
      data[s * traces + t] = v;
      if (v < min) min = v;
      if (v > max) max = v;
    }
  }

  const range = max - min || 1;
  for (let i = 0; i < data.length; i++) data[i] = (data[i] - min) / range;

  return {
    grid: { data, width: traces, height: samples },
    sampleIntervalUs,
    traces,
    samples,
  };
}
