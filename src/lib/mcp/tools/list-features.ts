import { z } from "zod";

const FEATURES = [
  { key: "mode", category: "display", label: "Display mode", description: "Grey, density, or wiggle rendering of the seismic section." },
  { key: "colormap", category: "display", label: "Colormap", description: "Choose the color palette (e.g. Seismic, Greys, Plasma)." },
  { key: "verticalScale", category: "scale", label: "Vertical zoom", description: "Stretch or compress the TWT/depth axis independently of the horizontal axis." },
  { key: "horizontalScale", category: "scale", label: "Horizontal zoom", description: "Stretch or compress the trace/distance axis independently of the vertical axis." },
  { key: "showTwtAxis", category: "scale", label: "TWT axis", description: "Show two-way travel time axis in seconds." },
  { key: "showDistanceAxis", category: "scale", label: "Distance axis", description: "Show a distance bar in meters or kilometers above the profile." },
  { key: "flipHorizontal", category: "scale", label: "Flip horizontally", description: "Reverse the profile left-to-right / right-to-left." },
  { key: "agc", category: "gain", label: "AGC", description: "Automatic gain control to balance amplitudes." },
  { key: "brightness", category: "gain", label: "Brightness / contrast", description: "Adjust display brightness and contrast and clip percentile." },
  { key: "noiseHighlight", category: "noise", label: "Noise highlight", description: "Overlay highlighting incoherent noise regions." },
  { key: "incoherent", category: "noise", label: "Incoherent-noise map", description: "Compute a map of incoherent noise energy." },
  { key: "freqDecomp", category: "noise", label: "Frequency decomposition", description: "Split the section into frequency bands." },
  { key: "envelope", category: "noise", label: "Envelope", description: "Instantaneous amplitude envelope attribute." },
  { key: "medianOn", category: "enhancement", label: "Median filter", description: "Directional median smoothing (horizontal, vertical, or both)." },
  { key: "dipOn", category: "enhancement", label: "Dip / structure-oriented smoothing", description: "Smooth along structural dip to enhance reflectors." },
  { key: "sharpenOn", category: "enhancement", label: "Sharpen", description: "Unsharp masking to sharpen reflector detail." },
  { key: "attribute", category: "attributes", label: "Seismic attributes", description: "Compute seismic attributes over a window." },
  { key: "horizonMode", category: "interpretation", label: "Horizon picking", description: "Pick horizons and export as CSV." },
  { key: "fkOn", category: "enhancement", label: "F-K dip fan", description: "Symmetric tapered 2-D Fourier fan rejects steep time-trace slopes." },
  { key: "bandpassOn", category: "enhancement", label: "Temporal band-pass", description: "FFT passband in Hz using effective working-grid sampling." },
  { key: "spectralRgb", category: "noise", label: "FFT spectral RGB", description: "Sampling-aware three-band FFT decomposition." },
  { key: "faultCandidate", category: "interpretation", label: "Fault candidate map", description: "Local adjacent-trace decorrelation; requires geological review." },
  { key: "trackHorizon", category: "interpretation", label: "Seeded horizon tracking", description: "Local adjacent-trace correlation from a user seed; stops at weak matches." },
  { key: "faultMode", category: "interpretation", label: "Fault picking", description: "Pick faults and export as CSV." },
];

export default {
  name: "list_features",
  title: "List features",
  description:
    "List the seismic processing and interpretation features SeismicEnhance supports. Optionally filter by category.",
  inputSchema: {
    category: z
      .enum(["display", "scale", "gain", "noise", "enhancement", "attributes", "interpretation"])
      .optional()
      .describe("Optional category to filter features by."),
  },
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: ({ category }: { category?: string }) => {
    const items = category ? FEATURES.filter((f) => f.category === category) : FEATURES;
    return {
      content: [{ type: "text" as const, text: JSON.stringify(items, null, 2) }],
      structuredContent: { count: items.length, features: items },
    };
  },
};
