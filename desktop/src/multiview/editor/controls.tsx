/** controls.tsx — the small form parts every panel of the Multi-View editor is made of. */

import { useId, useState, type ReactNode } from "react";
import { ChevronDown, ChevronUp } from "../../components/icons/NativeIcons";

export function Segmented<T extends string>({ label, value, options, onChange }: {
  label: string; value: T; options: Array<{ id: T; label: string; icon?: ReactNode }>; onChange: (id: T) => void;
}) {
  return (
    <div className="mve-segmented" role="group" aria-label={label}>
      {options.map((option) => (
        <button key={option.id} type="button" aria-pressed={value === option.id} aria-label={option.icon ? option.label : undefined} title={option.icon ? option.label : undefined} onClick={() => onChange(option.id)}>
          {option.icon ?? option.label}
        </button>
      ))}
    </div>
  );
}

export function Toggle({ label, icon, checked, onChange }: { label: string; icon?: ReactNode; checked: boolean; onChange: (checked: boolean) => void }) {
  return (
    <label className="mve-toggle">
      {icon}<span>{label}</span>
      <input type="checkbox" role="switch" checked={checked} onChange={(event) => onChange(event.target.checked)} />
      <i aria-hidden="true" />
    </label>
  );
}

/** A number typed in, or stepped with the arrows. Takes effect on Enter or when leaving the box. */
export function NumberBox({ label, value, onChange, min = -Infinity, max = Infinity, step = 1, suffix = "", hideLabel, disabled }: {
  label: string; value: number; onChange: (value: number) => void; min?: number; max?: number; step?: number; suffix?: string; hideLabel?: boolean; disabled?: boolean;
}) {
  const [typed, setTyped] = useState<string | null>(null);
  const digits = step < 1 ? 1 : 0;
  const set = (next: number) => { const fixed = Number(Math.min(max, Math.max(min, next)).toFixed(digits)); if (fixed !== value) onChange(fixed); };
  const finish = () => {
    const next = Number.parseFloat(typed ?? "");
    if (Number.isFinite(next)) set(next);
    setTyped(null);
  };
  return (
    <label className="mve-number">
      {!hideLabel && <span>{label}</span>}
      <span className="mve-number__box">
        <input
          type="text" inputMode="decimal" aria-label={label} disabled={disabled}
          value={typed ?? `${Number(value.toFixed(digits))}${suffix}`}
          onFocus={(event) => { setTyped(String(Number(value.toFixed(digits)))); const box = event.currentTarget; requestAnimationFrame(() => box.select()); }}
          onChange={(event) => setTyped(event.target.value)}
          onBlur={finish}
          onKeyDown={(event) => {
            if (event.key === "Enter") event.currentTarget.blur();
            const by = { ArrowUp: step, ArrowDown: -step }[event.key];
            if (by) { event.preventDefault(); set(value + by); setTyped(null); }
          }}
        />
        <span className="mve-number__steps" aria-hidden="true">
          <button type="button" tabIndex={-1} disabled={disabled} onClick={() => set(value + step)}><ChevronUp size={10} /></button>
          <button type="button" tabIndex={-1} disabled={disabled} onClick={() => set(value - step)}><ChevronDown size={10} /></button>
        </span>
      </span>
    </label>
  );
}

export function ColourBox({ label, value, onChange, showLabel }: { label: string; value: string; onChange: (value: string) => void; showLabel?: boolean }) {
  const [typed, setTyped] = useState<string | null>(null);
  const plain = /^#[0-9a-f]{6}$/i.test(value) ? value : "#ffffff";
  return (
    <div className="mve-colour">
      {showLabel && <span>{label}</span>}
      <span className="mve-colour__box">
        <input type="color" aria-label={label} value={plain} onChange={(event) => onChange(event.target.value)} />
        <input
          type="text" aria-label={`${label} (#)`} value={typed ?? value.toUpperCase()} maxLength={7} spellCheck={false}
          onChange={(event) => { setTyped(event.target.value); if (/^#[0-9a-f]{6}$/i.test(event.target.value)) onChange(event.target.value); }}
          onBlur={() => setTyped(null)}
        />
      </span>
    </div>
  );
}

export function Choice<T extends string>({ label, value, options, onChange, icon, hideLabel, row }: {
  label: string; value: T; options: Array<{ id: T; label: string }>; onChange: (id: T) => void; icon?: ReactNode; hideLabel?: boolean; row?: boolean;
}) {
  return (
    <label className={`mve-choice${row ? " mve-choice--row" : ""}`}>
      {!hideLabel && <span>{label}</span>}
      <span className={`mve-choice__box${icon ? " mve-choice__box--icon" : ""}`}>
        {icon}
        <select aria-label={label} value={value} onChange={(event) => onChange(event.target.value as T)}>
          {options.map((option) => <option key={option.id} value={option.id}>{option.label}</option>)}
        </select>
      </span>
    </label>
  );
}

export function Slider({ label, value, min, max, step = 1, suffix = "", onChange }: {
  label: string; value: number; min: number; max: number; step?: number; suffix?: string; onChange: (value: number) => void;
}) {
  return (
    <label className="mve-slider">
      <span>{label}<b>{value}{suffix}</b></span>
      <input type="range" min={min} max={max} step={step} value={value} onChange={(event) => onChange(Number(event.target.value))} />
    </label>
  );
}

export function Section({ title, children, folded, aside }: { title: string; children: ReactNode; folded?: boolean; aside?: ReactNode }) {
  const [open, setOpen] = useState(!folded);
  const id = useId();
  return (
    <section className="mve-section">
      {folded === undefined
        ? <h3>{title}{aside}</h3>
        : <h3><button type="button" aria-expanded={open} aria-controls={id} onClick={() => setOpen(!open)}>{title}{open ? <ChevronUp size={16} /> : <ChevronDown size={16} />}</button></h3>}
      {open && <div id={id} className="mve-section__body">{children}</div>}
    </section>
  );
}

export function IconButton({ label, icon, onClick, disabled, pressed, text }: { label: string; icon: ReactNode; onClick: () => void; disabled?: boolean; pressed?: boolean; text?: boolean }) {
  return (
    <button type="button" className={`mve-icon${text ? " mve-icon--text" : ""}`} aria-label={label} title={label} aria-pressed={pressed} disabled={disabled} onClick={onClick}>
      {icon}{text && <span>{label}</span>}
    </button>
  );
}
