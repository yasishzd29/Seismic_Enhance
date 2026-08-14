const ITEMS: { group: string; items: [string, string][] }[] = [
  {
    group: "Noise Visibility",
    items: [
      [
        "Noise Highlight",
        "Subtracts a smoothed image from the original; the residual heatmap exposes where random and high-frequency noise lives.",
      ],
      [
        "Incoherent Amplifier",
        "Boosts trace-to-trace variation so random (incoherent) noise stands out against laterally continuous reflectors.",
      ],
      [
        "Frequency Decomposition",
        "Splits the section into low/mid/high bands as RGB — frequency-specific noise (swell, acquisition) shows as color anomalies.",
      ],
      [
        "Trace Envelope",
        "Instantaneous amplitude via a Hilbert transform; noise bursts appear as bright blobs distinct from smooth geology.",
      ],
    ],
  },
  {
    group: "Enhancement",
    items: [
      [
        "Median Filter",
        "Removes random spikes while preserving sharp reflector edges — directional options target specific noise geometries.",
      ],
      [
        "Along-dip smoothing (SOF)",
        "Estimates local dip and smooths along reflectors instead of across them, strengthening continuity without blurring faults.",
      ],
      [
        "Reflector Sharpening",
        "Unsharp mask that enhances reflector continuity and fault edges for clearer structural interpretation.",
      ],
      [
        "AGC",
        "Balances amplitudes down a trace so weak deep reflectors become visible alongside strong shallow ones.",
      ],
    ],
  },
  {
    group: "Shortcuts",
    items: [
      ["H / F", "Toggle horizon / fault picking modes."],
      ["N / E", "Toggle noise highlight / envelope overlay."],
      ["C / R / ?", "Compare mode / reset view / open help."],
      ["U / Y", "Undo / redo (customizable in Shortcut modal)."],
    ],
  },
];

export function HelpModal({ onClose }: { onClose: () => void }) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 50,
      }}
      onClick={onClose}
    >
      <div
        className="sw-panel"
        style={{ width: 560, maxHeight: "80vh", padding: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sw-section-header" style={{ cursor: "default" }}>
          <span>Help — Filter meanings</span>
          <button className="sw-btn" aria-label="Close help" style={{ padding: "2px 8px" }} onClick={onClose}>
            ✕
          </button>
        </div>
        <div style={{ padding: 16, display: "flex", flexDirection: "column", gap: 16 }}>
          {ITEMS.map((group) => (
            <div key={group.group}>
              <div
                style={{
                  color: "var(--sw-accent)",
                  fontSize: 12,
                  fontWeight: 600,
                  marginBottom: 8,
                }}
              >
                {group.group}
              </div>
              {group.items.map(([key, value]) => (
                <div key={key} style={{ marginBottom: 8 }}>
                  <span className="sw-mono" style={{ fontSize: 12, color: "var(--sw-text)" }}>
                    {key}
                  </span>
                  <div style={{ fontSize: 11, color: "var(--sw-text-dim)", lineHeight: 1.4 }}>
                    {value}
                  </div>
                </div>
              ))}
            </div>
          ))}
        </div>
        <div
          style={{
            padding: "12px 16px",
            borderTop: "1px solid var(--sw-border)",
            fontSize: 11,
            color: "var(--sw-text-dim)",
          }}
        >
          Licensed under the{" "}
          <a
            href="/LICENSE"
            target="_blank"
            rel="noopener noreferrer"
            style={{ color: "var(--sw-accent)" }}
          >
            MIT License
          </a>
          .
        </div>
      </div>
    </div>
  );
}
