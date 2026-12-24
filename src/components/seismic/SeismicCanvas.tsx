import { useEffect, useMemo, useRef, useState } from "react";
import type { Grid } from "../../lib/seismic/processing";
import type { Marker, Pick, Settings } from "./settings";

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
  markers,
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
  markers: Marker[];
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
  const hoverImg = useRef<{ trace: number; time: number } | null>(null);
  const editRef = useRef<{ pickIdx: number; vertexIdx: number } | null>(null);
  const hoverVertex = useRef<{ pickIdx: number; vertexIdx: number } | null>(null);
  const eraseRef = useRef<{ active: boolean; lastX: number; lastY: number } | null>(null);
  const [, force] = useState(0);

  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (!wrapRef.current) return;
    const obs = new ResizeObserver(([entry]) =>
      setSize({ width: entry.contentRect.width, height: entry.contentRect.height }),
    );
    obs.observe(wrapRef.current);
    return () => obs.disconnect();
  }, []);
  const makeBitmap = (image: ImageData | null) => {
    if (!image) return null;
    const canvas = document.createElement("canvas");
    canvas.width = image.width;
    canvas.height = image.height;
    canvas.getContext("2d")!.putImageData(image, 0, 0);
    return canvas;
  };
  const renderedBitmap = useMemo(() => makeBitmap(processed), [processed]);
  const rawBitmap = useMemo(() => makeBitmap(original), [original]);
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
  }, [processed?.width, processed?.height, resetViewSignal, size.width, size.height]);

  // draw
  useEffect(() => {
    const canvas = canvasRef.current;
    const wrap = wrapRef.current;
    if (!canvas || !wrap) return;
    const W = wrap.clientWidth;
    const H = wrap.clientHeight;
    const dpr = Math.max(1, Math.min(window.devicePixelRatio || 1, 3));
    canvas.width = Math.round(W * dpr);
    canvas.height = Math.round(H * dpr);
    canvas.style.width = W + "px";
    canvas.style.height = H + "px";
    const ctx = canvas.getContext("2d")!;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.fillStyle = "#0d1117";
    ctx.fillRect(0, 0, W, H);
    if (!processed || !renderedBitmap) return;
    const off = renderedBitmap;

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
    if (settings.compare && original && rawBitmap) {
      const offO = rawBitmap;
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
    const drawSmooth = (pts: { x: number; y: number }[]) => {
      if (pts.length < 2) return;
      ctx.beginPath();
      ctx.moveTo(pts[0].x, pts[0].y);
      if (pts.length === 2) {
        ctx.lineTo(pts[1].x, pts[1].y);
        ctx.stroke();
        return;
      }
      for (let i = 0; i < pts.length - 1; i++) {
        const p0 = pts[i - 1] || pts[i];
        const p1 = pts[i];
        const p2 = pts[i + 1];
        const p3 = pts[i + 2] || p2;
        const t = 0.5; // tension
        const cp1x = p1.x + ((p2.x - p0.x) / 6) * t * 2;
        const cp1y = p1.y + ((p2.y - p0.y) / 6) * t * 2;
        const cp2x = p2.x - ((p3.x - p1.x) / 6) * t * 2;
        const cp2y = p2.y - ((p3.y - p1.y) / 6) * t * 2;
        ctx.bezierCurveTo(cp1x, cp1y, cp2x, cp2y, p2.x, p2.y);
      }
      ctx.stroke();
    };

    const drawPick = (pick: Pick, index: number | null, isActive: boolean) => {
      if (pick.points.length === 0) return;
      const sPts = pick.points.map((p) => toScreen(p.trace, p.time));
      // Rubber-band preview point for active pick
      let previewPts = sPts;
      if (isActive && hoverImg.current) {
        const hv = toScreen(hoverImg.current.trace, hoverImg.current.time);
        previewPts = [...sPts, hv];
      }

      // Soft shadow/halo underneath for readability
      ctx.save();
      ctx.strokeStyle = "rgba(0,0,0,0.55)";
      ctx.lineWidth = 4;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      ctx.setLineDash([]);
      if (pick.type === "horizon") drawSmooth(previewPts);
      else {
        ctx.beginPath();
        previewPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
        ctx.stroke();
      }
      ctx.restore();

      // Main stroke
      ctx.save();
      ctx.strokeStyle = pick.color;
      ctx.lineWidth = 2;
      ctx.lineCap = "round";
      ctx.lineJoin = "round";
      // Solid committed segments, dashed for the rubber-band segment
      if (isActive && previewPts.length > sPts.length && sPts.length >= 1) {
        // Draw committed portion
        if (pick.type === "horizon" && sPts.length >= 2) drawSmooth(sPts);
        else if (sPts.length >= 2) {
          ctx.beginPath();
          sPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.stroke();
        }
        // Dashed rubber band from last committed to hover
        const last = sPts[sPts.length - 1];
        const hv = previewPts[previewPts.length - 1];
        ctx.setLineDash([5, 4]);
        ctx.globalAlpha = 0.75;
        ctx.beginPath();
        ctx.moveTo(last.x, last.y);
        ctx.lineTo(hv.x, hv.y);
        ctx.stroke();
        ctx.setLineDash([]);
        ctx.globalAlpha = 1;
      } else {
        if (pick.type === "fault") ctx.setLineDash([7, 4]);
        if (pick.type === "horizon") drawSmooth(sPts);
        else {
          ctx.beginPath();
          sPts.forEach((p, i) => (i === 0 ? ctx.moveTo(p.x, p.y) : ctx.lineTo(p.x, p.y)));
          ctx.stroke();
        }
        ctx.setLineDash([]);
      }
      ctx.restore();

      // Fault throw ticks: perpendicular ticks on hanging-wall side, evenly spaced
      if (pick.type === "fault" && sPts.length >= 2) {
        ctx.save();
        ctx.strokeStyle = pick.color;
        ctx.lineWidth = 2;
        for (let i = 0; i < sPts.length - 1; i++) {
          const a = sPts[i];
          const b = sPts[i + 1];
          const dx = b.x - a.x;
          const dy = b.y - a.y;
          const len = Math.hypot(dx, dy) || 1;
          // perpendicular (right side)
          const px = -dy / len;
          const py = dx / len;
          const mx = (a.x + b.x) / 2;
          const my = (a.y + b.y) / 2;
          ctx.beginPath();
          ctx.moveTo(mx, my);
          ctx.lineTo(mx + px * 8, my + py * 8);
          ctx.stroke();
        }
        ctx.restore();
      }

      // Vertex markers (larger, with white halo). Highlight last vertex while active.
      for (let i = 0; i < sPts.length; i++) {
        const p = sPts[i];
        const isLast = isActive && i === sPts.length - 1;
        const isHover =
          !isActive &&
          index !== null &&
          hoverVertex.current &&
          hoverVertex.current.pickIdx === index &&
          hoverVertex.current.vertexIdx === i;
        const isEditing =
          !isActive &&
          index !== null &&
          editRef.current &&
          editRef.current.pickIdx === index &&
          editRef.current.vertexIdx === i;
        const r = isLast || isEditing ? 5.5 : isHover ? 5 : 3.5;
        ctx.beginPath();
        ctx.fillStyle = "#0d1117";
        ctx.arc(p.x, p.y, r + 1.5, 0, Math.PI * 2);
        ctx.fill();
        ctx.beginPath();
        ctx.fillStyle = isLast || isEditing || isHover ? "#ffffff" : pick.color;
        ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
        ctx.fill();
        if (isLast || isEditing || isHover) {
          ctx.beginPath();
          ctx.strokeStyle = pick.color;
          ctx.lineWidth = 2;
          ctx.arc(p.x, p.y, r + 2, 0, Math.PI * 2);
          ctx.stroke();
        }
      }

      // Label near first vertex
      if (index !== null && sPts.length > 0) {
        const first = sPts[0];
        const label = `${pick.type === "horizon" ? "H" : "F"}${index + 1}`;
        ctx.font = "bold 10px JetBrains Mono";
        ctx.textBaseline = "middle";
        ctx.textAlign = "left";
        const tw = ctx.measureText(label).width;
        const lx = first.x + 8;
        const ly = first.y - 10;
        ctx.fillStyle = "rgba(13,17,23,0.85)";
        ctx.fillRect(lx - 3, ly - 7, tw + 6, 14);
        ctx.strokeStyle = pick.color;
        ctx.lineWidth = 1;
        ctx.strokeRect(lx - 3, ly - 7, tw + 6, 14);
        ctx.fillStyle = pick.color;
        ctx.fillText(label, lx, ly);
      }
    };

    picks.filter((pick) => pick.visible).forEach((p, i) => drawPick(p, i, false));
    if (activePick.current) drawPick(activePick.current, picks.length, true);

    for (const marker of markers) {
      const p = toScreen(marker.trace, marker.time);
      if (p.x < 0 || p.y < 0 || p.x > W || p.y > H) continue;
      ctx.beginPath();
      ctx.arc(p.x, p.y, 5, 0, Math.PI * 2);
      ctx.fillStyle = marker.color;
      ctx.fill();
      ctx.strokeStyle = "#0d1117";
      ctx.lineWidth = 2;
      ctx.stroke();

      ctx.font = "10px JetBrains Mono";
      ctx.textBaseline = "middle";
      ctx.textAlign = "left";
      const text = marker.label;
      const tw = ctx.measureText(text).width;
      ctx.fillStyle = "rgba(13,17,23,0.85)";
      ctx.fillRect(p.x + 7, p.y - 8, tw + 8, 15);
      ctx.fillStyle = marker.color;
      ctx.fillText(text, p.x + 11, p.y);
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
        for (const n of nice) {
          if (n / msPerPx >= 48) {
            stepMs = n;
            break;
          }
        }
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
          const secLabel =
            stepMs >= 1000 ? `${Math.round(sec)} s` : `${sec.toFixed(stepMs >= 100 ? 1 : 2)} s`;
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
        for (const n of niceT) {
          if (n / tracePerPx >= 60) {
            stepT = n;
            break;
          }
        }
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
            label =
              settings.distanceUnit === "km" ? `${(d / 1000).toFixed(2)}` : `${Math.round(d)}`;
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
  }, [
    processed,
    original,
    vp,
    sx,
    sy,
    settings,
    picks,
    markers,
    canvasRef,
    msPerSample,
    renderedBitmap,
    rawBitmap,
    size.width,
    size.height,
  ]);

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

  // Convert an image (trace,time) point to screen pixels within the wrapper.
  const toScreenPx = (trace: number, time: number) => {
    const imgW = processed ? processed.width : 0;
    return {
      x: vp.originX + (settings.flipHorizontal ? imgW - trace : trace) * sx,
      y: vp.originY + time * sy,
    };
  };

  // Hit-test committed picks. Returns nearest vertex within threshold,
  // else nearest segment (for insertion), else null.
  const hitTestPicks = (clientX: number, clientY: number) => {
    if (!wrapRef.current) return null;
    const rect = wrapRef.current.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const VERT_R = 10; // px
    const SEG_R = 6; // px
    let bestV: { pickIdx: number; vertexIdx: number; d: number } | null = null;
    for (let pi = 0; pi < picks.length; pi++) {
      const pk = picks[pi];
      if (!pk.visible) continue;
      for (let vi = 0; vi < pk.points.length; vi++) {
        const s = toScreenPx(pk.points[vi].trace, pk.points[vi].time);
        const d = Math.hypot(s.x - px, s.y - py);
        if (d <= VERT_R && (!bestV || d < bestV.d)) bestV = { pickIdx: pi, vertexIdx: vi, d };
      }
    }
    if (bestV)
      return { kind: "vertex" as const, pickIdx: bestV.pickIdx, vertexIdx: bestV.vertexIdx };
    // Segment hit
    let bestS: { pickIdx: number; insertAt: number; d: number } | null = null;
    for (let pi = 0; pi < picks.length; pi++) {
      const pk = picks[pi];
      if (!pk.visible) continue;
      for (let i = 0; i < pk.points.length - 1; i++) {
        const a = toScreenPx(pk.points[i].trace, pk.points[i].time);
        const b = toScreenPx(pk.points[i + 1].trace, pk.points[i + 1].time);
        const dx = b.x - a.x;
        const dy = b.y - a.y;
        const len2 = dx * dx + dy * dy || 1;
        let t = ((px - a.x) * dx + (py - a.y) * dy) / len2;
        t = Math.max(0, Math.min(1, t));
        const cx = a.x + t * dx;
        const cy = a.y + t * dy;
        const d = Math.hypot(cx - px, cy - py);
        if (d <= SEG_R && (!bestS || d < bestS.d)) bestS = { pickIdx: pi, insertAt: i + 1, d };
      }
    }
    if (bestS)
      return { kind: "segment" as const, pickIdx: bestS.pickIdx, insertAt: bestS.insertAt };
    return null;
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
    if (e.button !== 0) {
      dragRef.current = { x: e.clientX, y: e.clientY, ox: vp.originX, oy: vp.originY };
      return;
    }
    // Shift+drag anywhere = eraser: removes vertices touched by the cursor path.
    // Takes priority when NOT starting a shift-click directly on a single vertex
    // (that stays as "delete this vertex").
    const preHit = hitTestPicks(e.clientX, e.clientY);
    if (e.shiftKey && !(preHit && preHit.kind === "vertex")) {
      eraseRef.current = { active: true, lastX: e.clientX, lastY: e.clientY };
      eraseAt(e.clientX, e.clientY);
      return;
    }
    // Hit-test committed picks first — allow editing without any mode toggle.
    const hit = preHit;
    if (hit && hit.kind === "vertex") {
      // Shift+click to delete this vertex; plain click to drag it.
      if (e.shiftKey) {
        setPicks((prev) => {
          const next = prev.slice();
          const pk = { ...next[hit.pickIdx], points: next[hit.pickIdx].points.slice() };
          pk.points.splice(hit.vertexIdx, 1);
          if (pk.points.length < 2) next.splice(hit.pickIdx, 1);
          else next[hit.pickIdx] = pk;
          return next;
        });
        return;
      }
      // If we are in pick mode and clicked the FIRST or LAST vertex of a
      // committed pick of the same type, resume that pick so more points
      // can be appended (or prepended, by reversing).
      const targetType: "horizon" | "fault" | null = settings.horizonMode
        ? "horizon"
        : settings.faultMode
          ? "fault"
          : null;
      if (targetType && !activePick.current) {
        const pk = picks[hit.pickIdx];
        if (pk && pk.type === targetType) {
          const isFirst = hit.vertexIdx === 0;
          const isLast = hit.vertexIdx === pk.points.length - 1;
          if (isFirst || isLast) {
            const pts = isLast ? pk.points.slice() : pk.points.slice().reverse();
            activePick.current = {
              id: pk.id,
              name: pk.name,
              visible: pk.visible,
              type: pk.type,
              color: pk.color,
              points: pts,
            };
            setPicks((prev) => prev.filter((_, i) => i !== hit.pickIdx));
            return;
          }
        }
      }
      editRef.current = { pickIdx: hit.pickIdx, vertexIdx: hit.vertexIdx };
      force((n) => n + 1);
      return;
    }
    if (hit && hit.kind === "segment" && (e.altKey || e.metaKey)) {
      // Alt/⌘+click on a segment inserts a new vertex there and immediately drags it.
      const c = imgCoords(e.clientX, e.clientY);
      const insertAt = hit.insertAt;
      setPicks((prev) => {
        const next = prev.slice();
        const pk = { ...next[hit.pickIdx], points: next[hit.pickIdx].points.slice() };
        pk.points.splice(insertAt, 0, c);
        next[hit.pickIdx] = pk;
        return next;
      });
      editRef.current = { pickIdx: hit.pickIdx, vertexIdx: insertAt };
      force((n) => n + 1);
      return;
    }
    if ((settings.horizonMode || settings.faultMode) && grid) {
      const c = imgCoords(e.clientX, e.clientY);
      if (!activePick.current) {
        activePick.current = {
          id: crypto.randomUUID(),
          name: `${settings.horizonMode ? "Horizon" : "Fault"} ${picks.length + 1}`,
          type: settings.horizonMode ? "horizon" : "fault",
          color: settings.pickColor,
          visible: true,
          points: [],
        };
      }
      activePick.current.points.push(c);
      force((n) => n + 1);
      return;
    }
    dragRef.current = { x: e.clientX, y: e.clientY, ox: vp.originX, oy: vp.originY };
  };

  // Erase any vertex (in ANY committed pick) whose screen distance from
  // (clientX, clientY) is within ERASE_R. Prunes empty picks.
  const eraseAt = (clientX: number, clientY: number) => {
    if (!wrapRef.current) return;
    const rect = wrapRef.current.getBoundingClientRect();
    const px = clientX - rect.left;
    const py = clientY - rect.top;
    const ERASE_R = 14;
    setPicks((prev) => {
      let changed = false;
      const next: Pick[] = [];
      for (const pk of prev) {
        const kept = pk.points.filter((pt) => {
          const s = toScreenPx(pt.trace, pt.time);
          const hit = Math.hypot(s.x - px, s.y - py) <= ERASE_R;
          if (hit) changed = true;
          return !hit;
        });
        if (kept.length >= 2) next.push({ ...pk, points: kept });
        else if (kept.length !== pk.points.length) changed = true;
        else next.push(pk);
      }
      return changed ? next : prev;
    });
  };

  const finishActive = () => {
    if (activePick.current && activePick.current.points.length > 1) {
      const finished = activePick.current;
      setPicks((p) => [...p, finished]);
    }
    activePick.current = null;
    force((n) => n + 1);
  };

  const cancelActive = () => {
    activePick.current = null;
    force((n) => n + 1);
  };

  const undoLastPoint = () => {
    if (activePick.current && activePick.current.points.length > 0) {
      activePick.current.points.pop();
      if (activePick.current.points.length === 0) activePick.current = null;
      force((n) => n + 1);
    }
  };

  const handleDoubleClick = (e: React.MouseEvent) => {
    if (activePick.current && (settings.horizonMode || settings.faultMode)) {
      e.preventDefault();
      finishActive();
    }
  };

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      const tag = (e.target as HTMLElement)?.tagName;
      if (tag === "INPUT" || tag === "SELECT" || tag === "TEXTAREA") return;
      if (!activePick.current) return;
      if (e.key === "Enter") {
        e.preventDefault();
        finishActive();
      } else if (e.key === "Escape") {
        e.preventDefault();
        cancelActive();
      } else if (e.key === "Backspace") {
        e.preventDefault();
        undoLastPoint();
      }
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [setPicks]);

  const handleContextMenu = (e: React.MouseEvent) => {
    // Right-click on a committed vertex deletes just that vertex.
    const hit = hitTestPicks(e.clientX, e.clientY);
    if (hit && hit.kind === "vertex" && !activePick.current) {
      e.preventDefault();
      setPicks((prev) => {
        const next = prev.slice();
        const pk = { ...next[hit.pickIdx], points: next[hit.pickIdx].points.slice() };
        pk.points.splice(hit.vertexIdx, 1);
        if (pk.points.length < 2) next.splice(hit.pickIdx, 1);
        else next[hit.pickIdx] = pk;
        return next;
      });
      return;
    }
    if (activePick.current && (settings.horizonMode || settings.faultMode)) {
      e.preventDefault();
      finishActive();
    }
  };

  const handleMouseMove = (e: React.MouseEvent) => {
    // Eraser drag: sample points along the segment to avoid gaps at fast moves.
    if (eraseRef.current?.active) {
      const { lastX, lastY } = eraseRef.current;
      const dx = e.clientX - lastX;
      const dy = e.clientY - lastY;
      const dist = Math.hypot(dx, dy);
      const steps = Math.max(1, Math.ceil(dist / 8));
      for (let i = 1; i <= steps; i++) {
        eraseAt(lastX + (dx * i) / steps, lastY + (dy * i) / steps);
      }
      eraseRef.current.lastX = e.clientX;
      eraseRef.current.lastY = e.clientY;
      return;
    }
    // Vertex drag on committed pick
    if (editRef.current && grid) {
      const c = imgCoords(e.clientX, e.clientY);
      const { pickIdx, vertexIdx } = editRef.current;
      setPicks((prev) => {
        if (!prev[pickIdx]) return prev;
        const next = prev.slice();
        const pk = { ...next[pickIdx], points: next[pickIdx].points.slice() };
        pk.points[vertexIdx] = c;
        next[pickIdx] = pk;
        return next;
      });
      return;
    }
    if (dragRef.current) {
      const d = dragRef.current;
      setVp((v) => ({
        ...v,
        originX: d.ox + (e.clientX - d.x),
        originY: d.oy + (e.clientY - d.y),
      }));
    }
    // Track hovered vertex on committed picks (for cursor + highlight).
    if (!activePick.current) {
      const hit = hitTestPicks(e.clientX, e.clientY);
      const next =
        hit && hit.kind === "vertex" ? { pickIdx: hit.pickIdx, vertexIdx: hit.vertexIdx } : null;
      const prev = hoverVertex.current;
      const changed =
        !!prev !== !!next ||
        (prev && next && (prev.pickIdx !== next.pickIdx || prev.vertexIdx !== next.vertexIdx));
      if (changed) {
        hoverVertex.current = next;
        force((n) => n + 1);
      }
    } else if (hoverVertex.current) {
      hoverVertex.current = null;
      force((n) => n + 1);
    }
    if (grid) {
      const c = imgCoords(e.clientX, e.clientY);
      // Track hover position for rubber-band preview during active picking
      if (activePick.current && (settings.horizonMode || settings.faultMode)) {
        hoverImg.current = c;
        force((n) => n + 1);
      } else {
        hoverImg.current = null;
      }
      if (c.trace >= 0 && c.trace < grid.width && c.time >= 0 && c.time < grid.height) {
        const amp = grid.data[c.time * grid.width + c.trace] * 2 - 1;
        onReadout({ trace: c.trace, time: c.time, amp });
      } else onReadout(null);
    }
  };

  const handleMouseUp = () => {
    dragRef.current = null;
    if (eraseRef.current) {
      eraseRef.current = null;
    }
    if (editRef.current) {
      editRef.current = null;
      force((n) => n + 1);
    }
  };

  const crosshair = editRef.current
    ? "grabbing"
    : eraseRef.current?.active
      ? "crosshair"
      : hoverVertex.current
        ? "move"
        : settings.horizonMode || settings.faultMode
          ? "crosshair"
          : dragRef.current
            ? "grabbing"
            : "crosshair";

  return (
    <div
      ref={wrapRef}
      style={{
        position: "relative",
        flex: 1,
        overflow: "hidden",
        border: "1px solid var(--sw-border-soft)",
        cursor: crosshair,
      }}
      onWheel={handleWheel}
      onMouseDown={handleMouseDown}
      onMouseMove={handleMouseMove}
      onMouseUp={handleMouseUp}
      onMouseLeave={() => {
        handleMouseUp();
        onReadout(null);
        hoverImg.current = null;
        force((n) => n + 1);
      }}
      onContextMenu={handleContextMenu}
      onDoubleClick={handleDoubleClick}
    >
      <canvas
        ref={canvasRef}
        role="img"
        aria-label="Seismic section display: interactive 2D SEG-Y profile with trace/distance and two-way travel time axes"
        style={{ display: "block" }}
      />
      {(settings.horizonMode || settings.faultMode) && processed && (
        <div
          style={{
            position: "absolute",
            top: 8,
            left: 8,
            padding: "6px 10px",
            background: "rgba(13,17,23,0.9)",
            border: `1px solid ${settings.pickColor}`,
            borderRadius: 4,
            fontSize: 11,
            color: "var(--sw-text)",
            fontFamily: "JetBrains Mono, monospace",
            pointerEvents: "none",
            lineHeight: 1.5,
          }}
        >
          <div style={{ color: settings.pickColor, fontWeight: 600 }}>
            {settings.horizonMode ? "● HORIZON" : "● FAULT"}
            {activePick.current
              ? `  ·  ${activePick.current.points.length} pt${activePick.current.points.length === 1 ? "" : "s"}`
              : ""}
          </div>
          <div style={{ color: "var(--sw-text-dim)", fontSize: 10 }}>
            click add · dbl-click / Enter finish · Backspace undo · Esc cancel
            <br />
            edit: drag any dot · click endpoint of H/F to extend · Alt+click a line to insert
            <br />
            erase: Shift+drag to wipe part · Shift+click / right-click a dot to delete
          </div>
        </div>
      )}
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
          <div className="sw-mono" style={{ fontSize: 11 }}>
            SEGY · SGY · SG8
          </div>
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
