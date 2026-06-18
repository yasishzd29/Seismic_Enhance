// Diverging / sequential colormaps as RGB lookup builders.
// Each returns [r,g,b] for t in [0,1].

type RGB = [number, number, number];

function lerp(a: number, b: number, t: number) {
  return a + (b - a) * t;
}

function rampSampler(stops: { t: number; c: RGB }[]) {
  return (t: number): RGB => {
    t = Math.max(0, Math.min(1, t));
    for (let i = 0; i < stops.length - 1; i++) {
      const a = stops[i];
      const b = stops[i + 1];
      if (t >= a.t && t <= b.t) {
        const localT = (t - a.t) / (b.t - a.t || 1);
        return [
          lerp(a.c[0], b.c[0], localT),
          lerp(a.c[1], b.c[1], localT),
          lerp(a.c[2], b.c[2], localT),
        ];
      }
    }
    return stops[stops.length - 1].c;
  };
}

export const COLORMAPS: Record<string, (t: number) => RGB> = {
  Seismic: rampSampler([
    { t: 0, c: [33, 102, 172] },
    { t: 0.5, c: [247, 247, 247] },
    { t: 1, c: [178, 24, 43] },
  ]),
  Viridis: rampSampler([
    { t: 0, c: [68, 1, 84] },
    { t: 0.25, c: [59, 82, 139] },
    { t: 0.5, c: [33, 145, 140] },
    { t: 0.75, c: [94, 201, 98] },
    { t: 1, c: [253, 231, 37] },
  ]),
  Plasma: rampSampler([
    { t: 0, c: [13, 8, 135] },
    { t: 0.25, c: [126, 3, 168] },
    { t: 0.5, c: [204, 71, 120] },
    { t: 0.75, c: [248, 149, 64] },
    { t: 1, c: [240, 249, 33] },
  ]),
  RdYlBu: rampSampler([
    { t: 0, c: [49, 54, 149] },
    { t: 0.5, c: [255, 255, 191] },
    { t: 1, c: [165, 0, 38] },
  ]),
  Greys: rampSampler([
    { t: 0, c: [0, 0, 0] },
    { t: 1, c: [255, 255, 255] },
  ]),
};

// Green -> Yellow -> Red (for SNR maps, high t = good = green)
export const snrColor = rampSampler([
  { t: 0, c: [247, 84, 79] },
  { t: 0.5, c: [217, 177, 74] },
  { t: 1, c: [86, 211, 100] },
]);

// Heat (for noise residual): transparent-ish blue -> red
export const heatColor = rampSampler([
  { t: 0, c: [13, 71, 161] },
  { t: 0.5, c: [255, 193, 7] },
  { t: 1, c: [247, 84, 79] },
]);

export const COLORMAP_NAMES = Object.keys(COLORMAPS);