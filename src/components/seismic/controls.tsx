import { useState, type ReactNode } from "react";

export function Section({
  title,
  children,
  defaultOpen = true,
  accent,
}: {
  title: string;
  children: ReactNode;
  defaultOpen?: boolean;
  accent?: boolean;
}) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <div>
      <div
        className="sw-section-header"
        style={accent ? { color: "var(--sw-accent)" } : undefined}
        onClick={() => setOpen((o) => !o)}
      >
        <span>{title}</span>
        <span>{open ? "−" : "+"}</span>
      </div>
      {open && <div style={{ padding: "10px 12px", display: "flex", flexDirection: "column", gap: 12 }}>{children}</div>}
    </div>
  );
}

export function Toggle({
  label,
  value,
  onChange,
}: {
  label: string;
  value: boolean;
  onChange: (v: boolean) => void;
}) {
  return (
    <div style={{ display: "flex", justifyContent: "space-between", alignItems: "center" }}>
      <span style={{ fontSize: 12 }}>{label}</span>
      <div className={`sw-toggle${value ? " on" : ""}`} onClick={() => onChange(!value)} />
    </div>
  );
}

export function Slider({
  label,
  value,
  min,
  max,
  step = 1,
  unit = "",
  onChange,
  disabled,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  unit?: string;
  onChange: (v: number) => void;
  disabled?: boolean;
}) {
  return (
    <div style={{ opacity: disabled ? 0.4 : 1 }}>
      <div className="sw-label">
        <span>{label}</span>
        <span className="sw-mono">
          {value}
          {unit}
        </span>
      </div>
      <input
        type="range"
        className="sw-range"
        min={min}
        max={max}
        step={step}
        value={value}
        disabled={disabled}
        onChange={(e) => onChange(Number(e.target.value))}
      />
    </div>
  );
}

export function Radio<T extends string>({
  options,
  value,
  onChange,
}: {
  options: { value: T; label: string }[];
  value: T;
  onChange: (v: T) => void;
}) {
  return (
    <div>
      {options.map((o) => (
        <div key={o.value} className="sw-radio-row" onClick={() => onChange(o.value)}>
          <span className={`sw-radio-dot${value === o.value ? " on" : ""}`} />
          <span>{o.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Select({
  value,
  options,
  onChange,
}: {
  value: string;
  options: (string | { value: string; label: string })[];
  onChange: (v: string) => void;
}) {
  const norm = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  return (
    <select className="sw-input" value={value} onChange={(e) => onChange(e.target.value)}>
      {norm.map((o) => (
        <option key={o.value} value={o.value}>
          {o.label}
        </option>
      ))}
    </select>
  );
}