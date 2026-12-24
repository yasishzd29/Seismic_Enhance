import type { Grid } from "./processing";
const clip = (x: number, lo: number, hi: number) => Math.max(lo, Math.min(hi, x));
function correlation(g: Grid, x1: number, y1: number, x2: number, y2: number, r: number) {
  let a = 0,
    b = 0,
    aa = 0,
    bb = 0,
    ab = 0,
    n = 0;
  for (let d = -r; d <= r; d++) {
    if (y1 + d < 0 || y1 + d >= g.height || y2 + d < 0 || y2 + d >= g.height) continue;
    const u = g.data[(y1 + d) * g.width + x1],
      v = g.data[(y2 + d) * g.width + x2];
    a += u;
    b += v;
    aa += u * u;
    bb += v * v;
    ab += u * v;
    n++;
  }
  const den = Math.sqrt(Math.max(0, (aa - (a * a) / n) * (bb - (b * b) / n)));
  return n >= 3 && den > 1e-9 ? clip((ab - (a * b) / n) / den, -1, 1) : 0;
}
// Seeded adjacent-trace normalized cross-correlation with maximum sample shift,
// stopping rather than bridging low-confidence events. No geological classification.
export function trackHorizon(
  g: Grid,
  seed: { trace: number; time: number },
  maxShift = 5,
  minCorrelation = 0.65,
) {
  const x = clip(Math.round(seed.trace), 0, g.width - 1),
    y = clip(Math.round(seed.time), 0, g.height - 1);
  const walk = (dir: number) => {
    const points: { trace: number; time: number }[] = [];
    let py = y;
    for (let tx = x + dir; tx >= 0 && tx < g.width; tx += dir) {
      let best = -Infinity,
        by = py;
      for (let sy = Math.max(0, py - maxShift); sy <= Math.min(g.height - 1, py + maxShift); sy++) {
        const c = correlation(g, tx - dir, py, tx, sy, 7) - 0.005 * Math.abs(sy - py);
        if (c > best) {
          best = c;
          by = sy;
        }
      }
      if (best < minCorrelation) break;
      points.push({ trace: tx, time: by });
      py = by;
    }
    return points;
  };
  return [...walk(-1).reverse(), { trace: x, time: y }, ...walk(1)];
}
// Adjacent trace local zero-lag decorrelation; flags discontinuities, not confirmed faults.
export function discontinuity(g: Grid, radius = 8): Grid {
  const { width: w, height: h } = g,
    out = new Float32Array(w * h);
  // Running window sums give O(width*height), no per-sample window allocation.
  for (let x = 1; x < w; x++) {
    let a = 0,
      b = 0,
      aa = 0,
      bb = 0,
      ab = 0,
      n = 0;
    const add = (y: number, s: number) => {
      if (y < 0 || y >= h) return;
      const u = g.data[y * w + x - 1],
        v = g.data[y * w + x];
      a += s * u;
      b += s * v;
      aa += s * u * u;
      bb += s * v * v;
      ab += s * u * v;
      n += s;
    };
    for (let y = 0; y <= Math.min(radius, h - 1); y++) add(y, 1);
    for (let y = 0; y < h; y++) {
      const den = Math.sqrt(Math.max(0, (aa - (a * a) / n) * (bb - (b * b) / n)));
      out[y * w + x] = den > 1e-9 ? clip((1 - (ab - (a * b) / n) / den) / 2, 0, 1) : 0;
      add(y - radius, -1);
      add(y + radius + 1, 1);
    }
  }
  return { ...g, data: out };
}
