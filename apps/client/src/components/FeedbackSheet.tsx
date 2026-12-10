import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useBackend } from "../backend/context.js";
import { errorText } from "../state/session.js";
import { Button } from "./Button.js";
import { ErrorBanner } from "./ErrorBanner.js";
import { Sheet } from "./Sheet.js";

type Kind = "bug" | "idea";

/** "Ideas & bugs": a short message to the admins, with the page it was sent from. Server only. */
export function FeedbackButton({ page }: { page: string }) {
  const { t } = useTranslation();
  const backend = useBackend();
  const [open, setOpen] = useState(false);
  if (backend.kind !== "remote") return null;
  return (
    <>
      <button type="button" className="wf-btn wf-seal" aria-label={t("feedback.open")} title={t("feedback.open")} onClick={() => setOpen(true)}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
          <path d="M21 12a8 8 0 0 1-11.6 7.1L4 20l1-4.6A8 8 0 1 1 21 12Z" />
          <path d="M12 8v4M12 15.5v.01" />
        </svg>
      </button>
      <FeedbackSheet open={open} page={page} onClose={() => setOpen(false)} />
    </>
  );
}

export function FeedbackSheet({ open, page, onClose }: { open: boolean; page: string; onClose(): void }) {
  const { t } = useTranslation();
  const backend = useBackend();
  const [kind, setKind] = useState<Kind>("bug");
  const [text, setText] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const close = () => {
    setSent(false);
    setError(null);
    onClose();
  };
  const send = async () => {
    setBusy(true);
    setError(null);
    try {
      await backend.sendFeedback({ kind, text: text.trim(), page });
      setSent(true);
      setText("");
    } catch (e) {
      setError(errorText(e, t));
    } finally {
      setBusy(false);
    }
  };
  return (
    <Sheet open={open} title={t("feedback.title")} onClose={close}>
      {sent ? (
        <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
          <p style={{ margin: 0 }}>{t("feedback.thanks")}</p>
          <Button onClick={close}>{t("common.close")}</Button>
        </div>
      ) : (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <div role="radiogroup" aria-label={t("feedback.kind")} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
            {(["bug", "idea"] as const).map((k) => (
              <label key={k} className="wf-panel" style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", outline: kind === k ? "2px solid var(--wf-accent)" : undefined }}>
                <input type="radio" name="feedback-kind" aria-label={t(`feedback.${k}`)} checked={kind === k} onChange={() => setKind(k)} style={{ accentColor: "var(--wf-accent)" }} />
                <span style={{ display: "flex", flexDirection: "column" }}>
                  <strong>{t(`feedback.${k}`)}</strong>
                  <span className="wf-muted" style={{ fontSize: 13 }}>{t(`feedback.${k}Hint`)}</span>
                </span>
              </label>
            ))}
          </div>
          <label className="wf-label" htmlFor="feedback-text">
            {t("feedback.message")}
          </label>
          <textarea id="feedback-text" className="wf-input" rows={5} maxLength={2000} value={text} onChange={(e) => setText(e.target.value)} />
          <ErrorBanner message={error} />
          <Button variant="primary" disabled={busy || !text.trim()} onClick={() => void send()}>
            {t("feedback.send")}
          </Button>
        </div>
      )}
    </Sheet>
  );
}
