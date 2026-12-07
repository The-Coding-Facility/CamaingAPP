import { useId } from "react";

interface Props {
  label: string;
  hint?: string;
  checked: boolean;
  onChange(value: boolean): void;
}

/** Accessible on/off switch. */
export function Toggle({ label, hint, checked, onChange }: Props) {
  const id = useId();
  return (
    <div className="wf-row" style={{ justifyContent: "space-between" }}>
      <label htmlFor={id} style={{ display: "flex", flexDirection: "column", gap: 2, cursor: "pointer", flex: 1 }}>
        <span>{label}</span>
        {hint && <span className="wf-muted" style={{ fontSize: 13 }}>{hint}</span>}
      </label>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        style={{
          position: "relative",
          flex: "none",
          width: 52,
          height: 30,
          borderRadius: 15,
          border: "1px solid var(--wf-line)",
          background: checked ? "var(--wf-accent)" : "transparent",
          cursor: "pointer",
          transition: "background .2s",
        }}
      >
        <span
          aria-hidden="true"
          style={{
            position: "absolute",
            top: 3,
            left: checked ? 25 : 3,
            width: 22,
            height: 22,
            borderRadius: "50%",
            background: checked ? "var(--wf-accent-ink)" : "var(--wf-text-3)",
            transition: "left .2s",
          }}
        />
      </button>
    </div>
  );
}
