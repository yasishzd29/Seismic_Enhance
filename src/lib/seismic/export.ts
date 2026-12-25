import type { Grid } from "./processing";
// Derived normalized working-grid exchange, NOT an acquisition-header-preserving export.
// SEG-Y Rev 1, big endian, IEEE float, fixed trace length, synthesized trace IDs.
export function encodeDerivedSegy(g: Grid, ms: number): ArrayBuffer {
  const us = Math.round(ms * 1000);
  if (!Number.isFinite(us) || us < 1 || us > 65535 || g.height < 1 || g.height > 65535)
    throw new Error("Working-grid sampling is outside SEG-Y Rev 1 limits.");
  const stride = 240 + 4 * g.height,
    buffer = new ArrayBuffer(3600 + g.width * stride),
    v = new DataView(buffer);
  const text = new Uint8Array(buffer, 0, 3200);
  text.fill(32);
  const lines = [
    "C01 SEISMICENHANCE DERIVED NORMALIZED WORKING GRID",
    "C02 NOT ORIGINAL AMPLITUDES OR ACQUISITION GEOMETRY",
    "C03 IEEE FLOAT; BIG ENDIAN; SYNTHETIC TRACE IDS; TWT",
    "C04 EFFECTIVE WORKING GRID SAMPLING; MAY BE DOWNSAMPLED",
    "C40 END TEXTUAL HEADER",
  ];
  lines.forEach((s, i) => text.set(new TextEncoder().encode(s), (i === 4 ? 39 : i) * 80));
  v.setUint16(3216, us);
  v.setUint16(3220, g.height);
  v.setUint16(3224, 5);
  v.setUint16(3254, 1);
  v.setUint16(3500, 0x0100);
  v.setUint16(3502, 1);
  for (let x = 0; x < g.width; x++) {
    const off = 3600 + x * stride;
    v.setInt32(off, x + 1);
    v.setInt32(off + 4, x + 1);
    v.setUint16(off + 114, g.height);
    v.setUint16(off + 116, us);
    v.setInt16(off + 28, 1);
    for (let y = 0; y < g.height; y++) v.setFloat32(off + 240 + y * 4, g.data[y * g.width + x]);
  }
  return buffer;
}
