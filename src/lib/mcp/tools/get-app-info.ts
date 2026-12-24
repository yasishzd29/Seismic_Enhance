
export default {
  name: "get_app_info",
  title: "Get app info",
  description:
    "Return an overview of the SeismicEnhance app: what it does, supported file formats, and its main capability areas.",
  inputSchema: {},
  annotations: { readOnlyHint: true, idempotentHint: true, openWorldHint: false },
  handler: () => {
    const info = {
      name: "SeismicEnhance",
      tagline: "Seismic Profile Enhancement & Interpretation",
      description:
        "A fully client-side, browser-based workstation for loading, enhancing, and interpreting 2D seismic reflection profiles. All processing runs locally in the browser \u2014 no data is uploaded to a server.",
      supportedFormats: [".segy", ".sgy", ".sg8"],
      maxFileSizeMB: 350,
      capabilityAreas: [
        "Display & scaling (grey/density/wiggle, colormaps, vertical/horizontal zoom, TWT & distance axes, horizontal flip)",
        "Gain (AGC, amplitude clipping, brightness, contrast)",
        "Noise diagnostics (noise highlight, incoherent-noise map, frequency decomposition, envelope)",
        "Enhancement filters (median, dip/structure-oriented smoothing, unsharp sharpening)",
        "Seismic attributes, temporal PSD and F-K dip-fan filtering",
        "Interpretation (manual picking, seeded horizon tracking, fault candidate discontinuity map)",
        "Export (view and publication PNG, numeric working-grid CSV, derived normalized SEG-Y)",
      ],
      documentationUrl: "/documentation.html",
    };
    return { content: [{ type: "text" as const, text: JSON.stringify(info, null, 2) }], structuredContent: info };
  },
};
