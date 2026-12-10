import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AdminApi } from "../../backend/types.js";
import { AdminError, ConfirmButton, Loading, useAdminData } from "./shared.js";

export function Feedback({ api }: { api: AdminApi }) {
  const { t, i18n } = useTranslation();
  const { data, loading, run, busy, error } = useAdminData(["admin", "feedback"], () => api.feedback());
  const [filter, setFilter] = useState<"open" | "done" | "all">("open");
  const items = (data ?? []).filter((f) => filter === "all" || (filter === "done") === f.done);
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <AdminError error={error} />
      <div style={{ display: "flex", gap: 6 }}>
        {(["open", "done", "all"] as const).map((f) => (
          <button key={f} type="button" className={`wf-btn${filter === f ? " wf-btn-primary" : ""}`} aria-pressed={filter === f} onClick={() => setFilter(f)}>
            {t(`command.filter_${f}`)}
          </button>
        ))}
      </div>
      {loading && <Loading />}
      {!loading && items.length === 0 && <p className="wf-muted">{t("command.noFeedback")}</p>}
      <ul aria-label={t("command.tab_feedback")} style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        {items.map((f) => (
          <li key={f.id} aria-label={f.text} className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 6, opacity: f.done ? 0.7 : 1 }}>
            <span className="wf-muted" style={{ fontSize: 13 }}>
              <span className="wf-tag">{t(`feedback.${f.kind}`)}</span> {f.userName ?? t("command.deletedUser")} · {f.page ?? "—"} · {new Date(f.createdAt).toLocaleString(i18n.language, { dateStyle: "short", timeStyle: "short" })}
            </span>
            <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{f.text}</p>
            <span style={{ display: "flex", gap: 4, justifyContent: "flex-end" }}>
              <button type="button" className="wf-btn" disabled={busy} onClick={() => run(() => api.setFeedbackDone(f.id, !f.done))}>
                {t(f.done ? "command.reopen" : "command.markDone")}
              </button>
              <ConfirmButton label={t("command.delete")} text={t("command.deleteFeedbackConfirm")} danger disabled={busy} onConfirm={() => run(() => api.deleteFeedback(f.id))} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
