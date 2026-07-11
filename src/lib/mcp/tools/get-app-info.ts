import { defineTool } from "@lovable.dev/mcp-js";

export default defineTool({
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
      maxFileSizeMB: 200,
      capabilityAreas: [
        "Display & scaling (grey/density/wiggle, colormaps, vertical/horizontal zoom, TWT & distance axes, horizontal flip)",
        "Gain (AGC, amplitude clipping, brightness, contrast)",
        "Noise diagnostics (noise highlight, incoherent-noise map, frequency decomposition, envelope)",
        "Enhancement filters (median, dip/structure-oriented smoothing, unsharp sharpening)",
        "Seismic attributes",
        "Interpretation (horizon and fault picking, CSV export)",
        "Export (view PNG, enhanced PNG, noise map PNG)",
      ],
      documentationUrl: "/documentation.html",
    };
    return { content: [{ type: "text", text: JSON.stringify(info, null, 2) }], structuredContent: info };
  },
});