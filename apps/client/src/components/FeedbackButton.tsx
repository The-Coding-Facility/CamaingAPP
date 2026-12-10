import { useState } from "react";
import { useTranslation } from "react-i18next";
import { useBackend } from "../backend/context.js";
import { FeedbackSheet } from "./FeedbackSheet.js";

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

