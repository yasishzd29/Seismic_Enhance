import { useEffect, useRef } from "react";
import { snrColor } from "../../lib/seismic/colormaps";
import type { Grid } from "../../lib/seismic/processing";
import { snrMap, spectrum, type TraceStats } from "../../lib/seismic/processing";

const NOISE_INFO: Record<TraceStats["noiseType"], { icon: string; color: string; label: string; desc: string }> = {
  random: { icon: "🔴", color: "var(--sw-red)", label: "Random noise", desc: "High trace-to-trace variance with a flat (white) spectrum — typical ambient/background noise." },
  coherent: { icon: "🟠", color: "var(--sw-orange)", label: "Coherent noise (multiples)", desc: "Periodic banding in the time direction suggests multiples or coherent interference." },
  acquisition: { icon: "🟡", color: "var(--sw-yellow)", label: "Acquisition noise", desc: "Energy bursts concentrated in specific traces, often from bad channels or shot artifacts." },
  clean: { icon: "🟢", color: "var(--sw-green)", label: "Low noise", desc: "Section appears clean with strong coherent reflectors and limited residual noise." },
};

export function RightPanel({
  grid,
  stats,
  onRecompute,
  snrCanvasRef,
}: {
  grid: Grid | null;
  stats: TraceStats | null;
  onRecompute: () => void;
  snrCanvasRef: React.RefObject<HTMLCanvasElement | null>;
}) {
  const specRef = useRef<HTMLCanvasElement>(null);

  // SNR thumbnail
  useEffect(() => {
    const cv = snrCanvasRef.current;
    if (!cv || !grid) return;
    const W = 232;
    const H = Math.max(60, Math.round((grid.height / grid.width) * W));
    cv.width = W;
    cv.height = H;
    const map = snrMap(grid);
    const img = new ImageData(W, H);
    for (let y = 0; y < H; y++) {
      for (let x = 0; x < W; x++) {
        const sx = Math.floor((x / W) * grid.width);
        const sy = Math.floor((y / H) * grid.height);
        const v = map.data[sy * grid.width + sx];
        const c = snrColor(v);
        const i = (y * W + x) * 4;
        img.data[i] = c[0];
        img.data[i + 1] = c[1];
        img.data[i + 2] = c[2];
        img.data[i + 3] = 255;
      }
    }
    cv.getContext("2d")!.putImageData(img, 0, 0);
  }, [grid, stats, snrCanvasRef]);

  // spectrum chart
  useEffect(() => {
    const cv = specRef.current;
    if (!cv || !grid) return;
    const W = 232;
    const H = 100;
    cv.width = W;
    cv.height = H;
    const ctx = cv.getContext("2d")!;
    ctx.fillStyle = "#0d1117";
    ctx.fillRect(0, 0, W, H);
    const { freq, powerDb } = spectrum(grid);
    if (!powerDb.length) return;
    const min = Math.min(...powerDb);
    const max = Math.max(...powerDb);
    const range = max - min || 1;
    ctx.strokeStyle = "#30363d";
    ctx.beginPath();
    ctx.moveTo(0, H - 1);
    ctx.lineTo(W, H - 1);
    ctx.stroke();
    ctx.strokeStyle = "#56d364";
    ctx.lineWidth = 1;
    ctx.beginPath();
    // dominant band detection (peak above mean)
    let peakIdx = 0;
    const mean = powerDb.reduce((a, b) => a + b, 0) / powerDb.length;
    for (let i = 0; i < powerDb.length; i++) {
      const x = (i / powerDb.length) * W;
      const y = H - 4 - ((powerDb[i] - min) / range) * (H - 8);
      if (i === 0) ctx.moveTo(x, y);
      else ctx.lineTo(x, y);
      if (powerDb[i] > powerDb[peakIdx]) peakIdx = i;
    }
    ctx.stroke();
    if (powerDb[peakIdx] > mean + 0.4 * range) {
      const x = (peakIdx / powerDb.length) * W;
      ctx.strokeStyle = "#f78166";
      ctx.setLineDash([3, 3]);
      ctx.beginPath();
      ctx.moveTo(x, 0);
      ctx.lineTo(x, H);
      ctx.stroke();
      ctx.setLineDash([]);
      ctx.fillStyle = "#f78166";
      ctx.font = "9px JetBrains Mono";
      ctx.fillText(`${freq[peakIdx].toFixed(3)} c/px`, Math.min(x + 3, W - 55), 11);
    }
  }, [grid, stats]);

  const noise = stats ? NOISE_INFO[stats.noiseType] : null;

  return (
    <div className="sw-panel" style={{ width: 260, flexShrink: 0 }}>
      <div className="sw-section-header" style={{ cursor: "default" }}>
        <span>Noise Diagnostics</span>
        <button className="sw-btn" style={{ padding: "2px 6px", fontSize: 10 }} onClick={onRecompute} disabled={!grid}>
          Recompute
        </button>
      </div>

      {!grid && <div style={{ padding: 12, fontSize: 12, color: "var(--sw-text-dim)" }}>Load a section to view diagnostics.</div>}

      {grid && (
        <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 14 }}>
          <div>
            <div className="sw-label"><span>Signal-to-Noise Map</span></div>
            <canvas ref={snrCanvasRef} style={{ width: "100%", border: "1px solid var(--sw-border-soft)", display: "block" }} />
            <div style={{ fontSize: 10, color: "var(--sw-text-dim)", marginTop: 4 }}>
              Low-SNR zones appear red — target for masking or reprocessing.
            </div>
          </div>

          <div>
            <div className="sw-label"><span>Amplitude Spectrum</span><span className="sw-mono">dB</span></div>
            <canvas ref={specRef} style={{ width: "100%", border: "1px solid var(--sw-border-soft)", display: "block" }} />
          </div>

          {stats && (
            <div>
              <div className="sw-label"><span>Trace Statistics</span></div>
              <table className="sw-stat-table">
                <tbody>
                  <tr><td>Total traces</td><td>{stats.totalTraces}</td></tr>
                  <tr><td>Mean amplitude</td><td>{stats.meanAmp.toFixed(3)}</td></tr>
                  <tr><td>RMS amplitude</td><td>{stats.rmsAmp.toFixed(3)}</td></tr>
                  <tr><td>Noise power</td><td>{stats.noisePower.toFixed(4)}</td></tr>
                  <tr><td>Estimated SNR</td><td>{stats.snrDb.toFixed(1)} dB</td></tr>
                  <tr><td>% low-SNR traces</td><td>{stats.pctLowSnr.toFixed(1)}%</td></tr>
                </tbody>
              </table>
            </div>
          )}

          {noise && (
            <div>
              <div className="sw-label"><span>Noise Type (estimate)</span></div>
              <div className="sw-badge" style={{ borderColor: noise.color, color: noise.color }}>
                <span>{noise.icon}</span> {noise.label}
              </div>
              <div style={{ fontSize: 10, color: "var(--sw-text-dim)", marginTop: 6, lineHeight: 1.4 }}>{noise.desc}</div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}