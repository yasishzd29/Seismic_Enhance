import { useEffect, useRef, useState } from "react";
import type { Grid } from "../../lib/seismic/processing";
import type { Pick, Settings } from "./settings";

interface Viewport {
  originX: number;
  originY: number;
  scale: number;
}

export interface ReadoutHandlers {
  onReadout: (r: { trace: number; time: number; amp: number } | null) => void;
}

export function SeismicCanvas({
  processed,
  original,
  grid,
  settings,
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
  picks: Pick[];
  setPicks: (updater: (p: Pick[]) => Pick[]) => void;
  loading: boolean;
  onReadout: ReadoutHandlers["onReadout"];
  resetViewSignal: number;
  canvasRef: React.RefObject<HTMLCanvasElement | null>;
}) {
  const wrapRef = useRef<HTMLDivElement>(null);
  const [vp, setVp] = useState<Viewport>({ originX: 0, originY: 0, scale: 1 });
  const dragRef = useRef<{ x: number; y: number; ox: number; oy: number } | null>(null);
  const activePick = useRef<Pick | null>(null);
  const [, force] = useState(0);

  // fit to panel when a new image loads or reset requested
  useEffect(() => {
    if (!processed || !wrapRef.current) return;
    const w = wrapRef.current.clientWidth;
    const h = wrapRef.current.clientHeight;
    const scale = Math.min(w / processed.width, h / processed.height) * 0.95;
    setVp({
      originX: (w - processed.width * scale) / 2,
      originY: (h - processed.height * scale) / 2,
      scale,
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
      ctx.drawImage(offO, vp.originX, vp.originY, original.width * vp.scale, original.height * vp.scale);
      ctx.restore();
      ctx.save();
      ctx.beginPath();
      ctx.rect(midX, 0, W - midX, H);
      ctx.clip();
      ctx.drawImage(off, vp.originX, vp.originY, processed.width * vp.scale, processed.height * vp.scale);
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
      ctx.drawImage(off, vp.originX, vp.originY, processed.width * vp.scale, processed.height * vp.scale);
    }

    // draw picks
    const toScreen = (trace: number, time: number) => ({
      x: vp.originX + trace * vp.scale,
      y: vp.originY + time * vp.scale,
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
  }, [processed, original, vp, settings.compare, picks, canvasRef]);

  const imgCoords = (clientX: number, clientY: number) => {
    const rect = wrapRef.current!.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    return {
      trace: Math.round((px - vp.originX) / vp.scale),
      time: Math.round((py - vp.originY) / vp.scale),
    };
  };

  const handleWheel = (e: React.WheelEvent) => {
    e.preventDefault();
    const rect = wrapRef.current!.getBoundingClientRect();
    const cx = e.clientX - rect.left;
    const cy = e.clientY - rect.top;
    const factor = e.deltaY < 0 ? 1.12 : 1 / 1.12;
    setVp((v) => {
      const ns = Math.max(0.05, Math.min(40, v.scale * factor));
      return {
        scale: ns,
        originX: cx - (cx - v.originX) * (ns / v.scale),
        originY: cy - (cy - v.originY) * (ns / v.scale),
      };
    });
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
          <div>Drop a seismic section image here, or use the upload button</div>
          <div className="sw-mono" style={{ fontSize: 11 }}>PNG · JPEG · TIFF · CSV traces</div>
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