import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { AdminApi } from "../../backend/types.js";
import { AdminError, ConfirmButton, Loading, useAdminData } from "./shared.js";

export function Users({ api, meId }: { api: AdminApi; meId: string }) {
  const { t } = useTranslation();
  const { data, loading, run, busy, error } = useAdminData(["admin", "users"], () => api.users());
  const [query, setQuery] = useState("");
  const q = query.trim().toLowerCase();
  const users = (data ?? []).filter((u) => !q || u.displayName.toLowerCase().includes(q) || u.email.toLowerCase().includes(q));
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <AdminError error={error} />
      <input type="search" className="wf-input" aria-label={t("command.searchUsers")} placeholder={t("command.searchUsers")} value={query} onChange={(e) => setQuery(e.target.value)} />
      {loading && <Loading />}
      <ul aria-label={t("command.tab_users")} style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        {users.map((u) => (
          <li key={u.id} aria-label={u.displayName} className="wf-panel" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 180 }}>
              <strong>
                {u.displayName} {u.role === "admin" && <span className="wf-kicker">{t("command.admin")}</span>} {u.banned && <span className="wf-tag">{t("command.banned")}</span>}
              </strong>
              <span className="wf-muted" style={{ fontSize: 13 }}>
                {u.email} · {t("command.campaignCount", { count: u.campaigns })}
              </span>
            </span>
            {u.id !== meId && (
              <span style={{ display: "flex", gap: 4 }}>
                {u.banned ? (
                  <button type="button" className="wf-btn wf-btn-ghost" disabled={busy} onClick={() => run(() => api.unban(u.id))}>
                    {t("command.unban")}
                  </button>
                ) : (
                  <ConfirmButton label={t("command.ban")} text={t("command.banConfirm", { name: u.displayName })} danger disabled={busy} onConfirm={() => run(() => api.ban(u.id))} />
                )}
                <ConfirmButton label={t("command.kick")} text={t("command.kickConfirm", { name: u.displayName })} disabled={busy} onConfirm={() => run(() => api.kick(u.id))} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </section>
  );
}
