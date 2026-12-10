import { useId, type ReactNode } from "react";

/** Integer input; shows its own error line. */
export function NumberField({ label, value, onChange, min, max, error, disabled, hint }: { label: string; value: number; onChange(v: number): void; min?: number; max?: number; error?: string | null; disabled?: boolean; hint?: string }) {
  const id = useId();
  return (
    <div>
      <label className="wf-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className="wf-input"
        type="number"
        inputMode="numeric"
        min={min}
        max={max}
        step={1}
        disabled={disabled}
        aria-invalid={!!error}
        value={Number.isFinite(value) ? String(value) : ""}
        onChange={(e) => onChange(e.target.value === "" ? Number.NaN : Math.trunc(Number(e.target.value)))}
      />
      {hint && !error && (
        <p className="wf-muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
          {hint}
        </p>
      )}
      {error && <p className="wf-error">{error}</p>}
    </div>
  );
}

export function TextField({ label, value, onChange, error, hint, placeholder, maxLength, disabled, mono, inputMode, autoComplete }: { label: string; value: string; onChange(v: string): void; error?: string | null; hint?: string; placeholder?: string; maxLength?: number; disabled?: boolean; mono?: boolean; inputMode?: "numeric" | "text"; autoComplete?: string }) {
  const id = useId();
  return (
    <div>
      <label className="wf-label" htmlFor={id}>
        {label}
      </label>
      <input
        id={id}
        className={`wf-input${mono ? " wf-mono" : ""}`}
        value={value}
        placeholder={placeholder}
        maxLength={maxLength}
        disabled={disabled}
        inputMode={inputMode}
        autoComplete={autoComplete}
        aria-invalid={!!error}
        autoCapitalize="off"
        autoCorrect="off"
        spellCheck={false}
        onChange={(e) => onChange(e.target.value)}
      />
      {hint && !error && (
        <p className="wf-muted" style={{ margin: "4px 0 0", fontSize: 13 }}>
          {hint}
        </p>
      )}
      {error && <p className="wf-error">{error}</p>}
    </div>
  );
}

export function SelectField<T extends string>({ label, value, options, onChange }: { label: string; value: T; options: { value: T; label: string; disabled?: boolean }[]; onChange(v: T): void }) {
  const id = useId();
  return (
    <div>
      <label className="wf-label" htmlFor={id}>
        {label}
      </label>
      <select id={id} className="wf-input" value={value} onChange={(e) => onChange(e.target.value as T)}>
        {options.map((o) => (
          <option key={o.value} value={o.value} disabled={o.disabled}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

export function FieldGrid({ children }: { children: ReactNode }) {
  return <div style={{ display: "grid", gap: 14, gridTemplateColumns: "repeat(auto-fit, minmax(140px, 1fr))" }}>{children}</div>;
}
