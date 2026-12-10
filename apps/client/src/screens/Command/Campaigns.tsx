import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { AdminApi } from "../../backend/types.js";
import { AdminError, ConfirmButton, Loading, useAdminData } from "./shared.js";

export function Campaigns({ api }: { api: AdminApi }) {
  const { t } = useTranslation();
  const { data, loading, run, busy, error } = useAdminData(["admin", "campaigns"], () => api.campaigns());
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <AdminError error={error} />
      {loading && <Loading />}
      {data?.length === 0 && <p className="wf-muted">{t("command.noCampaigns")}</p>}
      <ul aria-label={t("command.tab_campaigns")} style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        {data?.map((c) => (
          <li key={c.id} aria-label={c.name} className="wf-panel" style={{ display: "flex", flexWrap: "wrap", gap: 8, alignItems: "center" }}>
            <span style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 180 }}>
              <strong>{c.name}</strong>
              <span className="wf-muted" style={{ fontSize: 13 }}>
                {t("command.hostedBy", { name: c.hostName })} · {t(`status.${c.status}`)} · {t("campaign.round", { n: c.round })} · {c.joinedCount}/{c.playerCount}
              </span>
            </span>
            <span style={{ display: "flex", gap: 4 }}>
              <Link className="wf-btn wf-btn-ghost" to={`/c/${c.id}`}>
                {t("command.open")}
              </Link>
              {c.status !== "archived" && <ConfirmButton label={t("command.archive")} text={t("command.archiveConfirm", { name: c.name })} disabled={busy} onConfirm={() => run(() => api.archiveCampaign(c.id))} />}
              <ConfirmButton label={t("command.delete")} text={t("command.deleteConfirm", { name: c.name })} danger disabled={busy} onConfirm={() => run(() => api.deleteCampaign(c.id))} />
            </span>
          </li>
        ))}
      </ul>
    </section>
  );
}
