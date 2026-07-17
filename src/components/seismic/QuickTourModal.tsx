const STEPS = [
  {
    title: "1) Load data",
    body: "Start with Upload SEG-Y or Load Demo to explore the app without external files.",
  },
  {
    title: "2) Diagnose quality",
    body: "Use the right panel SNR map + spectrum to identify noisy intervals before enhancement.",
  },
  {
    title: "3) Enhance reflectors",
    body: "Enable AGC, median, dip smoothing, and sharpening to improve continuity while preserving faults.",
  },
  {
    title: "4) Interpret",
    body: "Toggle Horizon/Fault mode, pick structures, add markers, and manage visibility in Pick Manager.",
  },
  {
    title: "5) Reproduce and export",
    body: "Export recipe and interpretation package to share settings, QA deltas, picks, and metadata.",
  },
];

export function QuickTourModal({
  step,
  onStep,
  onClose,
}: {
  step: number;
  onStep: (next: number) => void;
  onClose: () => void;
}) {
  const clamped = Math.max(0, Math.min(STEPS.length - 1, step));
  const item = STEPS[clamped];
  const isLast = clamped === STEPS.length - 1;

  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.65)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 70,
      }}
      onClick={onClose}
    >
      <div
        className="sw-panel"
        style={{ width: 480, padding: 20 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div style={{ fontSize: 11, color: "var(--sw-accent)", marginBottom: 6 }}>Quick tour</div>
        <h3 style={{ margin: 0, fontSize: 18 }}>{item.title}</h3>
        <p style={{ marginTop: 10, color: "var(--sw-text-dim)", fontSize: 13, lineHeight: 1.55 }}>
          {item.body}
        </p>
        <div
          style={{
            display: "flex",
            alignItems: "center",
            justifyContent: "space-between",
            marginTop: 14,
          }}
        >
          <span className="sw-mono" style={{ fontSize: 11, color: "var(--sw-text-dim)" }}>
            {clamped + 1} / {STEPS.length}
          </span>
          <div style={{ display: "flex", gap: 8 }}>
            <button className="sw-btn" onClick={() => onStep(clamped - 1)} disabled={clamped === 0}>
              Back
            </button>
            <button className="sw-btn" onClick={() => (isLast ? onClose() : onStep(clamped + 1))}>
              {isLast ? "Finish" : "Next"}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
