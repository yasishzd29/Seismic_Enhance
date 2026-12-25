import { useRef } from "react";
import { ControlPanelLayout } from "./ControlPanelLayout";
import { COLORMAP_NAMES } from "../../lib/seismic/colormaps";
import { ATTRIBUTE_COLORMAP, ATTRIBUTE_LABELS } from "../../lib/seismic/processing";
import { NumberField, Radio, ScaleField, Section, Select, Slider, Toggle } from "./controls";
import { DEFAULT_SETTINGS, type Marker, type Pick, type Settings } from "./settings";

export function LeftPanel({
  s,
  set,
  hasData,
  onClose,
  picks,
  markers,
  onResetFilters,
  onClearPicks,
  onExportPicks,
  onResetVertical,
  onResetHorizontal,
  onFitBoth,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  onRenamePick,
  onTogglePick,
  onDeletePick,
  onRenameMarker,
  onDeleteMarker,
  onAddMarker,
  onExportRecipe,
  onImportRecipe,
  onExportPackage,
  lineLength,
  recipeSummary,
  nyquist,
  analysisSeed,
  onSetSeed,
  onAutoTrack,
}: {
  s: Settings;
  set: <K extends keyof Settings>(k: K, v: Settings[K]) => void;
  hasData: boolean;
  onClose: () => void;
  picks: Pick[];
  markers: Marker[];
  onResetFilters: () => void;
  onClearPicks: () => void;
  onExportPicks: () => void;
  onResetVertical: () => void;
  onResetHorizontal: () => void;
  onFitBoth: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  onRenamePick: (id: string, name: string) => void;
  onTogglePick: (id: string, visible: boolean) => void;
  onDeletePick: (id: string) => void;
  onRenameMarker: (id: string, label: string) => void;
  onDeleteMarker: (id: string) => void;
  onAddMarker: () => void;
  onExportRecipe: () => void;
  onImportRecipe: (text: string) => void;
  onExportPackage: () => void;
  lineLength: string | null;
  recipeSummary: string[];
  nyquist: number;
  analysisSeed: { trace: number; time: number } | null;
  onSetSeed: () => void;
  onAutoTrack: () => void;
}) {
  const recipeInputRef = useRef<HTMLInputElement | null>(null);

  return (
    <ControlPanelLayout hasData={hasData} onClose={onClose}>
      <Section title="Quick start" defaultOpen={false}>
        <div style={{ fontSize: 11, color: "var(--sw-text-dim)", lineHeight: 1.5 }}>
          Quick tour: upload or load demo → run enhancement filters → pick horizons/faults → export
          picks/package.
        </div>
        <div style={{ fontSize: 11, color: "var(--sw-text-dim)", lineHeight: 1.5 }}>
          Tips: H/F = pick modes, C = compare, Ctrl+scroll = vertical zoom, Shift+scroll =
          horizontal zoom.
        </div>
      </Section>

      <Section title="Workflow" accent>
        <div style={{ display: "flex", gap: 8 }}>
          <button className="sw-btn" onClick={onUndo} disabled={!canUndo}>
            Undo
          </button>
          <button className="sw-btn" onClick={onRedo} disabled={!canRedo}>
            Redo
          </button>
        </div>
        <button className="sw-btn" onClick={onAddMarker} disabled={!hasData}>
          Add marker at cursor readout
        </button>
      </Section>

      <Section title="Spectral processing" accent>
        <Toggle label="F-K dip fan filter" value={s.fkOn} onChange={(v) => set("fkOn", v)} />
        <Slider
          label="Max retained slope"
          value={s.fkMaxSlope}
          min={0}
          max={60}
          unit=" ms/trace"
          disabled={!s.fkOn}
          onChange={(v) => set("fkMaxSlope", v)}
        />
        <Slider
          label="Fan transition"
          value={s.fkTransition}
          min={1}
          max={30}
          unit=" ms/trace"
          disabled={!s.fkOn}
          onChange={(v) => set("fkTransition", v)}
        />
        <small className="sw-hint">
          Symmetric fan rejects steep time–trace slopes. Assumes regular working-grid trace spacing;
          not a velocity estimate.
        </small>
        <Toggle
          label="Temporal band-pass"
          value={s.bandpassOn}
          onChange={(v) => set("bandpassOn", v)}
        />
        <Slider
          label="Low cut"
          value={Math.min(s.bandpassLow, nyquist)}
          min={0}
          max={Math.max(1, Math.floor(Math.min(s.bandpassHigh, nyquist)))}
          unit=" Hz"
          disabled={!s.bandpassOn}
          onChange={(v) => set("bandpassLow", v)}
        />
        <Slider
          label="High cut"
          value={Math.min(s.bandpassHigh, nyquist)}
          min={Math.min(s.bandpassLow, nyquist)}
          max={nyquist}
          unit=" Hz"
          disabled={!s.bandpassOn}
          onChange={(v) => set("bandpassHigh", v)}
        />
        <Toggle
          label="FFT spectral RGB"
          value={s.spectralRgb}
          onChange={(v) => set("spectralRgb", v)}
        />
        {s.spectralRgb && (
          <>
            <Slider
              label="Blue / green split"
              value={Math.min(s.bandLowMid, nyquist)}
              min={0}
              max={Math.min(s.bandMidHigh, nyquist)}
              unit=" Hz"
              onChange={(v) => set("bandLowMid", v)}
            />
            <Slider
              label="Green / red split"
              value={Math.min(s.bandMidHigh, nyquist)}
              min={Math.min(s.bandLowMid, nyquist)}
              max={nyquist}
              unit=" Hz"
              onChange={(v) => set("bandMidHigh", v)}
            />
          </>
        )}
        <small className="sw-hint">
          Red: high · green: middle · blue: low. FFT tools use the effective sample interval.
        </small>
      </Section>

      <Section title="Display / Scale" accent defaultOpen={false}>
        <ScaleField
          label="Vertical Scale"
          value={s.verticalScale}
          min={0.1}
          max={20}
          onChange={(v) => set("verticalScale", v)}
        />
        <button className="sw-btn" onClick={onResetVertical}>
          Reset Vertical
        </button>
        <ScaleField
          label="Horizontal Scale"
          value={s.horizontalScale}
          min={0.1}
          max={20}
          onChange={(v) => set("horizontalScale", v)}
        />
        <button className="sw-btn" onClick={onResetHorizontal}>
          Reset Horizontal
        </button>
        <button className="sw-btn sw-btn-accent" onClick={onFitBoth}>
          Reset Both / Fit to Window
        </button>
        <Toggle
          label="Flip Horizontally (L ⇄ R)"
          value={s.flipHorizontal}
          onChange={(v) => set("flipHorizontal", v)}
        />
        <div style={{ fontSize: 10, color: "var(--sw-text-dim)" }}>
          Scroll = uniform zoom · Shift+scroll = horizontal · Ctrl+scroll = vertical.
        </div>

        <Toggle
          label="Show TWT Axis"
          value={s.showTwtAxis}
          onChange={(v) => set("showTwtAxis", v)}
        />
        <Toggle
          label="Show Distance Axis"
          value={s.showDistanceAxis}
          onChange={(v) => set("showDistanceAxis", v)}
        />
        {s.showDistanceAxis && (
          <>
            <NumberField
              label="Trace/CDP Spacing (m)"
              value={s.traceSpacing}
              placeholder="e.g. 25"
              onChange={(v) => set("traceSpacing", v)}
            />
            <Select
              label="Distance unit"
              value={s.distanceUnit}
              options={["m", "km"]}
              onChange={(v) => set("distanceUnit", v as Settings["distanceUnit"])}
            />
            <div style={{ fontSize: 10, color: "var(--sw-text-dim)" }}>
              {lineLength
                ? `Line length: ${lineLength}`
                : "Enter spacing to compute distance & line length."}
            </div>
          </>
        )}
        <Toggle
          label="Show Depth Readout"
          value={s.showDepthAxis}
          onChange={(v) => set("showDepthAxis", v)}
        />
        {s.showDepthAxis && (
          <NumberField
            label="Velocity (m/s)"
            value={s.velocityMps}
            min={1000}
            step={100}
            onChange={(v) => set("velocityMps", v)}
          />
        )}
      </Section>

      <Section title="Display Mode">
        <Radio
          value={s.mode}
          onChange={(v) => set("mode", v)}
          options={[
            { value: "grey", label: "Greyscale" },
            { value: "density", label: "Variable Density" },
            { value: "wiggle", label: "Wiggle + Fill" },
          ]}
        />
        {s.mode === "density" && (
          <>
            <Select
              label="Colormap"
              value={s.colormap}
              options={COLORMAP_NAMES}
              onChange={(v) => set("colormap", v)}
            />
            <Toggle label="Reverse" value={s.reverse} onChange={(v) => set("reverse", v)} />
          </>
        )}
      </Section>

      <Section title="Seismic Attributes" accent>
        <Select
          label="Attribute"
          value={s.attribute}
          options={ATTRIBUTE_LABELS.map((a) => ({ value: a.value, label: a.label }))}
          onChange={(v) => {
            set("attribute", v as Settings["attribute"]);
            set("attributeColormap", ATTRIBUTE_COLORMAP[v as Settings["attribute"]]);
          }}
        />
        {s.attribute !== "none" && (
          <>
            <Select
              label="Attribute colormap"
              value={s.attributeColormap}
              options={COLORMAP_NAMES}
              onChange={(v) => set("attributeColormap", v)}
            />
            {(s.attribute === "rms" || s.attribute === "similarity") && (
              <Slider
                label="Window"
                value={s.attributeWindow}
                min={5}
                max={120}
                unit=" smp"
                onChange={(v) => set("attributeWindow", v)}
              />
            )}
            <div style={{ fontSize: 10, color: "var(--sw-text-dim)" }}>
              Attribute view replaces amplitude display.
            </div>
          </>
        )}
      </Section>

      <Section title="Gain / Amplitude">
        <Toggle label="AGC (Auto Gain)" value={s.agc} onChange={(v) => set("agc", v)} />
        <Slider
          label="AGC window"
          value={s.agcWindow}
          min={10}
          max={200}
          unit=" smp"
          disabled={!s.agc}
          onChange={(v) => set("agcWindow", v)}
        />
        <Slider
          label="Clip %"
          value={s.clipPct}
          min={0}
          max={5}
          step={0.1}
          unit="%"
          onChange={(v) => set("clipPct", v)}
        />
        <Slider
          label="Brightness"
          value={s.brightness}
          min={-50}
          max={50}
          onChange={(v) => set("brightness", v)}
        />
        <Slider
          label="Contrast"
          value={s.contrast}
          min={0.5}
          max={3}
          step={0.1}
          unit="×"
          onChange={(v) => set("contrast", v)}
        />
      </Section>

      <Section title="Noise visibility" defaultOpen={false}>
        <Toggle
          label="Noise Highlight Mode"
          value={s.noiseHighlight}
          onChange={(v) => set("noiseHighlight", v)}
        />
        <Slider
          label="Smoothing kernel"
          value={s.smoothKernel}
          min={3}
          max={31}
          step={2}
          unit="px"
          disabled={!s.noiseHighlight}
          onChange={(v) => set("smoothKernel", v % 2 === 0 ? v + 1 : v)}
        />
        <Slider
          label="Overlay opacity"
          value={s.overlayOpacity}
          min={20}
          max={80}
          unit="%"
          disabled={!s.noiseHighlight && !s.envelope}
          onChange={(v) => set("overlayOpacity", v)}
        />
        <Toggle
          label="Incoherent Noise Amplifier"
          value={s.incoherent}
          onChange={(v) => set("incoherent", v)}
        />
        <Slider
          label="Amplify factor"
          value={s.incoherentFactor}
          min={1}
          max={8}
          step={0.5}
          unit="×"
          disabled={!s.incoherent}
          onChange={(v) => set("incoherentFactor", v)}
        />
        <Toggle
          label="Legacy decomposition (RGB)"
          value={s.freqDecomp}
          onChange={(v) => set("freqDecomp", v)}
        />
        <Slider
          label="Low / Mid split"
          value={s.bandLowMid}
          min={10}
          max={40}
          unit=" (legacy)"
          disabled={!s.freqDecomp}
          onChange={(v) => set("bandLowMid", v)}
        />
        <Slider
          label="Mid / High split"
          value={s.bandMidHigh}
          min={40}
          max={80}
          unit=" (legacy)"
          disabled={!s.freqDecomp}
          onChange={(v) => set("bandMidHigh", v)}
        />
        <Toggle
          label="Trace Envelope overlay"
          value={s.envelope}
          onChange={(v) => set("envelope", v)}
        />
      </Section>

      <Section title="Enhancement">
        <Toggle label="Median Filter" value={s.medianOn} onChange={(v) => set("medianOn", v)} />
        <Slider
          label="Kernel size"
          value={s.medianSize}
          min={3}
          max={11}
          step={2}
          unit="px"
          disabled={!s.medianOn}
          onChange={(v) => set("medianSize", v % 2 === 0 ? v + 1 : v)}
        />
        {s.medianOn && (
          <Radio
            value={s.medianDir}
            onChange={(v) => set("medianDir", v)}
            options={[
              { value: "h", label: "Horizontal" },
              { value: "v", label: "Vertical" },
              { value: "both", label: "Both" },
            ]}
          />
        )}
        <Toggle
          label="Along-dip smoothing (SOF)"
          value={s.dipOn}
          onChange={(v) => set("dipOn", v)}
        />
        <Slider
          label="Smoothing strength"
          value={s.dipStrength}
          min={1}
          max={10}
          disabled={!s.dipOn}
          onChange={(v) => set("dipStrength", v)}
        />
        <Toggle
          label="Reflector Sharpening"
          value={s.sharpenOn}
          onChange={(v) => set("sharpenOn", v)}
        />
        <Slider
          label="Radius"
          value={s.sharpenRadius}
          min={1}
          max={5}
          unit="px"
          disabled={!s.sharpenOn}
          onChange={(v) => set("sharpenRadius", v)}
        />
        <Slider
          label="Amount"
          value={s.sharpenAmount}
          min={0.5}
          max={2}
          step={0.1}
          unit="×"
          disabled={!s.sharpenOn}
          onChange={(v) => set("sharpenAmount", v)}
        />
        <button className="sw-btn" onClick={onResetFilters}>
          Reset All Filters
        </button>
      </Section>

      <Section title="Assisted interpretation" accent>
        <Toggle
          label="Fault candidate map"
          value={s.faultCandidate}
          onChange={(v) => set("faultCandidate", v)}
        />
        <small className="sw-hint">
          Adjacent-trace decorrelation identifies discontinuities; review candidates manually. Dips,
          noise and stratigraphic changes can produce false positives.
        </small>
        <button className="sw-btn" disabled={!hasData} onClick={onSetSeed}>
          Set horizon seed at last cursor
        </button>
        <small className="sw-hint">
          {analysisSeed
            ? `Seed: trace ${analysisSeed.trace}, sample ${analysisSeed.time}`
            : "Hover over a reflector, then set the seed."}
        </small>
        <button className="sw-btn sw-btn-accent" disabled={!analysisSeed} onClick={onAutoTrack}>
          Track horizon from seed
        </button>
        <small className="sw-hint">
          Tracks the original grid using local correlation; stops at weak matches. Review the pick
          before interpretation.
        </small>
      </Section>
      <Section title="Interpretation overlays">
        <Toggle
          label="Horizon Picks"
          value={s.horizonMode}
          onChange={(v) => {
            set("horizonMode", v);
            if (v) set("faultMode", false);
          }}
        />
        <Toggle
          label="Fault Picks"
          value={s.faultMode}
          onChange={(v) => {
            set("faultMode", v);
            if (v) set("horizonMode", false);
          }}
        />
        <div className="sw-label">
          <span>Pick color</span>
        </div>
        <input
          type="color"
          aria-label="Pick color"
          value={s.pickColor}
          onChange={(e) => set("pickColor", e.target.value)}
          style={{
            width: "100%",
            height: 28,
            background: "transparent",
            border: "1px solid var(--sw-border)",
            borderRadius: 4,
          }}
        />
        <div style={{ fontSize: 10, color: "var(--sw-text-dim)" }}>
          Left-click adds points · right-click ends a pick.
        </div>
        <button className="sw-btn" onClick={onClearPicks}>
          Clear All Picks
        </button>
        <button className="sw-btn" onClick={onExportPicks} disabled={!hasData}>
          Export Picks as CSV
        </button>
      </Section>

      <Section title="Pick manager" accent>
        {!picks.length && (
          <div style={{ fontSize: 11, color: "var(--sw-text-dim)" }}>No picks yet.</div>
        )}
        {picks.map((pick) => (
          <div
            key={pick.id}
            style={{
              border: "1px solid var(--sw-border-soft)",
              borderRadius: 4,
              padding: 8,
              display: "flex",
              flexDirection: "column",
              gap: 6,
            }}
          >
            <input
              className="sw-input"
              value={pick.name}
              onChange={(e) => onRenamePick(pick.id, e.target.value)}
              style={{ height: 28 }}
            />
            <div
              style={{
                display: "flex",
                alignItems: "center",
                gap: 8,
                justifyContent: "space-between",
              }}
            >
              <span style={{ fontSize: 11, color: "var(--sw-text-dim)" }}>
                {pick.type} · {pick.points.length} pts
              </span>
              <div style={{ display: "flex", gap: 6 }}>
                <button
                  className={`sw-btn${pick.visible ? " sw-btn-accent" : ""}`}
                  onClick={() => onTogglePick(pick.id, !pick.visible)}
                >
                  {pick.visible ? "Visible" : "Hidden"}
                </button>
                <button className="sw-btn" onClick={() => onDeletePick(pick.id)}>
                  Delete
                </button>
              </div>
            </div>
          </div>
        ))}
      </Section>

      <Section title="Markers" accent>
        {!markers.length && (
          <div style={{ fontSize: 11, color: "var(--sw-text-dim)" }}>No markers yet.</div>
        )}
        {markers.map((marker) => (
          <div
            key={marker.id}
            style={{
              border: "1px solid var(--sw-border-soft)",
              borderRadius: 4,
              padding: 8,
              display: "flex",
              alignItems: "center",
              gap: 8,
            }}
          >
            <span
              style={{
                width: 9,
                height: 9,
                borderRadius: 99,
                background: marker.color,
                flexShrink: 0,
              }}
            />
            <input
              className="sw-input"
              value={marker.label}
              onChange={(e) => onRenameMarker(marker.id, e.target.value)}
            />
            <button className="sw-btn" onClick={() => onDeleteMarker(marker.id)}>
              Delete
            </button>
          </div>
        ))}
      </Section>

      <Section title="Recipe & reproducibility" accent>
        <div style={{ fontSize: 10, color: "var(--sw-text-dim)", lineHeight: 1.45 }}>
          {recipeSummary.length ? recipeSummary.join(" • ") : "No active filters in recipe."}
        </div>
        <button className="sw-btn" onClick={onExportRecipe}>
          Export recipe
        </button>
        <input
          ref={recipeInputRef}
          type="file"
          accept="application/json"
          style={{ display: "none" }}
          onChange={(e) => {
            const file = e.target.files?.[0];
            if (!file) return;
            file.text().then((text) => onImportRecipe(text));
            e.target.value = "";
          }}
        />
        <button className="sw-btn" onClick={() => recipeInputRef.current?.click()}>
          Import recipe
        </button>
        <button className="sw-btn sw-btn-accent" onClick={onExportPackage} disabled={!hasData}>
          Export interpretation package
        </button>
      </Section>
    </ControlPanelLayout>
  );
}

export { DEFAULT_SETTINGS };
