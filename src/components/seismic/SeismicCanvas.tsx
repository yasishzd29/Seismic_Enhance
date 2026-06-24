import { useEffect, useRef, useState } from "react";
import type { Grid } from "../../lib/seismic/processing";
import type { Pick, Settings } from "./settings";

interface Viewport {
  originX: number;
  originY: number;
  base: number; // fit-to-panel base scale (1:1)
}

export interface ReadoutHandlers {
  onReadout: (r: { trace: number; time: number; amp: number } | null) => void;
}

export function SeismicCanvas({
  processed,
  original,
  grid,
  settings,
  set,
  msPerSample,
  picks,
  setPicks,
  loading,
  onReadout,
  resetViewSignal,
  canvasRef,
}: {
  processed: ImageData | null;
  original: ImageData | null;
  grid: Grid | null;
  settings: Settings;
  set: <K extends keyof Settings>(k: K, v: Settings[K]) => void;
  msPerSample: number;
  picks: Pick[];
  setPicks: (updater: (p: Pick[]) => Pick[]) => void;
  loading: boolean;
  onReadout: ReadoutHandlers["onReadout"];
  resetViewSignal: number;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [vp, setVp] = useState<Viewport>({ originX: 0, originY: 0, base: 1 });
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const activePick = useRef<Pick | null>(null);
  const [, force] = useState(0);

  const sx = vp.base * settings.horizontalScale;
  const sy = vp.base * settings.verticalScale;

  // fit to panel when a new image loads or reset requested
  useEffect(() => {
    if (!processed || !wrapRef.current) return;
    const w = wrapRef.current.clientWidth;
    const h = wrapRef.current.clientHeight;
    const scale = Math.min(w / processed.width, h / processed.height) * 0.95;
    setVp({
      originX: (w - processed.width * scale) / 2,
      originY: (h - processed.height * scale) / 2,
      base: scale,
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [processed?.width, processed?.height, resetViewSignal]);

  // draw
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const W = wrap.clientWidth;
    const H = wrap.clientHeight;
    canvas.width = W;
    canvas.height = H;
    const ctx = canvas.getContext("2d")!;
    ctx.fillStyle = "#0d1117";
    ctx.fillRect(0, 0, W, H);
    if (!processed) return;

    const off = document.createElement("canvas");
    off.width = processed.width;
    off.height = processed.height;
    off.getContext("2d")!.putImageData(processed, 0, 0);

    const flip = settings.flipHorizontal;
    const imgW = processed.width;
    const drawImageFlipped = (src: CanvasImageSource, w: number, h: number) => {
      if (flip) {
        ctx.save();
        ctx.translate(vp.originX + w, vp.originY);
        ctx.scale(-1, 1);
        ctx.drawImage(src, 0, 0, w, h);
        ctx.restore();
      } else {
        ctx.drawImage(src, vp.originX, vp.originY, w, h);
      }
    };

    ctx.imageSmoothingEnabled = false;
    if (settings.compare && original) {
      const offO = document.createElement("canvas");
      offO.width = original.width;
      offO.height = original.height;
      offO.getContext("2d")!.putImageData(original, 0, 0);
      const midX = W / 2;
      ctx.save();
      ctx.beginPath();
      ctx.rect(0, 0, midX, H);
      ctx.clip();
      ctx.drawImage(offO, vp.originX, vp.originY, original.width * sx, original.height * sy);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(midX, 0, W - midX, H);
      ctx.clip();
      ctx.drawImage(off, vp.originX, vp.originY, processed.width * sx, processed.height * sy);
      ctx.restore();
      ctx.strokeStyle = "#f78166";
      ctx.beginPath();
      ctx.moveTo(midX, 0);
      ctx.lineTo(midX, H);
      ctx.stroke();
      ctx.fillStyle = "#8b949e";
      ctx.font = "11px JetBrains Mono";
      ctx.fillText("RAW", 8, 16);
      ctx.fillText("ENHANCED", midX + 8, 16);
    } else {
      drawImageFlipped(off, imgW * sx, processed.height * sy);
    }

    // draw picks
    const toScreen = (trace: number, time: number) => ({
      x: vp.originX + (flip ? imgW - trace : trace) * sx,
      y: vp.originY + time * sy,
    });
    const allPicks = activePick.current ? [...picks, activePick.current] : picks;
    for (const pick of allPicks) {
      if (pick.points.length === 0) continue;
      ctx.strokeStyle = pick.color;
      ctx.lineWidth = 1.5;
      ctx.setLineDash(pick.type === "fault" ? [6, 4] : []);
      ctx.beginPath();
      pick.points.forEach((p, i) => {
        const sc = toScreen(p.trace, p.time);
        if (i === 0) ctx.moveTo(sc.x, sc.y);
        else ctx.lineTo(sc.x, sc.y);
      });
      ctx.stroke();
      ctx.setLineDash([]);
      // fault throw triangles
      if (pick.type === "fault" && pick.points.length >= 2) {
        for (let i = 0; i < pick.points.length - 1; i += 2) {
          const sc = toScreen(pick.points[i].trace, pick.points[i].time);
          ctx.fillStyle = pick.color;
          ctx.beginPath();
          ctx.moveTo(sc.x, sc.y);
          ctx.lineTo(sc.x - 5, sc.y - 4);
          ctx.lineTo(sc.x - 5, sc.y + 4);
          ctx.fill();
        }
      }
      for (const p of pick.points) {
        const sc = toScreen(p.trace, p.time);
        ctx.fillStyle = pick.color;
        ctx.fillRect(sc.x - 1.5, sc.y - 1.5, 3, 3);
      }
    }

    // ---- Axes (drawn last so they sit on top, re-rendered cleanly each frame) ----
    if (!settings.compare) {
      const imgTop = vp.originY;
      const imgBottom = vp.originY + processed.height * sy;
      const imgLeft = vp.originX;
      const imgRight = vp.originX + imgW * sx;
      ctx.font = "10px JetBrains Mono";
      ctx.lineWidth = 1;

      // TWT axis (horizontal gridlines + ms labels on the left)
      if (settings.showTwtAxis) {
        const nice = [10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000, 5000];
        const msPerPx = msPerSample / sy;
        let stepMs = nice[nice.length - 1];
        for (const n of nice) { if (n / msPerPx >= 48) { stepMs = n; break; } }
        const totalMs = processed.height * msPerSample;
        ctx.strokeStyle = "rgba(139,148,158,0.25)";
        ctx.fillStyle = "#8b949e";
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        for (let t = 0; t <= totalMs + 0.5; t += stepMs) {
          const y = imgTop + (t / msPerSample) * sy;
          if (y < imgTop - 1 || y > imgBottom + 1) continue;
          ctx.beginPath();
          ctx.moveTo(imgLeft, y);
          ctx.lineTo(imgRight, y);
          ctx.stroke();
          ctx.fillStyle = "#0d1117";
          ctx.fillRect(imgLeft + 1, y - 6, 44, 12);
          ctx.fillStyle = "#8b949e";
          const sec = t / 1000;
          const secLabel = stepMs >= 1000 ? `${Math.round(sec)} s` : `${sec.toFixed(stepMs >= 100 ? 1 : 2)} s`;
          ctx.fillText(secLabel, imgLeft + 3, y);
        }
      }

      // Distance / trace axis (vertical gridlines + labels on the TOP)
      const hasDist = settings.showDistanceAxis && settings.traceSpacing > 0;
      if (settings.showDistanceAxis) {
        ctx.strokeStyle = "rgba(139,148,158,0.2)";
        ctx.textBaseline = "bottom";
        ctx.textAlign = "center";
        const niceT = [1, 2, 5, 10, 20, 25, 50, 100, 200, 250, 500, 1000, 2000];
        const tracePerPx = 1 / sx;
        let stepT = niceT[niceT.length - 1];
        for (const n of niceT) { if (n / tracePerPx >= 60) { stepT = n; break; } }
        for (let tr = 0; tr <= imgW; tr += stepT) {
          const x = imgLeft + (flip ? imgW - tr : tr) * sx;
          if (x < imgLeft - 1 || x > imgRight + 1) continue;
          ctx.beginPath();
          ctx.moveTo(x, imgTop);
          ctx.lineTo(x, imgBottom);
          ctx.stroke();
          let label: string;
          if (hasDist) {
            const d = tr * settings.traceSpacing;
            label = settings.distanceUnit === "km" ? `${(d / 1000).toFixed(2)}` : `${Math.round(d)}`;
          } else {
            label = `${tr}`;
          }
          const ly = Math.max(12, imgTop - 4);
          ctx.fillStyle = "#0d1117";
          ctx.fillRect(x - 22, ly - 11, 44, 12);
          ctx.fillStyle = "#8b949e";
          ctx.fillText(label, x, ly);
        }
        ctx.textAlign = "left";
        ctx.fillStyle = "#8b949e";
        const unitLabel = hasDist ? `Distance (${settings.distanceUnit})` : "Trace #";
        ctx.fillText(unitLabel, imgLeft + 3, Math.max(24, imgTop - 18));
      }
    }
  }, [processed, original, vp, sx, sy, settings, picks, canvasRef, msPerSample]);

  const imgCoords = (clientX: number, clientY: number) => {
    const rect = wrapRef.current!.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const rawTrace = Math.round((px - vp.originX) / sx);
    const imgW = processed ? processed.width : 0;
    return {
      trace: settings.flipHorizontal ? imgW - rawTrace : rawTrace,
      time: Math.round((py - vp.originY) / sy),
    };
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = wrapRef.current!.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    if (e.ctrlKey || e.metaKey) {
      // vertical-only zoom, centered on cursor TWT
      const nv = Math.max(0.1, Math.min(20, settings.verticalScale * factor));
      const ratio = nv / settings.verticalScale;
      setVp((v) => ({ ...v, originY: cy - (cy - v.originY) * ratio }));
      set("verticalScale", nv);
    } else if (e.shiftKey) {
      // horizontal-only zoom, centered on cursor trace
      const nh = Math.max(0.1, Math.min(20, settings.horizontalScale * factor));
      const ratio = nh / settings.horizontalScale;
      setVp((v) => ({ ...v, originX: cx - (cx - v.originX) * ratio }));
      set("horizontalScale", nh);
    } else {
      // uniform zoom in/out on both axes, centered on cursor
      const nh = Math.max(0.1, Math.min(20, settings.horizontalScale * factor));
      const nv = Math.max(0.1, Math.min(20, settings.verticalScale * factor));
      const rh = nh / settings.horizontalScale;
      const rv = nv / settings.verticalScale;
      setVp((v) => ({
        ...v,
        originX: cx - (cx - v.originX) * rh,
        originY: cy - (cy - v.originY) * rv,
      }));
      set("horizontalScale", nh);
      set("verticalScale", nv);
    }
  };

  const handleMouseDown = (e: React.MouseEvent) => {
    if ((settings.horizonMode || settings.faultMode) && e.button === 0 && grid) {
      const c = imgCoords(e.clientX, e.clientY);
      if (!activePick.current) {
        activePick.current = {
          type: settings.horizonMode ? "horizon" : "fault",
          color: settings.pickColor,
          points: [],
        };
      }
      activePick.current.points.push(c);
      force((n) => n + 1);
      return;
    }
    dragRef.current = { x: e.clientX, y: e.clientY, ox: vp.originX, oy: vp.originY };
  };

  const handleContextMenu = (e: React.MouseEvent) => {
    if (activePick.current && (settings.horizonMode || settings.faultMode)) {
      e.preventDefault();
      if (activePick.current.points.length > 1) {
        const finished = activePick.current;
        setPicks((p) => [...p, finished]);
      }
      activePick.current = null;
      force((n) => n + 1);
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    if (dragRef.current) {
      const d = dragRef.current;
      setVp((v) => ({ ...v, originX: d.ox + (e.clientX - d.x), originY: d.oy + (e.clientY - d.y) }));
    }
    if (grid) {
      const c = imgCoords(e.clientX, e.clientY);
      if (c.trace >= 0 && c.trace < grid.width && c.time >= 0 && c.time < grid.height) {
        const amp = grid.data[c.time * grid.width + c.trace] * 2 - 1;
        onReadout({ trace: c.trace, time: c.time, amp });
      } else onReadout(null);
    }
  };

  const handleMouseUp = () => {
    dragRef.current = null;
  };

  const crosshair = settings.horizonMode || settings.faultMode ? "crosshair" : dragRef.current ? "grabbing" : "crosshair";

  return (
    <div
      ref={wrapRef}
      style={{ position: "relative", flex: 1, overflow: "hidden", border: "1px solid var(--sw-border-soft)", cursor: crosshair }}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={() => { handleMouseUp(); onReadout(null); }}
      onContextMenu={handleContextMenu}
    >
      <canvas ref={canvasRef} style={{ display: "block" }} />
      {!processed && (
        <div
          style={{
            position: "absolute",
            inset: 0,
            display: "flex",
            alignItems: "center",
            justifyContent: "center",
            flexDirection: "column",
            gap: 8,
            color: "var(--sw-text-dim)",
            fontSize: 13,
            pointerEvents: "none",
          }}
        >
          <div style={{ fontSize: 32 }}>⛰</div>
          <div>Drop a SEG-Y file here, or use the upload button</div>
          <div className="sw-mono" style={{ fontSize: 11 }}>SEGY · SGY · SG8</div>
        </div>
      )}
      {loading && (
        <div
          style={{
            position: "absolute",
            top: 12,
            right: 12,
            display: "flex",
            alignItems: "center",
            gap: 8,
            background: "rgba(13,17,23,0.85)",
            border: "1px solid var(--sw-border)",
            borderRadius: 4,
            padding: "6px 10px",
            fontSize: 11,
          }}
        >
          <span className="sw-spinner" /> Processing…
        </div>
      )}
    </div>
  );
}