import { runPipeline } from "./pipeline";
import type { Grid } from "./processing";
import type { Settings } from "../../components/seismic/settings";

interface PipelineRequest {
  id: number;
  grid: { data: ArrayBuffer; width: number; height: number };
  settings: Settings;
}

self.onmessage = (event: MessageEvent<PipelineRequest>) => {
  const { id, grid, settings } = event.data;
  const workingGrid: Grid = {
    data: new Float32Array(grid.data),
    width: grid.width,
    height: grid.height,
  };

  const out = runPipeline(workingGrid, settings);
  (self as unknown as Worker).postMessage(
    {
      id,
      width: out.width,
      height: out.height,
      data: out.data.buffer,
    },
    [out.data.buffer],
  );
};
