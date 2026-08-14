import { Fragment } from "react";
import type { Hotkeys } from "./settings";

const LABELS: Record<keyof Hotkeys, string> = {
  horizonMode: "Toggle horizon mode",
  faultMode: "Toggle fault mode",
  noiseHighlight: "Toggle noise highlight",
  envelope: "Toggle envelope",
  compare: "Toggle compare",
  resetView: "Reset view",
  help: "Open help",
  undo: "Undo",
  redo: "Redo",
  shortcuts: "Open shortcut sheet",
};

export function ShortcutModal({
  hotkeys,
  onChange,
  onReset,
  onClose,
}: {
  hotkeys: Hotkeys;
  onChange: <K extends keyof Hotkeys>(key: K, value: Hotkeys[K]) => void;
  onReset: () => void;
  onClose: () => void;
}) {
  return (
    <div
      style={{
        position: "fixed",
        inset: 0,
        background: "rgba(0,0,0,0.6)",
        display: "flex",
        alignItems: "center",
        justifyContent: "center",
        zIndex: 60,
      }}
      onClick={onClose}
    >
      <div
        className="sw-panel"
        style={{ width: 540, maxHeight: "80vh", padding: 0 }}
        onClick={(e) => e.stopPropagation()}
      >
        <div className="sw-section-header" style={{ cursor: "default" }}>
          <span>Shortcut Cheat Sheet</span>
          <button className="sw-btn" aria-label="Close shortcut cheat sheet" style={{ padding: "2px 8px" }} onClick={onClose}>
            ✕
          </button>
        </div>
        <div style={{ padding: 16, display: "grid", gridTemplateColumns: "1fr auto", gap: 8 }}>
          {(Object.keys(LABELS) as (keyof Hotkeys)[]).map((key) => (
            <Fragment key={key}>
              <div style={{ fontSize: 12, color: "var(--sw-text-dim)" }}>{LABELS[key]}</div>
              <input
                className="sw-input sw-mono"
                style={{ width: 48, textAlign: "center", textTransform: "lowercase" }}
                maxLength={1}
                value={hotkeys[key]}
                onChange={(e) =>
                  onChange(key, e.target.value.slice(0, 1).toLowerCase() || hotkeys[key])
                }
              />
            </Fragment>
          ))}
        </div>
        <div style={{ display: "flex", justifyContent: "space-between", padding: "0 16px 16px" }}>
          <button className="sw-btn" onClick={onReset}>
            Reset defaults
          </button>
          <button className="sw-btn sw-btn-accent" onClick={onClose}>
            Done
          </button>
        </div>
      </div>
    </div>
  );
}
