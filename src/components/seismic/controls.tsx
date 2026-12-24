import { useId, useState, type ReactNode } from "react";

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
      <button type="button" aria-expanded={open}
        className="sw-section-header"
        style={accent ? { margin: 0, color: "var(--sw-accent)" } : { margin: 0 }}
        onClick={() => setOpen((o) => !o)}
      >
        <span>{title}</span>
        <span>{open ? "−" : "+"}</span>
      </button>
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
      <div
        role="switch"
        tabIndex={0}
        aria-label={label}
        aria-checked={value}
        className={`sw-toggle${value ? " on" : ""}`}
        onClick={() => onChange(!value)}
        onKeyDown={(e) => {
          if (e.key === "Enter" || e.key === " ") {
            e.preventDefault();
            onChange(!value);
          }
        }}
      />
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
  const id = useId();
  return (
    <div style={{ opacity: disabled ? 0.4 : 1 }}>
      <div className="sw-label">
        <label htmlFor={id}>{label}</label>
        <span className="sw-mono">
          {value}
          {unit}
        </span>
      </div>
      <input
        id={id}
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
    <div role="radiogroup">
      {options.map((o) => (
        <div
          key={o.value}
          role="radio"
          tabIndex={0}
          aria-label={o.label}
          aria-checked={value === o.value}
          className="sw-radio-row"
          onClick={() => onChange(o.value)}
          onKeyDown={(e) => {
            if (e.key === "Enter" || e.key === " ") {
              e.preventDefault();
              onChange(o.value);
            }
          }}
        >
          <span className={`sw-radio-dot${value === o.value ? " on" : ""}`} />
          <span>{o.label}</span>
        </div>
      ))}
    </div>
  );
}

export function Select({
  label,
  value,
  options,
  onChange,
}: {
  label?: string;
  value: string;
  options: (string | { value: string; label: string })[];
  onChange: (v: string) => void;
}) {
  const norm = options.map((o) => (typeof o === "string" ? { value: o, label: o } : o));
  const id = useId();
  return (
    <div>
      {label && (
        <label className="sw-label" htmlFor={id} style={{ display: "block" }}>
          {label}
        </label>
      )}
      <select
        id={id}
        className="sw-input"
        style={{ width: "100%" }}
        aria-label={label}
        value={value}
        onChange={(e) => onChange(e.target.value)}
      >
        {norm.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function ScaleField({
  label,
  value,
  min,
  max,
  step = 0.1,
  onChange,
}: {
  label: string;
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  const clamp = (v: number) => Math.min(max, Math.max(min, v));
  const id = useId();
  return (
    <div>
      <div className="sw-label">
        <label htmlFor={id}>{label}</label>
        <span className="sw-mono">{value.toFixed(1)}×</span>
      </div>
      <div style={{ display: "flex", gap: 6, alignItems: "center" }}>
        <input
          id={id}
          type="range"
          className="sw-range"
          style={{ flex: 1 }}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(Number(e.target.value))}
        />
        <input
          type="number"
          className="sw-input"
          aria-label={`${label} (numeric value)`}
          style={{ width: 60 }}
          min={min}
          max={max}
          step={step}
          value={value}
          onChange={(e) => onChange(clamp(Number(e.target.value)))}
        />
      </div>
    </div>
  );
}

export function NumberField({
  label,
  value,
  placeholder,
  min = 0,
  step = 1,
  onChange,
}: {
  label: string;
  value: number;
  placeholder?: string;
  min?: number;
  step?: number;
  onChange: (v: number) => void;
}) {
  const id = useId();
  return (
    <div>
      <div className="sw-label"><label htmlFor={id}>{label}</label></div>
      <input
        id={id}
        type="number"
        className="sw-input"
        style={{ width: "100%" }}
        min={min}
        step={step}
        placeholder={placeholder}
        value={value === 0 ? "" : value}
        onChange={(e) => onChange(e.target.value === "" ? 0 : Math.max(min, Number(e.target.value)))}
      />
    </div>
  );
}