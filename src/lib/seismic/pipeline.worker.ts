import { processSignal, renderSignal } from "./pipeline";
import { computeStats, type Grid } from "./processing";
import { temporalSpectrum } from "./spectral";
import type { Settings } from "../../components/seismic/settings";
let original: Grid | null = null;
let ms = 1;
self.onmessage = (
  event: MessageEvent<
    | { type: "dataset"; grid: Grid; ms: number }
    | { type: "process"; id: number; settings: Settings }
  >,
) => {
  const request = event.data;
  if (request.type === "dataset") {
    original = request.grid;
    ms = request.ms;
    return;
  }
  try {
    if (!original) throw new Error("No working grid");
    const signal = processSignal(original, request.settings, ms);
    const image = renderSignal(signal, request.settings, ms);
    const stats = computeStats(signal);
    const spectrum = temporalSpectrum(signal, ms);
    (self as unknown as Worker).postMessage({ id: request.id, image, signal, stats, spectrum }, [
      image.data.buffer,
      signal.data.buffer,
    ]);
  } catch (error) {
    self.postMessage({
      id: request.id,
      error: error instanceof Error ? error.message : String(error),
    });
  }
};
