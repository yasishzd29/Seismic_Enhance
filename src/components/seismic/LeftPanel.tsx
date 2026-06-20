import { COLORMAP_NAMES } from "../../lib/seismic/colormaps";
import { ATTRIBUTE_COLORMAP, ATTRIBUTE_LABELS } from "../../lib/seismic/processing";
import { NumberField, Radio, ScaleField, Section, Select, Slider, Toggle } from "./controls";
import { DEFAULT_SETTINGS, type Settings } from "./settings";

export function LeftPanel({
  s,
  set,
  hasData,
  onResetFilters,
  onClearPicks,
  onExportPicks,
  onResetVertical,
  onResetHorizontal,
  onFitBoth,
  lineLength,
}: {
  s: Settings;
  set: <K extends keyof Settings>(k: K, v: Settings[K]) => void;
  hasData: boolean;
  onResetFilters: () => void;
  onClearPicks: () => void;
  onExportPicks: () => void;
  onResetVertical: () => void;
  onResetHorizontal: () => void;
  onFitBoth: () => void;
  lineLength: string | null;
}) {
  return (
    <div className="sw-panel" style={{ width: 280, flexShrink: 0 }}>
      <Section title="Display / Scale" accent>
        <ScaleField label="Vertical Scale" value={s.verticalScale} min={0.1} max={20} onChange={(v) => set("verticalScale", v)} />
        <button className="sw-btn" onClick={onResetVertical}>Reset Vertical</button>
        <ScaleField label="Horizontal Scale" value={s.horizontalScale} min={0.1} max={20} onChange={(v) => set("horizontalScale", v)} />
        <button className="sw-btn" onClick={onResetHorizontal}>Reset Horizontal</button>
        <button className="sw-btn sw-btn-accent" onClick={onFitBoth}>Reset Both / Fit to Window</button>
        <Toggle label="Flip Horizontally (L ⇄ R)" value={s.flipHorizontal} onChange={(v) => set("flipHorizontal", v)} />
        <div style={{ fontSize: 10, color: "var(--sw-text-dim)" }}>Scroll = horizontal zoom · Ctrl + scroll = vertical zoom (centered on cursor).</div>

        <Toggle label="Show TWT Axis" value={s.showTwtAxis} onChange={(v) => set("showTwtAxis", v)} />
        <Toggle label="Show Distance Axis" value={s.showDistanceAxis} onChange={(v) => set("showDistanceAxis", v)} />
        {s.showDistanceAxis && (
          <>
            <NumberField label="Trace/CDP Spacing (m)" value={s.traceSpacing} placeholder="e.g. 25" onChange={(v) => set("traceSpacing", v)} />
            <div className="sw-label"><span>Distance unit</span></div>
            <Select value={s.distanceUnit} options={["m", "km"]} onChange={(v) => set("distanceUnit", v as Settings["distanceUnit"])} />
            <div style={{ fontSize: 10, color: "var(--sw-text-dim)" }}>
              {lineLength ? `Line length: ${lineLength}` : "Enter spacing to compute distance & line length."}
            </div>
          </>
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
            <div className="sw-label"><span>Colormap</span></div>
            <Select value={s.colormap} options={COLORMAP_NAMES} onChange={(v) => set("colormap", v)} />
            <Toggle label="Reverse" value={s.reverse} onChange={(v) => set("reverse", v)} />
          </>
        )}
      </Section>

      <Section title="Seismic Attributes" accent>
        <div className="sw-label"><span>Attribute</span></div>
        <Select
          value={s.attribute}
          options={ATTRIBUTE_LABELS.map((a) => ({ value: a.value, label: a.label }))}
          onChange={(v) => {
            set("attribute", v as Settings["attribute"]);
            set("attributeColormap", ATTRIBUTE_COLORMAP[v as Settings["attribute"]]);
          }}
        />
        {s.attribute !== "none" && (
          <>
            <div className="sw-label"><span>Attribute colormap</span></div>
            <Select value={s.attributeColormap} options={COLORMAP_NAMES} onChange={(v) => set("attributeColormap", v)} />
            {(s.attribute === "rms" || s.attribute === "similarity") && (
              <Slider label="Window" value={s.attributeWindow} min={5} max={120} unit=" smp" onChange={(v) => set("attributeWindow", v)} />
            )}
            <div style={{ fontSize: 10, color: "var(--sw-text-dim)" }}>Attribute view replaces amplitude display.</div>
          </>
        )}
      </Section>

      <Section title="Gain / Amplitude">
        <Toggle label="AGC (Auto Gain)" value={s.agc} onChange={(v) => set("agc", v)} />
        <Slider label="AGC window" value={s.agcWindow} min={10} max={200} unit=" smp" disabled={!s.agc} onChange={(v) => set("agcWindow", v)} />
        <Slider label="Clip %" value={s.clipPct} min={0} max={5} step={0.1} unit="%" onChange={(v) => set("clipPct", v)} />
        <Slider label="Brightness" value={s.brightness} min={-50} max={50} onChange={(v) => set("brightness", v)} />
        <Slider label="Contrast" value={s.contrast} min={0.5} max={3} step={0.1} unit="×" onChange={(v) => set("contrast", v)} />
      </Section>

      <Section title="Noise Visibility" accent>
        <Toggle label="Noise Highlight Mode" value={s.noiseHighlight} onChange={(v) => set("noiseHighlight", v)} />
        <Slider label="Smoothing kernel" value={s.smoothKernel} min={3} max={31} step={2} unit="px" disabled={!s.noiseHighlight} onChange={(v) => set("smoothKernel", v % 2 === 0 ? v + 1 : v)} />
        <Slider label="Overlay opacity" value={s.overlayOpacity} min={20} max={80} unit="%" disabled={!s.noiseHighlight && !s.envelope} onChange={(v) => set("overlayOpacity", v)} />
        <Toggle label="Incoherent Noise Amplifier" value={s.incoherent} onChange={(v) => set("incoherent", v)} />
        <Slider label="Amplify factor" value={s.incoherentFactor} min={1} max={8} step={0.5} unit="×" disabled={!s.incoherent} onChange={(v) => set("incoherentFactor", v)} />
        <Toggle label="Frequency Decomposition (RGB)" value={s.freqDecomp} onChange={(v) => set("freqDecomp", v)} />
        <Slider label="Low / Mid split" value={s.bandLowMid} min={10} max={40} unit=" Hz" disabled={!s.freqDecomp} onChange={(v) => set("bandLowMid", v)} />
        <Slider label="Mid / High split" value={s.bandMidHigh} min={40} max={80} unit=" Hz" disabled={!s.freqDecomp} onChange={(v) => set("bandMidHigh", v)} />
        <Toggle label="Trace Envelope overlay" value={s.envelope} onChange={(v) => set("envelope", v)} />
      </Section>

      <Section title="Enhancement">
        <Toggle label="Median Filter" value={s.medianOn} onChange={(v) => set("medianOn", v)} />
        <Slider label="Kernel size" value={s.medianSize} min={3} max={11} step={2} unit="px" disabled={!s.medianOn} onChange={(v) => set("medianSize", v % 2 === 0 ? v + 1 : v)} />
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
        <Toggle label="Along-dip smoothing (SOF)" value={s.dipOn} onChange={(v) => set("dipOn", v)} />
        <Slider label="Smoothing strength" value={s.dipStrength} min={1} max={10} disabled={!s.dipOn} onChange={(v) => set("dipStrength", v)} />
        <Toggle label="Reflector Sharpening" value={s.sharpenOn} onChange={(v) => set("sharpenOn", v)} />
        <Slider label="Radius" value={s.sharpenRadius} min={1} max={5} unit="px" disabled={!s.sharpenOn} onChange={(v) => set("sharpenRadius", v)} />
        <Slider label="Amount" value={s.sharpenAmount} min={0.5} max={2} step={0.1} unit="×" disabled={!s.sharpenOn} onChange={(v) => set("sharpenAmount", v)} />
        <button className="sw-btn" onClick={onResetFilters}>Reset All Filters</button>
      </Section>

      <Section title="Interpretation Overlays">
        <Toggle label="Horizon Picks (H)" value={s.horizonMode} onChange={(v) => { set("horizonMode", v); if (v) set("faultMode", false); }} />
        <Toggle label="Fault Picks (F)" value={s.faultMode} onChange={(v) => { set("faultMode", v); if (v) set("horizonMode", false); }} />
        <div className="sw-label"><span>Pick color</span></div>
        <input type="color" value={s.pickColor} onChange={(e) => set("pickColor", e.target.value)} style={{ width: "100%", height: 28, background: "transparent", border: "1px solid var(--sw-border)", borderRadius: 4 }} />
        <div style={{ fontSize: 10, color: "var(--sw-text-dim)" }}>Left-click adds points · right-click ends a pick</div>
        <button className="sw-btn" onClick={onClearPicks}>Clear All Picks</button>
        <button className="sw-btn" onClick={onExportPicks} disabled={!hasData}>Export Picks as CSV</button>
      </Section>
    </div>
  );
}

export { DEFAULT_SETTINGS };