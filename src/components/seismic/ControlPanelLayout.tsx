import { Children, cloneElement, isValidElement, useEffect, useRef, useState, type ReactElement, type ReactNode } from "react";
import { Activity, ChevronDown, ChevronRight, ClipboardList, Layers, Monitor, PanelLeftClose, Rocket, Search, X } from "lucide-react";

const GROUPS = [
  { title: "Getting Started", icon: Rocket, sections: ["Quick start", "Workflow"] },
  { title: "Seismic Visualisation", icon: Monitor, sections: ["Display Mode", "Display / Scale", "Gain / Amplitude", "Noise visibility"] },
  { title: "Seismic Processing", icon: Activity, sections: ["Enhancement", "Spectral processing", "Seismic Attributes"] },
  { title: "Seismic Interpretation", icon: Layers, sections: ["Assisted interpretation", "Interpretation overlays", "Pick manager", "Markers"] },
  { title: "Reproducibility", icon: ClipboardList, sections: ["Recipe & reproducibility"] },
] as const;

const KEYWORDS: Record<string, string> = {
  "Quick start": "upload load demo tour shortcuts help",
  "Workflow": "undo redo add marker history",
  "Display Mode": "greyscale variable density wiggle fill colormap reverse colour map",
  "Display / Scale": "vertical horizontal scale reset fit window flip zoom twt distance trace cdp spacing depth velocity",
  "Gain / Amplitude": "agc auto gain window clip brightness contrast",
  "Noise visibility": "noise highlight smoothing kernel overlay opacity incoherent amplifier amplify factor legacy decomposition rgb low mid high split trace envelope",
  "Enhancement": "median filter kernel size horizontal vertical along-dip smoothing sof strength reflector sharpening radius amount reset filters noise attenuation denoise",
  "Spectral processing": "f-k fk dip fan filter filtering max retained slope transition temporal band-pass bandpass low cut high cut fft spectral rgb decomposition frequency spectrum blue green red split",
  "Seismic Attributes": "attribute colormap window rms similarity instantaneous amplitude phase frequency cosine sweetness coherence",
  "Assisted interpretation": "fault candidate map automatic horizon tracking track seed cursor discontinuity",
  "Interpretation overlays": "horizon picks fault picks pick color clear all export picks csv",
  "Pick manager": "rename pick visible hidden delete",
  "Markers": "rename marker delete",
  "Recipe & reproducibility": "export recipe import recipe interpretation package json",
};

const STORAGE = "seismicenhance.control-panel.v1";
const MIN = 260;
const MAX = 460;
const clamp = (width: number) => Math.round(Math.max(MIN, Math.min(MAX, width)));
type Preferences = { width: number; groups: string[]; sections: string[] };
type SectionProps = { title: string; expanded?: boolean; onExpandedChange?: (open: boolean) => void; accent?: boolean };
const defaults = (hasData: boolean): Preferences => ({
  width: 300,
  groups: [hasData ? "Seismic Visualisation" : "Getting Started"],
  sections: [hasData ? "Display Mode" : "Quick start"],
});
function readPreferences(hasData: boolean): Preferences {
  try {
    const value = JSON.parse(localStorage.getItem(STORAGE) || "null");
    if (value && typeof value.width === "number" && Number.isFinite(value.width) &&
      Array.isArray(value.groups) && Array.isArray(value.sections)) {
      return {
        width: clamp(value.width),
        groups: value.groups.filter((name: unknown) => GROUPS.some(group => group.title === name)),
        sections: value.sections.filter((name: unknown) => typeof name === "string" && Object.hasOwn(KEYWORDS, name)),
      };
    }
  } catch { /* local storage can be unavailable */ }
  return defaults(hasData);
}
function toggle(values: string[], name: string, open: boolean) {
  return open ? [...new Set([...values, name])] : values.filter(value => value !== name);
}
const normalize = (value: string) => value.toLowerCase().replace(/\bf[\s-]+k\b/g, "fk").replace(/[^a-z0-9]+/g, " ").trim();

export function ControlPanelLayout({ children, hasData, onClose }: {
  children: ReactNode; hasData: boolean; onClose: () => void;
}) {
  const [prefs, setPrefs] = useState(() => defaults(hasData));
  const [ready, setReady] = useState(false);
  const [search, setSearch] = useState("");
  const [searchClosed, setSearchClosed] = useState<string[]>([]);
  const previousData = useRef(hasData);
  const drag = useRef<{ x: number; width: number } | null>(null);
  useEffect(() => { setPrefs(readPreferences(hasData)); setReady(true); }, []); // hydrate preferences only in the browser
  useEffect(() => {
    if (hasData && !previousData.current) {
      setPrefs(old => ({ ...old, ...defaults(true), width: old.width }));
    }
    previousData.current = hasData;
  }, [hasData]);
  useEffect(() => {
    if (ready) try { localStorage.setItem(STORAGE, JSON.stringify(prefs)); } catch { /* optional preferences */ }
  }, [prefs, ready]);
  const byTitle = new Map(Children.toArray(children).flatMap(child =>
    isValidElement<SectionProps>(child) ? [[child.props.title, child] as const] : []
  ));
  const query = normalize(search);
  const matches = (title: string, group: string) => !query ||
    query.split(" ").every(word => normalize(title + " " + group + " " + (KEYWORDS[title] || "")).split(" ").some(term => term.startsWith(word)));
  const count = GROUPS.reduce((n, group) => n + group.sections.filter(title => matches(title, group.title)).length, 0);
  const resize = (width: number) => setPrefs(old => ({ ...old, width: clamp(width) }));

  return (
    <aside className="sw-panel sw-control-panel" aria-label="Control Panel" style={{ width: prefs.width, flexShrink: 0 }}>
      <div className="sw-control-scroll">
        <header className="sw-control-heading">
          <div className="sw-control-title"><strong>Control Panel</strong>
            <button type="button" className="sw-control-icon" aria-label="Collapse control panel" title="Collapse control panel" onClick={onClose}><PanelLeftClose size={17} /></button>
          </div>
          <div className="sw-control-search">
            <Search size={15} aria-hidden="true" />
            <input aria-label="Find a tool" placeholder="Find a tool…" value={search} onChange={event => { setSearch(event.target.value); setSearchClosed([]); }} />
            {search && <button type="button" className="sw-control-icon" aria-label="Clear tool search" onClick={() => { setSearch(""); setSearchClosed([]); }}><X size={15} /></button>}
          </div>
        </header>
        <div className="sw-control-groups">
          {query && <div className="sw-control-results" role="status">{count ? `${count} matching sections` : "No tools found. Try a different term."}</div>}
          {GROUPS.map(group => {
            const sections = group.sections.filter(title => matches(title, group.title));
            if (!sections.length) return null;
            const opened = query ? !searchClosed.includes(group.title) : prefs.groups.includes(group.title);
            return <section className="sw-control-group" key={group.title}>
              <button type="button" className="sw-control-group-button" aria-expanded={opened} onClick={() => {
                if (query) setSearchClosed(old => toggle(old, group.title, opened));
                else setPrefs(old => ({ ...old, groups: toggle(old.groups, group.title, !opened) }));
              }}>
                <group.icon size={16} aria-hidden="true" /><span>{group.title}</span>
                {opened ? <ChevronDown size={15} aria-hidden="true" /> : <ChevronRight size={15} aria-hidden="true" />}
              </button>
              {opened && <div>{sections.map(title => {
                const child = byTitle.get(title) as ReactElement<SectionProps> | undefined;
                if (!child) return null;
                const expanded = query ? !searchClosed.includes(title) : prefs.sections.includes(title);
                return cloneElement(child, {
                  key: title, accent: false, expanded,
                  onExpandedChange: open => {
                    if (query) setSearchClosed(old => toggle(old, title, !open));
                    else setPrefs(old => ({ ...old, sections: toggle(old.sections, title, open) }));
                  },
                });
              })}</div>}
            </section>;
          })}
        </div>
      </div>
      <div className="sw-control-resize" role="separator" aria-label="Resize control panel" aria-orientation="vertical"
        aria-valuemin={MIN} aria-valuemax={MAX} aria-valuenow={prefs.width} tabIndex={0}
        title="Drag to resize, or use arrow keys"
        onPointerDown={event => { if (event.button !== 0) return; event.preventDefault(); event.currentTarget.setPointerCapture(event.pointerId); drag.current = { x: event.clientX, width: prefs.width }; }}
        onPointerMove={event => { if (drag.current) resize(drag.current.width + event.clientX - drag.current.x); }}
        onPointerUp={() => { drag.current = null; }} onLostPointerCapture={() => { drag.current = null; }}
        onKeyDown={event => {
          const values: Record<string, number> = { ArrowLeft: prefs.width - 20, ArrowRight: prefs.width + 20, Home: MIN, End: MAX };
          if (Object.hasOwn(values, event.key)) { event.preventDefault(); resize(values[event.key]); }
        }}
      />
    </aside>
  );
}
