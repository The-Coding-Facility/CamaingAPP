import { useId, useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "../components/Button.js";
import { ErrorBanner } from "../components/ErrorBanner.js";

interface Props {
  /** The player whose turn it is; null for the host. */
  name: string | null;
  color?: string;
  needsPin: boolean;
  /** Resolves true when the PIN is right (always true without a PIN). */
  onUnlock(pin: string): Promise<boolean>;
}

/**
 * Pass & Play: covers the whole screen between two turns, so the next player does not see the last one's realm.
 * The next player confirms who they are (and types their PIN, when they set one).
 */
export function HandOver({ name, color, needsPin, onUnlock }: Props) {
  const { t } = useTranslation();
  const titleId = useId();
  const pinId = useId();
  const [pin, setPin] = useState("");
  const [wrong, setWrong] = useState(false);
  const [busy, setBusy] = useState(false);
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setWrong(false);
    try {
      if (await onUnlock(pin)) return;
      setWrong(true);
      setPin("");
    } finally {
      setBusy(false);
    }
  };
  return (
    <main className="wf-page" style={{ display: "grid", placeItems: "center", minHeight: "100dvh" }}>
      <form role="dialog" aria-modal="true" aria-labelledby={titleId} className="wf-panel wf-enter" onSubmit={submit} style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 16, padding: 28, maxWidth: 420, width: "100%", textAlign: "center" }}>
        <span aria-hidden="true" style={{ width: 64, height: 64, borderRadius: "50%", background: color ?? "var(--wf-accent)", boxShadow: "0 0 0 4px var(--wf-surface), 0 0 0 6px var(--wf-line)" }} />
        <p className="wf-kicker" style={{ margin: 0 }}>
          {t("pass.kicker")}
        </p>
        <h1 id={titleId} className="wf-title" style={{ fontSize: 24 }}>
          {name ? t("pass.handTo", { name }) : t("pass.handToHost")}
        </h1>
        <p className="wf-muted" style={{ margin: 0 }}>
          {t("pass.hint")}
        </p>
        {needsPin && (
          <div style={{ display: "flex", flexDirection: "column", gap: 4, width: "100%" }}>
            <label className="wf-label" htmlFor={pinId}>
              {t("pass.pin")}
            </label>
            <input id={pinId} className="wf-input wf-mono" type="password" inputMode="numeric" autoComplete="off" maxLength={4} value={pin} onChange={(e) => setPin(e.target.value.replace(/\D/g, "").slice(0, 4))} style={{ fontSize: 26, letterSpacing: ".5em", textAlign: "center" }} />
          </div>
        )}
        <ErrorBanner message={wrong ? t("pass.wrongPin") : null} />
        <Button type="submit" variant="primary" block disabled={busy || (needsPin && pin.length !== 4)}>
          {name ? t("pass.iAm", { name }) : t("pass.iAmHost")}
        </Button>
      </form>
    </main>
  );
}
