import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { runPipeline } from "../../lib/seismic/pipeline";
import {
  computeStats,
  gridToImageData,
  type Grid,
  type TraceStats,
} from "../../lib/seismic/processing";
import { HelpModal } from "./HelpModal";
import { LeftPanel } from "./LeftPanel";
import { RightPanel } from "./RightPanel";
import { SeismicCanvas } from "./SeismicCanvas";
import { DEFAULT_SETTINGS, FILTER_KEYS, type Pick, type Settings } from "./settings";
import { parseSegy } from "../../lib/seismic/segy";

function downloadCanvas(canvas: HTMLCanvasElement, name: string) {
  canvas.toBlob((blob) => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = document.createElement("a");
    a.href = url;
    a.download = name;
    a.click();
    URL.revokeObjectURL(url);
  });
}

function downloadText(text: string, name: string) {
  const blob = new Blob([text], { type: "text/csv" });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function SeismicWorkstation() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [original, setOriginal] = useState<Grid | null>(null);
  const [originalImg, setOriginalImg] = useState<ImageData | null>(null);
  const [processed, setProcessed] = useState<ImageData | null>(null);
  const [stats, setStats] = useState<TraceStats | null>(null);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loadMsg, setLoadMsg] = useState("");
  const [readout, setReadout] = useState<{ trace: number; time: number; amp: number } | null>(null);
  const [help, setHelp] = useState(false);
  const [fileName, setFileName] = useState<string>("");
  const [resetSignal, setResetSignal] = useState(0);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const set = useCallback(<K extends keyof Settings>(k: K, v: Settings[K]) => {
    setSettings((s) => ({ ...s, [k]: v }));
  }, []);

  const MAX_MB = 200;
  const checkSize = useCallback((file: File) => {
    if (file.size > MAX_MB * 1024 * 1024) {
      alert(`File too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum supported size is ${MAX_MB} MB.`);
      return false;
    }
    return true;
  }, []);

  // Load SEG-Y file
  const loadSegyFile = useCallback((file: File) => {
    if (!checkSize(file)) return;
    setFileName(file.name);
    setLoading(true);
    setProgress(0);
    setLoadMsg("Parsing SEG-Y…");
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const { grid, traces, samples } = parseSegy(reader.result as ArrayBuffer, {
          maxDim: 4096,
          onProgress: (pct) => setProgress(pct),
        });
        const wasDownsampled = traces < grid.width || samples < grid.height;
        setLoadMsg(wasDownsampled ? `Loaded (downsampled to ${grid.width}×${grid.height})` : "Loaded");
        setOriginal(grid);
        setOriginalImg(gridToImageData(grid, { mode: "grey", colormap: "Greys", reverse: false }));
        setStats(computeStats(grid));
        setResetSignal((n) => n + 1);
      } catch (err) {
        console.error(err);
        alert(`Failed to read SEG-Y file: ${(err as Error).message}`);
      } finally {
        setLoading(false);
        setProgress(0);
        setTimeout(() => setLoadMsg(""), 3000);
      }
    };
    reader.readAsArrayBuffer(file);
  }, [checkSize]);

  const loadCsvFile = useCallback((file: File) => {
    if (!checkSize(file)) return;
    setFileName(file.name);
    const reader = new FileReader();
    reader.onload = () => {
      const text = reader.result as string;
      const rows = text.trim().split(/\r?\n/).map((r) => r.split(/[,\t;]+/).map(Number));
      const height = rows.length;
      const width = Math.max(...rows.map((r) => r.length));
      const raw = new Float32Array(width * height);
      let min = Infinity;
      let max = -Infinity;
      for (let y = 0; y < height; y++)
        for (let x = 0; x < width; x++) {
          const v = rows[y][x] ?? 0;
          raw[y * width + x] = v;
          if (v < min) min = v;
          if (v > max) max = v;
        }
      const range = max - min || 1;
      for (let i = 0; i < raw.length; i++) raw[i] = (raw[i] - min) / range;
      const grid: Grid = { data: raw, width, height };
      setOriginal(grid);
      setOriginalImg(gridToImageData(grid, { mode: "grey", colormap: "Greys", reverse: false }));
      setStats(computeStats(grid));
      setResetSignal((n) => n + 1);
    };
    reader.readAsText(file);
  }, [checkSize]);

  const loadSegyFile = useCallback((file: File) => {
    if (!checkSize(file)) return;
    setFileName(file.name);
    setLoading(true);
    setProgress(0);
    setLoadMsg("Parsing SEG-Y…");
    const reader = new FileReader();
    reader.onload = () => {
      try {
        const { grid, traces, samples } = parseSegy(reader.result as ArrayBuffer, {
          maxDim: 4096,
          onProgress: (pct) => setProgress(pct),
        });
        const wasDownsampled = traces < grid.width || samples < grid.height;
        setLoadMsg(wasDownsampled ? `Loaded (downsampled to ${grid.width}×${grid.height})` : "Loaded");
        setOriginal(grid);
        setOriginalImg(gridToImageData(grid, { mode: "grey", colormap: "Greys", reverse: false }));
        setStats(computeStats(grid));
        setResetSignal((n) => n + 1);
      } catch (err) {
        console.error(err);
        alert(`Failed to read SEG-Y file: ${(err as Error).message}`);
      } finally {
        setLoading(false);
        setProgress(0);
        setTimeout(() => setLoadMsg(""), 3000);
      }
    };
    reader.readAsArrayBuffer(file);
  }, [checkSize]);

  const handleFile = useCallback(
    (file: File) => {
      if (/\.(seg?y|sgy|sg8)$/i.test(file.name)) {
        loadSegyFile(file);
      } else {
        alert("Only SEG-Y files (.segy, .sgy, .sg8) are supported.");
      }
    },
    [loadSegyFile],
  );


  // Pipeline (debounced + spinner)
  const anyFilter = useMemo(() => FILTER_KEYS.some((k) => settings[k]) || settings.mode !== "grey", [settings]);
  useEffect(() => {
    if (!original) {
      setProcessed(null);
      return;
    }
    let cancelled = false;
    const heavy = settings.dipOn || settings.envelope || settings.medianOn || anyFilter;
    if (heavy) setLoading(true);
    const t = setTimeout(() => {
      const out = runPipeline(original, settings);
      if (!cancelled) {
        setProcessed(out);
        setLoading(false);
      }
    }, heavy ? 20 : 0);
    return () => {
      cancelled = true;
      clearTimeout(t);
    };
  }, [original, settings, anyFilter]);

  // Keyboard shortcuts
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      switch (e.key.toLowerCase()) {
        case "h": set("horizonMode", !settings.horizonMode); if (!settings.horizonMode) set("faultMode", false); break;
        case "f": set("faultMode", !settings.faultMode); if (!settings.faultMode) set("horizonMode", false); break;
        case "n": set("noiseHighlight", !settings.noiseHighlight); break;
        case "e": set("envelope", !settings.envelope); break;
        case "c": set("compare", !settings.compare); break;
        case "r": setResetSignal((n) => n + 1); break;
        case "?": setHelp((v) => !v); break;
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [settings, set]);

  const resetFilters = useCallback(() => {
    setSettings((s) => ({
      ...DEFAULT_SETTINGS,
      mode: s.mode,
      colormap: s.colormap,
      reverse: s.reverse,
      horizonMode: s.horizonMode,
      faultMode: s.faultMode,
      pickColor: s.pickColor,
      compare: s.compare,
    }));
  }, []);

  const exportPicks = useCallback(() => {
    const lines = ["trace_index,time_ms,pick_type,color"];
    for (const p of picks) for (const pt of p.points) lines.push(`${pt.trace},${pt.time},${p.type},${p.color}`);
    downloadText(lines.join("\n"), "seismic_picks.csv");
  }, [picks]);

  const exportView = useCallback(() => {
    if (canvasRef.current) downloadCanvas(canvasRef.current, "seismic_view.png");
  }, []);

  const exportEnhanced = useCallback(() => {
    if (!processed) return;
    const off = document.createElement("canvas");
    off.width = processed.width;
    off.height = processed.height;
    off.getContext("2d")!.putImageData(processed, 0, 0);
    downloadCanvas(off, "seismic_enhanced.png");
  }, [processed]);

  const exportNoiseMap = useCallback(() => {
    if (snrCanvasRef.current) downloadCanvas(snrCanvasRef.current, "seismic_snr_map.png");
  }, []);

  const recompute = useCallback(() => {
    if (original) setStats(computeStats(original));
  }, [original]);

  // drag & drop
  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) {
      if (/\.(seg?y|sgy|sg8)$/i.test(file.name)) {
        handleFile(file);
      } else {
        alert("Only SEG-Y files (.segy, .sgy, .sg8) are supported.");
      }
    }
  };

  return (
    <div className="sw-root" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      {/* Header */}
      <header
        style={{
          display: "flex",
          alignItems: "center",
          gap: 12,
          padding: "8px 14px",
          background: "var(--sw-panel)",
          borderBottom: "1px solid var(--sw-border)",
          flexShrink: 0,
        }}
      >
        <span style={{ fontWeight: 600, fontSize: 14, letterSpacing: "0.02em" }}>
          <span style={{ color: "var(--sw-accent)" }}>◢</span> SeisScope
          <span style={{ color: "var(--sw-text-dim)", fontWeight: 400, fontSize: 11, marginLeft: 8 }}>
            Profile Enhancement & Interpretation
          </span>
        </span>
        {fileName && <span className="sw-mono" style={{ fontSize: 11, color: "var(--sw-text-dim)" }}>{fileName}</span>}
        {loadMsg && <span className="sw-mono" style={{ fontSize: 11, color: "var(--sw-accent)" }}>{loadMsg}</span>}
        <div style={{ flex: 1 }} />
        <input
          ref={fileInputRef}
          type="file"
          accept=".segy,.sgy,.sg8"
          style={{ display: "none" }}
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
        />
        <button className="sw-btn sw-btn-accent" onClick={() => fileInputRef.current?.click()}>Upload SEG-Y</button>
        <button className="sw-btn" onClick={exportView} disabled={!processed}>Export View</button>
        <button className="sw-btn" onClick={exportEnhanced} disabled={!processed}>Export Enhanced</button>
        <button className="sw-btn" onClick={exportNoiseMap} disabled={!original}>Export Noise Map</button>
        <button className={`sw-btn sw-btn-accent${settings.compare ? " active" : ""}`} onClick={() => set("compare", !settings.compare)}>Compare (C)</button>
        <button className="sw-btn" onClick={() => setHelp(true)}>?</button>
      </header>

      {/* Loading overlay */}
      {loading && (
        <div
          style={{
            position: "fixed",
            top: 0, left: 0, right: 0, bottom: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.6)",
            zIndex: 100,
            gap: 12,
          }}
        >
          <div className="sw-mono" style={{ color: "var(--sw-text)" }}>{loadMsg || "Processing…"}</div>
          <div style={{ width: 240, height: 4, background: "var(--sw-border)", borderRadius: 2, overflow: "hidden" }}>
            <div
              style={{
                width: `${progress}%`,
                height: "100%",
                background: "var(--sw-accent)",
                transition: "width 0.2s ease",
              }}
            />
          </div>
          <div className="sw-mono" style={{ fontSize: 11, color: "var(--sw-text-dim)" }}>{progress}%</div>
        </div>
      )}

      {/* Body */}
      <div style={{ display: "flex", flex: 1, minHeight: 0, gap: 0 }}>
        <LeftPanel
          s={settings}
          set={set}
          hasData={!!original}
          onResetFilters={resetFilters}
          onClearPicks={() => setPicks([])}
          onExportPicks={exportPicks}
        />
        <div style={{ flex: 1, display: "flex", padding: 8, minWidth: 0 }}>
          <SeismicCanvas
            processed={processed}
            original={originalImg}
            grid={original}
            settings={settings}
            picks={picks}
            setPicks={(updater) => setPicks(updater)}
            loading={loading}
            onReadout={setReadout}
            resetViewSignal={resetSignal}
            canvasRef={canvasRef}
          />
        </div>
        <RightPanel grid={original} stats={stats} onRecompute={recompute} snrCanvasRef={snrCanvasRef} />
      </div>

      {/* Status bar */}
      <footer
        style={{
          display: "flex",
          gap: 24,
          padding: "5px 14px",
          background: "var(--sw-panel)",
          borderTop: "1px solid var(--sw-border)",
          fontSize: 11,
          flexShrink: 0,
        }}
        className="sw-mono"
      >
        <span style={{ color: "var(--sw-text-dim)" }}>
          Trace: <span style={{ color: "var(--sw-text)" }}>{readout ? readout.trace : "—"}</span>
        </span>
        <span style={{ color: "var(--sw-text-dim)" }}>
          TWT: <span style={{ color: "var(--sw-text)" }}>{readout ? `${readout.time} ms` : "—"}</span>
        </span>
        <span style={{ color: "var(--sw-text-dim)" }}>
          Amplitude: <span style={{ color: "var(--sw-text)" }}>{readout ? readout.amp.toFixed(3) : "—"}</span>
        </span>
        <div style={{ flex: 1 }} />
        <span style={{ color: "var(--sw-text-dim)" }}>
          {settings.horizonMode ? "● HORIZON MODE" : settings.faultMode ? "● FAULT MODE" : "scroll = zoom · drag = pan"}
        </span>
      </footer>

      {help && <HelpModal onClose={() => setHelp(false)} />}
    </div>
  );
}