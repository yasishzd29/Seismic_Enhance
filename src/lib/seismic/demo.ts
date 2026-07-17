import type { Grid } from "./processing";

export interface DemoDataset {
  grid: Grid;
  fileName: string;
  msPerSample: number;
  traces: number;
  samples: number;
  metadata: {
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
  };
}

function hashNoise(x: number, y: number): number {
  const n = Math.sin(x * 12.9898 + y * 78.233) * 43758.5453;
  return n - Math.floor(n);
}

export function createDemoSegyDataset(width = 640, height = 420): DemoDataset {
  const data = new Float32Array(width * height);

  for (let y = 0; y < height; y++) {
    for (let x = 0; x < width; x++) {
      const depthN = y / height;
      const xN = x / width;

      const h1 = 0.22 + 0.02 * Math.sin(xN * 10);
      const h2 = 0.45 + 0.03 * Math.sin(xN * 8 + 1.2);
      const h3 = 0.68 + 0.025 * Math.sin(xN * 12 - 0.7);
      const faultShift = xN > 0.57 ? 0.045 : 0;

      const ricker = (t: number, f: number) => {
        const a = Math.PI * f * t;
        return (1 - 2 * a * a) * Math.exp(-a * a);
      };

      const evt1 = ricker(depthN - h1, 35);
      const evt2 = ricker(depthN - (h2 + faultShift), 28);
      const evt3 = ricker(depthN - (h3 + faultShift * 0.6), 22);
      const noise = (hashNoise(x, y) - 0.5) * 0.22;
      const coherent = 0.08 * Math.sin((y + x * 0.35) * 0.22);

      const v = evt1 * 0.9 + evt2 * 0.75 + evt3 * 0.7 + coherent + noise;
      data[y * width + x] = v;
    }
  }

  let min = Infinity;
  let max = -Infinity;
  for (let i = 0; i < data.length; i++) {
    if (data[i] < min) min = data[i];
    if (data[i] > max) max = data[i];
  }
  const range = max - min || 1;
  for (let i = 0; i < data.length; i++) {
    data[i] = (data[i] - min) / range;
  }

  return {
    grid: { data, width, height },
    fileName: "demo-synthetic.sgy",
    msPerSample: 2,
    traces: width,
    samples: height,
    metadata: {
      sampleIntervalUs: 2000,
      sampleFormat: 5,
      sampleFormatName: "IEEE float",
      textualHeaderPreview:
        "C01 DEMO SYNTHETIC LINE C02 GENERATED IN-BROWSER FOR QUICK TOUR C03 STRUCTURAL HORIZONS + FAULT THROW + RANDOM/COHERENT NOISE",
      traceHeaderSummary: {
        cdp: 1001,
        inline: 2001,
        crossline: 3001,
        offset: 0,
        sourceX: 512000,
        sourceY: 7420000,
      },
    },
  };
}
