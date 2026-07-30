import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  computeStats,
  gridToImageData,
  imageToGrid,
  type Grid,
  type TraceStats,
} from "../../lib/seismic/processing";
import { createDemoSegyDataset } from "../../lib/seismic/demo";
import { parseSegy, type SegyMetadata } from "../../lib/seismic/segy";
import { HelpModal } from "./HelpModal";
import { LeftPanel } from "./LeftPanel";
import { QuickTourModal } from "./QuickTourModal";
import { RightPanel } from "./RightPanel";
import { SeismicCanvas } from "./SeismicCanvas";
import { ShortcutModal } from "./ShortcutModal";
import {
  DEFAULT_HOTKEYS,
  DEFAULT_SETTINGS,
  FILTER_KEYS,
  type Hotkeys,
  type Marker,
  type Pick,
  type Settings,
} from "./settings";

interface WorkstationSnapshot {
  settings: Settings;
  picks: Pick[];
  markers: Marker[];
  hotkeys: Hotkeys;
}

interface SavedSession {
  settings: Settings;
  picks: Pick[];
  markers: Marker[];
  hotkeys: Hotkeys;
  fileName: string;
  metadata: SegyMetadata | null;
  timestamp: number;
}

const STORAGE_KEY = "seismic-workstation-session-v2";
const TOUR_FLAG_KEY = "seismic-workstation-tour-seen";

function makeId(prefix: string) {
  return `${prefix}-${Math.random().toString(36).slice(2, 10)}`;
}

function normalizePicks(picks: Pick[]): Pick[] {
  return picks.map((pick, index) => ({
    ...pick,
    id: pick.id || makeId("pick"),
    name: pick.name || `${pick.type === "horizon" ? "Horizon" : "Fault"} ${index + 1}`,
    visible: pick.visible ?? true,
  }));
}

function normalizeMarkers(markers: Marker[]): Marker[] {
  return markers.map((marker, index) => ({
    ...marker,
    id: marker.id || makeId("marker"),
    label: marker.label || `M${index + 1}`,
    color: marker.color || "#56d364",
  }));
}

function recipeSummaryFromSettings(s: Settings): string[] {
  const out: string[] = [];
  if (s.agc) out.push(`AGC(${s.agcWindow})`);
  if (s.medianOn) out.push(`Median(${s.medianSize},${s.medianDir})`);
  if (s.dipOn) out.push(`Dip(${s.dipStrength})`);
  if (s.sharpenOn) out.push(`Sharpen(${s.sharpenRadius},${s.sharpenAmount})`);
  if (s.noiseHighlight) out.push(`NoiseHighlight(${s.smoothKernel})`);
  if (s.envelope) out.push("Envelope");
  if (s.incoherent) out.push(`Incoherent(${s.incoherentFactor})`);
  if (s.freqDecomp) out.push(`FreqRGB(${s.bandLowMid}/${s.bandMidHigh})`);
  if (s.attribute !== "none") out.push(`Attribute(${s.attribute})`);
  if (s.clipPct > 0) out.push(`Clip(${s.clipPct}%)`);
  if (s.brightness !== 0 || s.contrast !== 1) out.push(`BC(${s.brightness},${s.contrast})`);
  return out;
}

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

function downloadText(text: string, name: string, mime = "text/plain") {
  const blob = new Blob([text], { type: mime });
  const url = URL.createObjectURL(blob);
  const a = document.createElement("a");
  a.href = url;
  a.download = name;
  a.click();
  URL.revokeObjectURL(url);
}

export function SeismicWorkstation() {
  const [settings, setSettings] = useState<Settings>(DEFAULT_SETTINGS);
  const [hotkeys, setHotkeys] = useState<Hotkeys>(DEFAULT_HOTKEYS);
  const [original, setOriginal] = useState<Grid | null>(null);
  const [originalImg, setOriginalImg] = useState<ImageData | null>(null);
  const [processed, setProcessed] = useState<ImageData | null>(null);
  const [stats, setStats] = useState<TraceStats | null>(null);
  const [processedStats, setProcessedStats] = useState<TraceStats | null>(null);
  const [metadata, setMetadata] = useState<SegyMetadata | null>(null);
  const [picks, setPicks] = useState<Pick[]>([]);
  const [markers, setMarkers] = useState<Marker[]>([]);
  const [loading, setLoading] = useState(false);
  const [progress, setProgress] = useState(0);
  const [loadMsg, setLoadMsg] = useState("");
  const [pipelinePhase, setPipelinePhase] = useState("Idle");
  const [errorMsg, setErrorMsg] = useState<string>("");
  const [readout, setReadout] = useState<{ trace: number; time: number; amp: number } | null>(null);
  const [help, setHelp] = useState(false);
  const [shortcutsOpen, setShortcutsOpen] = useState(false);
  const [quickTourOpen, setQuickTourOpen] = useState(false);
  const [quickTourStep, setQuickTourStep] = useState(0);
  const [recoverySnapshot, setRecoverySnapshot] = useState<SavedSession | null>(null);
  const [fileName, setFileName] = useState<string>("");
  const [resetSignal, setResetSignal] = useState(0);
  const [msPerSample, setMsPerSample] = useState(1);

  const [past, setPast] = useState<WorkstationSnapshot[]>([]);
  const [future, setFuture] = useState<WorkstationSnapshot[]>([]);

  const suppressHistoryRef = useRef(false);
  const cacheRef = useRef(new Map<string, ImageData>());
  const datasetVersionRef = useRef(0);
  const requestRef = useRef(0);
  const workerRef = useRef<Worker | null>(null);

  const canvasRef = useRef<HTMLCanvasElement | null>(null);
  const snrCanvasRef = useRef<HTMLCanvasElement | null>(null);
  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const snapshot = useCallback<() => WorkstationSnapshot>(
    () => ({
      settings: { ...settings },
      picks: picks.map((pick) => ({ ...pick, points: pick.points.map((point) => ({ ...point })) })),
      markers: markers.map((marker) => ({ ...marker })),
      hotkeys: { ...hotkeys },
    }),
    [settings, picks, markers, hotkeys],
  );

  const applySnapshot = useCallback((state: WorkstationSnapshot) => {
    suppressHistoryRef.current = true;
    setSettings(state.settings);
    setPicks(normalizePicks(state.picks));
    setMarkers(normalizeMarkers(state.markers));
    setHotkeys({ ...DEFAULT_HOTKEYS, ...state.hotkeys });
    queueMicrotask(() => {
      suppressHistoryRef.current = false;
    });
  }, []);

  const pushHistory = useCallback(() => {
    if (suppressHistoryRef.current) return;
    const snap = snapshot();
    setPast((prev) => [...prev.slice(-79), snap]);
    setFuture([]);
  }, [snapshot]);

  const undo = useCallback(() => {
    setPast((prev) => {
      if (!prev.length) return prev;
      const previous = prev[prev.length - 1];
      setFuture((f) => [snapshot(), ...f].slice(0, 80));
      applySnapshot(previous);
      return prev.slice(0, -1);
    });
  }, [applySnapshot, snapshot]);

  const redo = useCallback(() => {
    setFuture((prev) => {
      if (!prev.length) return prev;
      const next = prev[0];
      setPast((p) => [...p.slice(-79), snapshot()]);
      applySnapshot(next);
      return prev.slice(1);
    });
  }, [applySnapshot, snapshot]);

  const set = useCallback(
    <K extends keyof Settings>(k: K, v: Settings[K]) => {
      pushHistory();
      setSettings((s) => ({ ...s, [k]: v }));
    },
    [pushHistory],
  );

  const updatePicks = useCallback(
    (updater: (p: Pick[]) => Pick[]) => {
      pushHistory();
      setPicks((prev) => normalizePicks(updater(prev)));
    },
    [pushHistory],
  );

  useEffect(() => {
    if (typeof window === "undefined") return;
    if (!localStorage.getItem(TOUR_FLAG_KEY)) {
      setQuickTourOpen(true);
      localStorage.setItem(TOUR_FLAG_KEY, "true");
    }
    try {
      const raw = localStorage.getItem(STORAGE_KEY);
      if (!raw) return;
      const saved = JSON.parse(raw) as SavedSession;
      if (saved?.settings) setRecoverySnapshot(saved);
    } catch {
      // ignore malformed autosave state
    }
  }, []);

  useEffect(() => {
    const t = setTimeout(() => {
      const payload: SavedSession = {
        settings,
        picks,
        markers,
        hotkeys,
        fileName,
        metadata,
        timestamp: Date.now(),
      };
      localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
    }, 500);
    return () => clearTimeout(t);
  }, [settings, picks, markers, hotkeys, fileName, metadata]);

  useEffect(() => {
    const worker = new Worker(new URL("../../lib/seismic/pipeline.worker.ts", import.meta.url), {
      type: "module",
    });
    workerRef.current = worker;
    return () => {
      worker.terminate();
      workerRef.current = null;
    };
  }, []);

  const MAX_MB = 350;
  const checkSize = useCallback((file: File) => {
    if (file.size > MAX_MB * 1024 * 1024) {
      setErrorMsg(
        `File too large (${(file.size / 1024 / 1024).toFixed(1)} MB). Maximum supported size is ${MAX_MB} MB.`,
      );
      return false;
    }
    return true;
  }, []);

  const loadDataset = useCallback(
    (payload: {
      fileName: string;
      grid: Grid;
      msPerSample: number;
      traces: number;
      samples: number;
      metadata: SegyMetadata;
    }) => {
      suppressHistoryRef.current = true;
      setFileName(payload.fileName);
      setMsPerSample(payload.msPerSample);
      setMetadata(payload.metadata);
      setOriginal(payload.grid);
      setOriginalImg(
        gridToImageData(payload.grid, { mode: "grey", colormap: "Greys", reverse: false }),
      );
      setStats(computeStats(payload.grid));
      setProcessedStats(null);
      setPicks([]);
      setMarkers([]);
      setResetSignal((n) => n + 1);
      cacheRef.current.clear();
      datasetVersionRef.current += 1;
      setPipelinePhase(`Loaded ${payload.traces}×${payload.samples}`);
      queueMicrotask(() => {
        suppressHistoryRef.current = false;
        setPast([]);
        setFuture([]);
      });
    },
    [],
  );

  const loadSegyFile = useCallback(
    (file: File) => {
      if (!checkSize(file)) return;
      setErrorMsg("");
      setLoading(true);
      setProgress(0);
      setPipelinePhase("Parse");
      setLoadMsg("Parsing SEG-Y…");
      const reader = new FileReader();
      reader.onload = () => {
        try {
          const parsed = parseSegy(reader.result as ArrayBuffer, {
            maxDim: 4096,
            onProgress: (pct) => setProgress(Math.min(80, pct)),
          });
          setProgress(82);
          setLoadMsg("Preparing section…");
          loadDataset({
            fileName: file.name,
            grid: parsed.grid,
            msPerSample: parsed.msPerSample,
            traces: parsed.traces,
            samples: parsed.samples,
            metadata: parsed.metadata,
          });
          setLoadMsg("SEG-Y loaded");
        } catch (err) {
          setErrorMsg(`Failed to read SEG-Y file: ${(err as Error).message}`);
        } finally {
          setLoading(false);
          setProgress(0);
          setTimeout(() => setLoadMsg(""), 2500);
        }
      };
      reader.readAsArrayBuffer(file);
    },
    [checkSize, loadDataset],
  );

  const loadDemo = useCallback(() => {
    setLoading(true);
    setPipelinePhase("Parse");
    setProgress(60);
    setLoadMsg("Loading built-in demo SEG-Y…");
    const demo = createDemoSegyDataset();
    loadDataset(demo);
    setLoadMsg("Demo dataset loaded");
    setLoading(false);
    setProgress(0);
    setTimeout(() => setLoadMsg(""), 2000);
  }, [loadDataset]);

  const handleFile = useCallback(
    (file: File) => {
      if (/\.(seg?y|sgy|sg8)$/i.test(file.name)) {
        loadSegyFile(file);
      } else {
        setErrorMsg("Only SEG-Y files (.segy, .sgy, .sg8) are supported.");
      }
    },
    [loadSegyFile],
  );

  const recipeSummary = useMemo(() => recipeSummaryFromSettings(settings), [settings]);

  useEffect(() => {
    if (!original) {
      setProcessed(null);
      setPipelinePhase("Idle");
      return;
    }
    const cacheKey = `${datasetVersionRef.current}:${JSON.stringify(settings)}`;
    const cached = cacheRef.current.get(cacheKey);
    if (cached) {
      setProcessed(cached);
      setPipelinePhase("Render (cache hit)");
      return;
    }

    const worker = workerRef.current;
    if (!worker) return;

    setPipelinePhase("Process");
    setLoadMsg("Applying filters…");
    setProgress(90);
    setLoading(true);

    const requestId = ++requestRef.current;
    const payload = {
      id: requestId,
      grid: {
        data: original.data.slice().buffer,
        width: original.width,
        height: original.height,
      },
      settings,
    };

    const onMessage = (
      event: MessageEvent<{ id: number; width: number; height: number; data: ArrayBuffer }>,
    ) => {
      if (event.data.id !== requestId) return;
      const image = new ImageData(
        new Uint8ClampedArray(event.data.data),
        event.data.width,
        event.data.height,
      );
      cacheRef.current.set(cacheKey, image);
      if (cacheRef.current.size > 18) {
        const oldest = cacheRef.current.keys().next().value;
        if (oldest) cacheRef.current.delete(oldest);
      }
      setPipelinePhase("Render");
      setProgress(100);
      setProcessed(image);
      setLoading(false);
      setTimeout(() => {
        setProgress(0);
        setLoadMsg("");
      }, 300);
      worker.removeEventListener("message", onMessage);
    };

    worker.addEventListener("message", onMessage);
    worker.postMessage(payload, [payload.grid.data]);

    return () => {
      worker.removeEventListener("message", onMessage);
    };
  }, [original, settings]);

  useEffect(() => {
    if (!processed) {
      setProcessedStats(null);
      return;
    }
    try {
      setProcessedStats(computeStats(imageToGrid(processed)));
    } catch {
      setProcessedStats(null);
    }
  }, [processed]);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      const key = e.key.toLowerCase();
      if (key === hotkeys.horizonMode) {
        set("horizonMode", !settings.horizonMode);
        if (!settings.horizonMode) set("faultMode", false);
      } else if (key === hotkeys.faultMode) {
        set("faultMode", !settings.faultMode);
        if (!settings.faultMode) set("horizonMode", false);
      } else if (key === hotkeys.noiseHighlight) {
        set("noiseHighlight", !settings.noiseHighlight);
      } else if (key === hotkeys.envelope) {
        set("envelope", !settings.envelope);
      } else if (key === hotkeys.compare) {
        set("compare", !settings.compare);
      } else if (key === hotkeys.resetView) {
        setResetSignal((n) => n + 1);
      } else if (key === hotkeys.help) {
        setHelp((v) => !v);
      } else if (key === hotkeys.shortcuts) {
        setShortcutsOpen((v) => !v);
      } else if (key === hotkeys.undo) {
        e.preventDefault();
        undo();
      } else if (key === hotkeys.redo) {
        e.preventDefault();
        redo();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [hotkeys, settings, set, undo, redo]);

  const resetFilters = useCallback(() => {
    pushHistory();
    setSettings((s) => ({
      ...DEFAULT_SETTINGS,
      mode: s.mode,
      colormap: s.colormap,
      reverse: s.reverse,
      horizonMode: s.horizonMode,
      faultMode: s.faultMode,
      pickColor: s.pickColor,
      compare: s.compare,
      showDepthAxis: s.showDepthAxis,
      velocityMps: s.velocityMps,
    }));
  }, [pushHistory]);

  const exportPicks = useCallback(() => {
    const lines = ["pick_id,pick_name,trace_index,time_ms,pick_type,color,visible"];
    for (const pick of picks) {
      for (const point of pick.points) {
        lines.push(
          `${pick.id},${pick.name},${point.trace},${point.time * msPerSample},${pick.type},${pick.color},${pick.visible}`,
        );
      }
    }
    downloadText(lines.join("\n"), "seismic_picks.csv", "text/csv");
  }, [picks, msPerSample]);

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

  const exportEnhancedGrid = useCallback(() => {
    if (!processed) return;
    const rows: string[] = [];
    for (let y = 0; y < processed.height; y++) {
      const row: string[] = [];
      for (let x = 0; x < processed.width; x++) {
        const i = (y * processed.width + x) * 4;
        const value =
          (processed.data[i] + processed.data[i + 1] + processed.data[i + 2]) / (255 * 3);
        row.push(value.toFixed(4));
      }
      rows.push(row.join(","));
    }
    downloadText(rows.join("\n"), "seismic_enhanced_grid.csv", "text/csv");
  }, [processed]);

  const exportNoiseMap = useCallback(() => {
    if (snrCanvasRef.current) downloadCanvas(snrCanvasRef.current, "seismic_snr_map.png");
  }, []);

  const exportRecipe = useCallback(() => {
    const payload = {
      version: 1,
      recipeSummary,
      settings,
      exportedAt: new Date().toISOString(),
    };
    downloadText(JSON.stringify(payload, null, 2), "processing_recipe.json", "application/json");
  }, [recipeSummary, settings]);

  const importRecipe = useCallback(
    (text: string) => {
      try {
        const parsed = JSON.parse(text) as { settings?: Partial<Settings> };
        if (!parsed.settings) {
          setErrorMsg("Recipe file does not contain settings.");
          return;
        }
        pushHistory();
        setSettings((prev) => ({ ...prev, ...parsed.settings }));
        setErrorMsg("");
      } catch {
        setErrorMsg("Could not import recipe. Please provide valid JSON.");
      }
    },
    [pushHistory],
  );

  const exportPackage = useCallback(() => {
    const payload = {
      fileName,
      recipeSummary,
      settings,
      picks,
      markers,
      metadata,
      qa: {
        raw: stats,
        processed: processedStats,
        snrDelta: stats && processedStats ? processedStats.snrDb - stats.snrDb : null,
        lowSnrDelta: stats && processedStats ? processedStats.pctLowSnr - stats.pctLowSnr : null,
      },
      exportedAt: new Date().toISOString(),
    };
    downloadText(
      JSON.stringify(payload, null, 2),
      "seismic_interpretation_package.json",
      "application/json",
    );
  }, [fileName, recipeSummary, settings, picks, markers, metadata, stats, processedStats]);

  const recompute = useCallback(() => {
    if (original) setStats(computeStats(original));
    if (processed) setProcessedStats(computeStats(imageToGrid(processed)));
  }, [original, processed]);

  const lineLength = useMemo(() => {
    if (!original || !settings.showDistanceAxis || settings.traceSpacing <= 0) return null;
    const meters = original.width * settings.traceSpacing;
    return settings.distanceUnit === "km"
      ? `${(meters / 1000).toFixed(2)} km`
      : `${Math.round(meters)} m`;
  }, [original, settings.showDistanceAxis, settings.traceSpacing, settings.distanceUnit]);

  const addMarkerFromReadout = useCallback(() => {
    if (!readout) {
      setErrorMsg("Move the cursor over seismic data before adding a marker.");
      return;
    }
    pushHistory();
    setMarkers((prev) => [
      ...prev,
      {
        id: makeId("marker"),
        label: `M${prev.length + 1}`,
        color: settings.pickColor,
        trace: readout.trace,
        time: readout.time,
      },
    ]);
  }, [readout, pushHistory, settings.pickColor]);

  const depthMeters = useMemo(() => {
    if (!readout || !settings.showDepthAxis || settings.velocityMps <= 0) return null;
    const twtSec = (readout.time * msPerSample) / 1000;
    return (settings.velocityMps * twtSec) / 2;
  }, [readout, settings.showDepthAxis, settings.velocityMps, msPerSample]);

  const recoverAutosave = useCallback(() => {
    if (!recoverySnapshot) return;
    applySnapshot({
      settings: recoverySnapshot.settings,
      picks: recoverySnapshot.picks,
      markers: recoverySnapshot.markers,
      hotkeys: recoverySnapshot.hotkeys,
    });
    setFileName(recoverySnapshot.fileName || fileName);
    setMetadata(recoverySnapshot.metadata ?? null);
    setRecoverySnapshot(null);
  }, [applySnapshot, fileName, recoverySnapshot]);

  const dismissRecovery = useCallback(() => {
    setRecoverySnapshot(null);
    localStorage.removeItem(STORAGE_KEY);
  }, []);

  const onDrop = (e: React.DragEvent) => {
    e.preventDefault();
    const file = e.dataTransfer.files[0];
    if (file) handleFile(file);
  };

  return (
    <div className="sw-root" onDragOver={(e) => e.preventDefault()} onDrop={onDrop}>
      <header
        style={{
          display: "flex",
          alignItems: "center",
          gap: 10,
          padding: "8px 14px",
          background: "var(--sw-panel)",
          borderBottom: "1px solid var(--sw-border)",
          flexShrink: 0,
          flexWrap: "wrap",
        }}
      >
        <h1 style={{ fontWeight: 600, fontSize: 14, letterSpacing: "0.02em", margin: 0 }}>
          <span style={{ color: "var(--sw-accent)" }}>◢</span> SeismicEnhance
          <span className="sw-sr-only"> — Seismic profile enhancement &amp; interpretation</span>
        </h1>
        <span style={{ color: "var(--sw-text-dim)", fontWeight: 400, fontSize: 11 }}>
          Parse · Process · Interpret · Reproduce
        </span>
        {fileName && (
          <span className="sw-mono" style={{ fontSize: 11, color: "var(--sw-text-dim)" }}>
            {fileName}
          </span>
        )}
        {loadMsg && (
          <span className="sw-mono" style={{ fontSize: 11, color: "var(--sw-accent)" }}>
            {loadMsg}
          </span>
        )}
        <div style={{ flex: 1 }} />
        <input
          ref={fileInputRef}
          type="file"
          accept=".segy,.sgy,.sg8"
          style={{ display: "none" }}
          onChange={(e) => e.target.files?.[0] && handleFile(e.target.files[0])}
        />
        <button className="sw-btn sw-btn-accent" onClick={() => fileInputRef.current?.click()}>
          Upload SEG-Y
        </button>
        <button className="sw-btn" onClick={loadDemo}>
          Load demo
        </button>
        <button className="sw-btn" onClick={() => setQuickTourOpen(true)}>
          Quick tour
        </button>
        <button className="sw-btn" onClick={exportView} disabled={!processed}>
          Export View
        </button>
        <button className="sw-btn" onClick={exportEnhanced} disabled={!processed}>
          Export Enhanced
        </button>
        <button className="sw-btn" onClick={exportEnhancedGrid} disabled={!processed}>
          Export Grid CSV
        </button>
        <button className="sw-btn" onClick={exportNoiseMap} disabled={!original}>
          Export Noise Map
        </button>
        <button
          className={`sw-btn sw-btn-accent${settings.compare ? " active" : ""}`}
          onClick={() => set("compare", !settings.compare)}
        >
          Compare
        </button>
        <button className="sw-btn" onClick={() => setShortcutsOpen(true)}>
          Shortcuts
        </button>
        <button
          className="sw-btn"
          onClick={() => window.open("/documentation.html", "_blank", "noopener")}
        >
          Docs
        </button>
        <a className="sw-btn" href="/blog/how-to-interpret-seismic-data" style={{ textDecoration: "none" }}>
          Guide
        </a>
        <button className="sw-btn" aria-label="Open help" title="Help" onClick={() => setHelp(true)}>
          ?
        </button>
      </header>

      {recoverySnapshot && !original && (
        <div
          style={{
            display: "flex",
            gap: 8,
            alignItems: "center",
            background: "rgba(247,129,102,0.1)",
            borderBottom: "1px solid var(--sw-border)",
            padding: "6px 12px",
            fontSize: 11,
          }}
        >
          <span style={{ color: "var(--sw-text-dim)" }}>
            Recover autosaved settings/picks from{" "}
            {new Date(recoverySnapshot.timestamp).toLocaleString()}?
          </span>
          <button className="sw-btn sw-btn-accent" onClick={recoverAutosave}>
            Restore
          </button>
          <button className="sw-btn" onClick={dismissRecovery}>
            Discard
          </button>
        </div>
      )}

      {errorMsg && (
        <div
          style={{
            background: "rgba(247,84,79,0.15)",
            borderBottom: "1px solid var(--sw-red)",
            color: "#ffb4b0",
            padding: "6px 12px",
            fontSize: 11,
          }}
        >
          {errorMsg} Tip: verify file format, try Load demo, or reduce oversized files.
        </div>
      )}

      {loading && (
        <div
          style={{
            position: "fixed",
            top: 0,
            left: 0,
            right: 0,
            bottom: 0,
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            background: "rgba(0,0,0,0.6)",
            zIndex: 100,
            gap: 12,
          }}
        >
          <div className="sw-mono" style={{ color: "var(--sw-text)" }}>
            {loadMsg || "Processing…"}
          </div>
          <div
            style={{
              width: 260,
              height: 4,
              background: "var(--sw-border)",
              borderRadius: 2,
              overflow: "hidden",
            }}
          >
            <div
              style={{
                width: `${progress}%`,
                height: "100%",
                background: "var(--sw-accent)",
                transition: "width 0.2s ease",
              }}
            />
          </div>
          <div className="sw-mono" style={{ fontSize: 11, color: "var(--sw-text-dim)" }}>
            {pipelinePhase} · {progress}%
          </div>
        </div>
      )}

      <div style={{ display: "flex", flex: 1, minHeight: 0, gap: 0 }}>
        <LeftPanel
          s={settings}
          set={set}
          hasData={!!original}
          picks={picks}
          markers={markers}
          onResetFilters={resetFilters}
          onClearPicks={() => updatePicks(() => [])}
          onExportPicks={exportPicks}
          onResetVertical={() => set("verticalScale", 1)}
          onResetHorizontal={() => set("horizontalScale", 1)}
          onFitBoth={() => {
            set("verticalScale", 1);
            set("horizontalScale", 1);
            setResetSignal((n) => n + 1);
          }}
          onUndo={undo}
          onRedo={redo}
          canUndo={past.length > 0}
          canRedo={future.length > 0}
          onRenamePick={(id, name) =>
            updatePicks((prev) => prev.map((pick) => (pick.id === id ? { ...pick, name } : pick)))
          }
          onTogglePick={(id, visible) =>
            updatePicks((prev) =>
              prev.map((pick) => (pick.id === id ? { ...pick, visible } : pick)),
            )
          }
          onDeletePick={(id) => updatePicks((prev) => prev.filter((pick) => pick.id !== id))}
          onRenameMarker={(id, label) => {
            pushHistory();
            setMarkers((prev) =>
              prev.map((marker) => (marker.id === id ? { ...marker, label } : marker)),
            );
          }}
          onDeleteMarker={(id) => {
            pushHistory();
            setMarkers((prev) => prev.filter((marker) => marker.id !== id));
          }}
          onAddMarker={addMarkerFromReadout}
          onExportRecipe={exportRecipe}
          onImportRecipe={importRecipe}
          onExportPackage={exportPackage}
          lineLength={lineLength}
          recipeSummary={recipeSummary}
        />
        <main style={{ flex: 1, display: "flex", padding: 8, minWidth: 0 }}>
          <SeismicCanvas
            processed={processed}
            original={originalImg}
            grid={original}
            settings={settings}
            set={set}
            msPerSample={msPerSample}
            picks={picks}
            markers={markers}
            setPicks={updatePicks}
            loading={loading}
            onReadout={setReadout}
            resetViewSignal={resetSignal}
            canvasRef={canvasRef}
          />
        </main>
        <RightPanel
          grid={original}
          stats={stats}
          processedStats={processedStats}
          metadata={metadata}
          pipelinePhase={pipelinePhase}
          onRecompute={recompute}
          snrCanvasRef={snrCanvasRef}
        />
      </div>

      <footer
        style={{
          display: "flex",
          gap: 24,
          padding: "5px 14px",
          background: "var(--sw-panel)",
          borderTop: "1px solid var(--sw-border)",
          fontSize: 11,
          flexShrink: 0,
          flexWrap: "wrap",
        }}
        className="sw-mono"
      >
        <span style={{ color: "var(--sw-text-dim)" }}>
          Trace: <span style={{ color: "var(--sw-text)" }}>{readout ? readout.trace : "—"}</span>
        </span>
        <span style={{ color: "var(--sw-text-dim)" }}>
          TWT:{" "}
          <span style={{ color: "var(--sw-text)" }}>
            {readout ? `${Math.round(readout.time * msPerSample)} ms` : "—"}
          </span>
        </span>
        {settings.showDepthAxis && (
          <span style={{ color: "var(--sw-text-dim)" }}>
            Depth:{" "}
            <span style={{ color: "var(--sw-text)" }}>
              {depthMeters !== null ? `${depthMeters.toFixed(1)} m` : "—"}
            </span>
          </span>
        )}
        <span style={{ color: "var(--sw-text-dim)" }}>
          Amplitude:{" "}
          <span style={{ color: "var(--sw-text)" }}>{readout ? readout.amp.toFixed(3) : "—"}</span>
        </span>
        <div style={{ flex: 1 }} />
        {lineLength && (
          <span style={{ color: "var(--sw-text-dim)" }}>
            Line length: <span style={{ color: "var(--sw-text)" }}>{lineLength}</span>
          </span>
        )}
        <span style={{ color: "var(--sw-text-dim)" }}>
          {settings.horizonMode
            ? "● HORIZON MODE"
            : settings.faultMode
              ? "● FAULT MODE"
              : "zoom: scroll · Shift/Ctrl modifiers"}
        </span>
      </footer>

      {help && <HelpModal onClose={() => setHelp(false)} />}
      {shortcutsOpen && (
        <ShortcutModal
          hotkeys={hotkeys}
          onChange={(key, value) => {
            pushHistory();
            setHotkeys((prev) => ({ ...prev, [key]: value }));
          }}
          onReset={() => {
            pushHistory();
            setHotkeys(DEFAULT_HOTKEYS);
          }}
          onClose={() => setShortcutsOpen(false)}
        />
      )}
      {quickTourOpen && (
        <QuickTourModal
          step={quickTourStep}
          onStep={setQuickTourStep}
          onClose={() => setQuickTourOpen(false)}
        />
      )}
    </div>
  );
}
