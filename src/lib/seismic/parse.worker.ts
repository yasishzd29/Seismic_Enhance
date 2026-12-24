import { parseSegy } from "./segy";
import { computeStats, gridToImageData } from "./processing";
import { temporalSpectrum } from "./spectral";
self.onmessage = (event: MessageEvent<ArrayBuffer>) => {
  try {
    const parsed = parseSegy(event.data, {
      maxDim: 4096,
      onProgress: (pct) => self.postMessage({ pct }),
    });
    const stats = computeStats(parsed.grid),
      spectrum = temporalSpectrum(parsed.grid, parsed.msPerSample);
    const image = gridToImageData(parsed.grid, { mode: "grey", colormap: "Greys", reverse: false });
    (self as unknown as Worker).postMessage({ parsed, stats, spectrum, image }, [
      parsed.grid.data.buffer,
      image.data.buffer,
    ]);
  } catch (error) {
    self.postMessage({ error: error instanceof Error ? error.message : String(error) });
  }
};
