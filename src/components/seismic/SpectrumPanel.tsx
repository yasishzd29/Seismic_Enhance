import { useMemo, useState } from "react";
import type { Spectrum } from "../../lib/seismic/spectral";
export function SpectrumPanel({
  raw,
  filtered,
  low,
  high,
  onBand,
  bandpassOn,
  onToggleBand,
}: {
  raw: Spectrum;
  filtered: Spectrum | null;
  low: number;
  high: number;
  onBand: (lo: number, hi: number) => void;
  bandpassOn: boolean;
  onToggleBand: () => void;
}) {
  const [zoom, setZoom] = useState(1);
  const [cursor, setCursor] = useState<number | null>(null);
  const [compare, setCompare] = useState(true);
  const maxHz = raw.nyquist / zoom;
  const maxDb = Math.max(...raw.db, ...(filtered?.db ?? [])),
    minDb = maxDb - 80;
  const W = 600,
    H = 236,
    L = 48,
    R = 14,
    T = 16,
    B = 36;
  const px = (f: number) => L + (f / maxHz) * (W - L - R);
  const py = (d: number) => T + ((maxDb - Math.max(minDb, d)) / 80) * (H - T - B);
  const paths = useMemo(() => {
    const path = (s: Spectrum) =>
      s.hz
        .map((f, i) =>
          f <= maxHz ? `${i === 0 ? "M" : "L"}${px(f).toFixed(2)},${py(s.db[i]).toFixed(2)}` : "",
        )
        .join(" ");
    return { raw: path(raw), filtered: filtered ? path(filtered) : "" };
    // functions depend only on chart bounds above.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [raw, filtered, maxHz, maxDb]);
  const index =
    cursor === null ? null : Math.min(raw.hz.length - 1, Math.round(cursor / (raw.hz[1] || 1)));
  return (
    <section className="sw-spectrum" aria-label="Interactive frequency spectrum">
      <div className="sw-spectrum-heading">
        <div>
          <strong>Temporal frequency spectrum</strong>
          <small>
            Mean-removed Hann periodogram · {raw.traceCount} sampled traces · normalized
            amplitude²/Hz
          </small>
        </div>
        <label className="sw-inline-label">
          Zoom{" "}
          <select
            className="sw-input"
            aria-label="Spectrum zoom"
            value={zoom}
            onChange={(e) => setZoom(Number(e.target.value))}
          >
            <option value={1}>Full</option>
            <option value={2}>2×</option>
            <option value={4}>4×</option>
          </select>
        </label>
      </div>
      <div className="sw-spectrum-meta">
        <span>
          <i className="sw-dot raw" /> Raw peak <b>{raw.peakHz.toFixed(1)} Hz</b>
        </span>
        <span>
          <i className="sw-dot filtered" /> Processed peak{" "}
          <b>{filtered ? filtered.peakHz.toFixed(1) + " Hz" : "—"}</b>
        </span>
        <label>
          <input type="checkbox" checked={compare} onChange={(e) => setCompare(e.target.checked)} />{" "}
          Compare
        </label>
      </div>
      <svg
        viewBox={`0 0 ${W} ${H}`}
        className="sw-spectrum-chart"
        role="img"
        aria-label="Power spectral density against temporal frequency in hertz"
        onPointerMove={(e) => {
          const matrix = e.currentTarget.getScreenCTM();
          if (!matrix) return;
          const p = new DOMPoint(e.clientX, e.clientY).matrixTransform(matrix.inverse());
          setCursor(Math.max(0, Math.min(maxHz, ((p.x - L) / (W - L - R)) * maxHz)));
        }}
        onPointerLeave={() => setCursor(null)}
      >
        <rect x={L} y={T} width={W - L - R} height={H - T - B} rx="3" fill="#101b29" />
        {Array.from({ length: 5 }, (_, i) => {
          const y = T + (i * (H - T - B)) / 4;
          return (
            <g key={i}>
              <line x1={L} x2={W - R} y1={y} y2={y} stroke="#2b4054" />
              <text x={L - 7} y={y + 4} textAnchor="end" fill="#a5b6c8" fontSize="10">
                {(maxDb - i * 20).toFixed(0)}
              </text>
            </g>
          );
        })}
        {Array.from({ length: 6 }, (_, i) => {
          const f = (i * maxHz) / 5,
            x = px(f);
          return (
            <g key={i}>
              <line x1={x} x2={x} y1={T} y2={H - B} stroke="#223347" />
              <text x={x} y={H - B + 15} textAnchor="middle" fill="#a5b6c8" fontSize="10">
                {f.toFixed(0)}
              </text>
            </g>
          );
        })}
        {low < maxHz && (
          <rect
            x={px(Math.max(0, low))}
            y={T}
            width={Math.max(0, px(Math.min(maxHz, high)) - px(Math.max(0, low)))}
            height={H - T - B}
            fill="#48c9b0"
            opacity=".12"
          />
        )}
        <path d={paths.raw} fill="none" stroke="#90a5ba" strokeWidth="1.7" />
        {compare && <path d={paths.filtered} fill="none" stroke="#4ee0c1" strokeWidth="1.9" />}
        {index !== null && (
          <line
            x1={px(raw.hz[index])}
            x2={px(raw.hz[index])}
            y1={T}
            y2={H - B}
            stroke="#fff"
            strokeDasharray="3 3"
          />
        )}
        <text x={(L + W - R) / 2} y={H - 3} textAnchor="middle" fill="#a5b6c8" fontSize="11">
          Frequency (Hz)
        </text>
        <text
          x="12"
          y={H / 2}
          transform={`rotate(-90 12 ${H / 2})`}
          textAnchor="middle"
          fill="#a5b6c8"
          fontSize="11"
        >
          PSD (dB)
        </text>
      </svg>
      <div className="sw-spectrum-meta">
        <span>
          {index === null
            ? "Hover to inspect frequency"
            : `${raw.hz[index].toFixed(2)} Hz · raw ${raw.db[index].toFixed(1)} dB${filtered ? " · processed " + filtered.db[index].toFixed(1) + " dB" : ""}`}
        </span>
        <span>Nyquist {raw.nyquist.toFixed(1)} Hz</span>
      </div>
      <div className="sw-band-controls">
        <label>
          Low cut (Hz)
          <input
            className="sw-input"
            type="number"
            min={0}
            max={Math.min(high, raw.nyquist)}
            value={low}
            onChange={(e) => onBand(Math.max(0, Math.min(high, Number(e.target.value))), high)}
          />
        </label>
        <label>
          High cut (Hz)
          <input
            className="sw-input"
            type="number"
            min={low}
            max={raw.nyquist}
            value={high}
            onChange={(e) =>
              onBand(low, Math.max(low, Math.min(raw.nyquist, Number(e.target.value))))
            }
          />
        </label>
      </div>
      <div className="sw-spectrum-meta">
        <button className="sw-btn sw-btn-accent" aria-pressed={bandpassOn} onClick={onToggleBand}>
          {bandpassOn ? "Disable band-pass" : "Apply band-pass"}
        </button>
        <small>Shaded area: selected frequency band. Cosine transition: 5 Hz.</small>
      </div>
    </section>
  );
}
