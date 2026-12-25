import { useEffect, useRef } from "react";
import { snrColor } from "../../lib/seismic/colormaps";
import type { Grid } from "../../lib/seismic/processing";
import { snrMap, spectrum, type TraceStats } from "../../lib/seismic/processing";
import type { SegyMetadata } from "../../lib/seismic/segy";

const TYPE_INFO: Record<TraceStats["noiseType"], { color: string; label: string; desc: string }> = {
  "coherent-dominant": {
    color: "var(--sw-green)",
    label: "Coherent-dominant",
    desc: "The section's energy is dominated by coherent reflector signal (peaked spectrum with roll-off), not random noise.",
  },
  "random-dominant": {
    color: "var(--sw-red)",
    label: "Random-dominant",
    desc: "The section's energy is dominated by broadband random noise (flat/white spectrum).",
  },
  "coherent-noise": {
    color: "var(--sw-orange)",
    label: "Coherent noise present",
    desc: "Narrowband spikes or periodic banding suggest coherent noise such as multiples or acquisition artifacts.",
  },
};

const LEVEL_INFO: Record<TraceStats["noiseLevel"], { icon: string; color: string; label: string }> =
  {
    low: { icon: "🟢", color: "var(--sw-green)", label: "Low noise" },
    moderate: { icon: "🟡", color: "var(--sw-yellow)", label: "Moderate noise" },
    high: { icon: "🔴", color: "var(--sw-red)", label: "High noise" },
  };

function buildSummary(stats: TraceStats): string {
  const snr = `${stats.snrDb.toFixed(1)} dB`;
  const pct = `${stats.pctLowSnr.toFixed(1)}%`;
  const { noiseType, noiseLevel } = stats;

  if (noiseType === "coherent-dominant" && noiseLevel === "low") {
    return `Section appears clean with strong coherent reflectors and limited residual noise (SNR ${snr}, ${pct} low-SNR traces).`;
  }
  if (noiseType === "coherent-dominant") {
    return `Strong coherent reflectors are visible, but the estimated SNR is low (${snr}) and ${pct} of traces fall below the SNR threshold. Consider reprocessing or masking low-SNR zones.`;
  }
  if (noiseType === "random-dominant") {
    return `The section is dominated by broadband random noise (SNR ${snr}, ${pct} low-SNR traces). It may need filtering or stacking before interpretation.`;
  }
  return `Coherent noise (multiples or acquisition artifacts) appears present. SNR is ${snr} with ${pct} of traces below the SNR threshold — consider targeted demultiple/denoise before interpretation.`;
}

export function RightPanel({
  grid,
  stats,
  processedStats,
  metadata,
  pipelinePhase,
  onRecompute,
  snrCanvasRef,
}: {
  grid: Grid | null;
  stats: TraceStats | null;
  processedStats: TraceStats | null;
  metadata: SegyMetadata | null;
  pipelinePhase: string;
  onRecompute: () => void;
  snrCanvasRef: React.RefObject<HTMLCanvasElement | null>;
}) {
  const specRef = useRef<HTMLCanvasElement>(null);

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

  const typeInfo = stats ? TYPE_INFO[stats.noiseType] : null;
  const levelInfo = stats ? LEVEL_INFO[stats.noiseLevel] : null;

  return (
    <div className="sw-panel" style={{ width: 280, flexShrink: 0 }}>
      <div className="sw-section-header" style={{ cursor: "default" }}>
        <span>Diagnostics</span>
        <button
          className="sw-btn"
          style={{ padding: "2px 6px", fontSize: 10 }}
          onClick={onRecompute}
          disabled={!grid}
        >
          Recompute
        </button>
      </div>

      {!grid && (
        <div style={{ padding: 12, fontSize: 12, color: "var(--sw-text-dim)" }}>
          Load a section to view diagnostics and metadata.
        </div>
      )}

      {grid && (
        <div style={{ padding: 12, display: "flex", flexDirection: "column", gap: 14 }}>
          <div style={{ fontSize: 11, color: "var(--sw-text-dim)" }}>
            Pipeline stage:{" "}
            <span style={{ color: "var(--sw-text)" }}>{pipelinePhase || "Idle"}</span>
          </div>

          <div>
            <div className="sw-label">
              <span>Signal-to-Noise Map</span>
            </div>
            <canvas
              ref={snrCanvasRef}
              style={{ width: "100%", border: "1px solid var(--sw-border-soft)", display: "block" }}
            />
            <div style={{ fontSize: 10, color: "var(--sw-text-dim)", marginTop: 4 }}>
              Low-SNR zones appear red — target for masking or reprocessing.
            </div>
          </div>

          <div>
            <div className="sw-label">
              <span>Legacy spatial spectrum</span>
              <span className="sw-mono">dB</span>
            </div>
            <canvas
              ref={specRef}
              style={{ width: "100%", border: "1px solid var(--sw-border-soft)", display: "block" }}
            />
          </div>

          {stats && (
            <div>
              <div className="sw-label">
                <span>Raw Trace Statistics</span>
              </div>
              <table className="sw-stat-table">
                <tbody>
                  <tr>
                    <td>Total traces</td>
                    <td>{stats.totalTraces}</td>
                  </tr>
                  <tr>
                    <td>Mean amplitude</td>
                    <td>{stats.meanAmp.toFixed(3)}</td>
                  </tr>
                  <tr>
                    <td>RMS amplitude</td>
                    <td>{stats.rmsAmp.toFixed(3)}</td>
                  </tr>
                  <tr>
                    <td>Noise power</td>
                    <td>{stats.noisePower.toFixed(4)}</td>
                  </tr>
                  <tr>
                    <td>Estimated SNR</td>
                    <td>{stats.snrDb.toFixed(1)} dB</td>
                  </tr>
                  <tr>
                    <td>% low-SNR traces</td>
                    <td>{stats.pctLowSnr.toFixed(1)}%</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {stats && processedStats && (
            <div>
              <div className="sw-label">
                <span>QA Delta (Signal - Raw)</span>
              </div>
              <table className="sw-stat-table">
                <tbody>
                  <tr>
                    <td>SNR delta</td>
                    <td>{(processedStats.snrDb - stats.snrDb).toFixed(2)} dB</td>
                  </tr>
                  <tr>
                    <td>Low-SNR trace delta</td>
                    <td>{(processedStats.pctLowSnr - stats.pctLowSnr).toFixed(2)}%</td>
                  </tr>
                  <tr>
                    <td>RMS amplitude delta</td>
                    <td>{(processedStats.rmsAmp - stats.rmsAmp).toFixed(3)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          )}

          {stats && levelInfo && typeInfo && (
            <div>
              <div className="sw-label">
                <span>Noise Assessment</span>
              </div>
              <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    style={{ fontSize: 10, color: "var(--sw-text-dim)", width: 68, flexShrink: 0 }}
                  >
                    Noise Level
                  </span>
                  <div
                    className="sw-badge"
                    style={{ borderColor: levelInfo.color, color: levelInfo.color }}
                  >
                    <span>{levelInfo.icon}</span> {levelInfo.label}
                  </div>
                </div>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <span
                    style={{ fontSize: 10, color: "var(--sw-text-dim)", width: 68, flexShrink: 0 }}
                  >
                    Noise Type
                  </span>
                  <div
                    className="sw-badge"
                    style={{ borderColor: typeInfo.color, color: typeInfo.color }}
                  >
                    {typeInfo.label}
                  </div>
                </div>
              </div>
              <div
                style={{ fontSize: 10, color: "var(--sw-text-dim)", marginTop: 8, lineHeight: 1.4 }}
              >
                {buildSummary(stats)}
              </div>
            </div>
          )}

          {metadata && (
            <div>
              <div className="sw-label">
                <span>SEG-Y metadata</span>
              </div>
              <table className="sw-stat-table">
                <tbody>
                  <tr>
                    <td>Sample interval</td>
                    <td>{metadata.sampleIntervalUs} µs</td>
                  </tr>
                  <tr>
                    <td>Sample format</td>
                    <td>
                      {metadata.sampleFormat} ({metadata.sampleFormatName})
                    </td>
                  </tr>
                  <tr>
                    <td>CDP / Inline</td>
                    <td>
                      {metadata.traceHeaderSummary.cdp} / {metadata.traceHeaderSummary.inline}
                    </td>
                  </tr>
                  <tr>
                    <td>Crossline / Offset</td>
                    <td>
                      {metadata.traceHeaderSummary.crossline} / {metadata.traceHeaderSummary.offset}
                    </td>
                  </tr>
                  <tr>
                    <td>Source X / Y</td>
                    <td>
                      {metadata.traceHeaderSummary.sourceX} / {metadata.traceHeaderSummary.sourceY}
                    </td>
                  </tr>
                </tbody>
              </table>
              <div
                style={{
                  marginTop: 6,
                  fontSize: 10,
                  color: "var(--sw-text-dim)",
                  lineHeight: 1.45,
                }}
              >
                Header preview: {metadata.textualHeaderPreview || "N/A"}
              </div>
            </div>
          )}
        </div>
      )}
    </div>
  );
}
