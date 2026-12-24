import type { Settings } from "../../components/seismic/settings";
import {
  agc,
  applyClip,
  brightnessContrast,
  cloneGrid,
  computeAttribute,
  dipSmooth,
  envelope,
  frequencyBands,
  type Grid,
  gridToImageData,
  incoherentAmplify,
  medianFilter,
  noiseResidual,
  unsharpMask,
} from "./processing";

import { fkFilter, temporalBandpass, temporalRgb } from "./spectral";
import { discontinuity } from "./interpretation";

export function processSignal(original: Grid, s: Settings, ms: number): Grid {
  let g: Grid = cloneGrid(original);

  if (s.fkOn) g = fkFilter(g, ms, s.fkMaxSlope, s.fkTransition);
  if (s.bandpassOn) g = temporalBandpass(g, ms, s.bandpassLow, s.bandpassHigh);

  // Enhancement filters first (operate on raw signal)
  if (s.medianOn) g = medianFilter(g, s.medianSize, s.medianDir);
  if (s.dipOn) g = dipSmooth(g, s.dipStrength);
  if (s.sharpenOn) g = unsharpMask(g, s.sharpenRadius, s.sharpenAmount);

  // Gain
  if (s.agc) g = agc(g, s.agcWindow);
  if (s.clipPct > 0) g = applyClip(g, s.clipPct);
  if (s.brightness !== 0 || s.contrast !== 1) g = brightnessContrast(g, s.brightness, s.contrast);
  if (s.incoherent) g = incoherentAmplify(g, s.incoherentFactor);

  return g;
}

export function renderSignal(g: Grid, s: Settings, ms: number): ImageData {
  if (s.faultCandidate)
    return gridToImageData(discontinuity(g), {
      mode: "density",
      colormap: "Plasma",
      reverse: false,
    });
  if (s.spectralRgb) {
    const { low, mid, high } = temporalRgb(g, ms, s.bandLowMid, s.bandMidHigh);
    return gridToImageData(
      g,
      { mode: "density", colormap: s.colormap, reverse: s.reverse },
      undefined,
      { r: high, g: mid, b: low },
    );
  }
  // Seismic attribute display (takes precedence over amplitude rendering)
  if (s.attribute !== "none") {
    const attr = computeAttribute(g, s.attribute, s.attributeWindow);
    return gridToImageData(attr, {
      mode: "density",
      colormap: s.attributeColormap,
      reverse: s.reverse,
    });
  }

  // Frequency decomposition -> RGB display
  if (s.freqDecomp) {
    const { low, mid, high } = frequencyBands(g, s.bandLowMid / 5, s.bandMidHigh / 5);
    return gridToImageData(
      g,
      { mode: "density", colormap: s.colormap, reverse: s.reverse },
      undefined,
      {
        r: high,
        g: mid,
        b: low,
      },
    );
  }

  const renderOpts = { mode: s.mode, colormap: s.colormap, reverse: s.reverse } as const;

  let overlay: { grid: Grid; opacity: number; kind: "heat" | "envelope" } | undefined;
  if (s.noiseHighlight) {
    overlay = {
      grid: noiseResidual(g, s.smoothKernel),
      opacity: s.overlayOpacity / 100,
      kind: "heat",
    };
  } else if (s.envelope) {
    overlay = { grid: envelope(g), opacity: s.overlayOpacity / 100, kind: "envelope" };
  }

  return gridToImageData(g, renderOpts, overlay);
}
export function runPipeline(original: Grid, s: Settings, ms = 1): ImageData {
  return renderSignal(processSignal(original, s, ms), s, ms);
}
