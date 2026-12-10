import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { CampaignSummary } from "@warforge/shared";
import { useBackend } from "../backend/context.js";
import { Button } from "../components/Button.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { ErrorBanner } from "../components/ErrorBanner.js";
import { ChevronIcon } from "../components/Icons.js";
import { ScreenHeader } from "../components/ScreenHeader.js";
import { useLocalized } from "../state/localized.js";
import { errorText } from "../state/session.js";
import { TutorialCard, TutorialHelp } from "../components/Tutorial.js";
import { useTutorial } from "../state/tutorials.js";

function Stat({ label, value }: { label: string; value: number }) {
  return (
    <div className="wf-panel" style={{ textAlign: "center", padding: "10px 8px" }}>
      <div className="wf-title" style={{ fontSize: 26 }}>
        {value}
      </div>
      <div className="wf-kicker" style={{ fontSize: 10 }}>
        {label}
      </div>
    </div>
  );
}

function Row({ c, onArchive, onDelete, modeName }: { c: CampaignSummary; modeName: string; onArchive(): void; onDelete(): void }) {
  const { t } = useTranslation();
  return (
    <li className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 8, listStyle: "none" }}>
      <Link to={`/c/${c.id}`} style={{ display: "flex", alignItems: "center", gap: 10, color: "var(--wf-text)" }}>
        <span style={{ display: "flex", flexDirection: "column", flex: 1, minWidth: 0 }}>
          <strong style={{ fontFamily: "var(--wf-font-display)", fontSize: 18, overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{c.name}</strong>
          <span className="wf-muted" style={{ fontSize: 13 }}>
            {modeName} · {t(`status.${c.status}`)} · {t("common.round")} {c.round} · {t("list.players", { joined: c.joinedCount, total: c.playerCount })}
          </span>
        </span>
        {c.isHost && <span className="wf-badge">{t("list.host")}</span>}
        <ChevronIcon />
      </Link>
      {c.isHost && (
        <div style={{ display: "flex", gap: 8, justifyContent: "flex-end" }}>
          {c.status !== "archived" && (
            <Button variant="ghost" onClick={onArchive} style={{ minHeight: 40 }}>
              {t("list.archive")}
            </Button>
          )}
          <Button variant="ghost" onClick={onDelete} style={{ minHeight: 40, color: "var(--wf-accent)" }}>
            {t("list.delete")}
          </Button>
        </div>
      )}
    </li>
  );
}

export function CampaignList() {
  const { t } = useTranslation();
  const tip = useTutorial("campaigns");
  const backend = useBackend();
  const loc = useLocalized();
  const qc = useQueryClient();
  const q = useQuery({ queryKey: ["campaigns", backend.kind], queryFn: () => backend.listCampaigns() });
  const modes = useQuery({ queryKey: ["modes", backend.kind], queryFn: () => backend.listModes() });
  const [toDelete, setToDelete] = useState<CampaignSummary | null>(null);
  const refresh = () => qc.invalidateQueries({ queryKey: ["campaigns"] });
  const archive = useMutation({ mutationFn: (id: string) => backend.archiveCampaign(id), onSettled: refresh });
  const remove = useMutation({ mutationFn: (id: string) => backend.deleteCampaign(id), onSettled: refresh });

  const hosted = q.data?.hosted ?? [];
  const joined = q.data?.joined ?? [];
  const all = [...hosted, ...joined];
  const modeName = (id: string) => loc(modes.data?.find((m) => m.id === id)?.name) || id;
  const err = archive.error ?? remove.error ?? q.error;

  return (
    <main className="wf-page">
      <ScreenHeader
        title={t("list.title")}
        right={
          <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <TutorialHelp tip={tip} />
            <Link to="/new" className="wf-btn wf-btn-primary" style={{ minHeight: 40 }}>
              +
            </Link>
          </div>
        }
      />
      <TutorialCard tip={tip} />
      <div style={{ display: "grid", gridTemplateColumns: "repeat(3, 1fr)", gap: 10, marginBottom: 18 }}>
        <Stat label={t("list.active")} value={all.filter((c) => c.status === "active" || c.status === "setup").length} />
        <Stat label={t("list.archived")} value={all.filter((c) => c.status === "archived").length} />
        <Stat label={t("list.total")} value={all.length} />
      </div>
      <ErrorBanner message={err ? errorText(err, t) : null} />
      {q.isSuccess && all.length === 0 && (
        <div className="wf-panel" style={{ textAlign: "center", display: "flex", flexDirection: "column", gap: 10 }}>
          <p className="wf-muted" style={{ margin: 0 }}>
            {t("list.empty")}
          </p>
          <Link to="/new" className="wf-btn wf-btn-primary">
            {t("list.newCampaign")}
          </Link>
          {backend.kind === "remote" && (
            <Link to="/join" className="wf-btn">
              {t("list.join")}
            </Link>
          )}
        </div>
      )}
      {[
        { title: t("list.hosted"), items: hosted },
        { title: t("list.joined"), items: joined },
      ].map(
        (sec) =>
          sec.items.length > 0 && (
            <section key={sec.title} style={{ marginBottom: 18 }}>
              <h2 className="wf-kicker" style={{ margin: "0 0 8px" }}>
                {sec.title}
              </h2>
              <ul style={{ display: "flex", flexDirection: "column", gap: 10, padding: 0, margin: 0 }}>
                {sec.items.map((c) => (
                  <Row key={c.id} c={c} modeName={modeName(c.modeId)} onArchive={() => archive.mutate(c.id)} onDelete={() => setToDelete(c)} />
                ))}
              </ul>
            </section>
          ),
      )}
      <ConfirmDialog
        open={!!toDelete}
        title={t("list.deleteTitle")}
        text={t("list.deleteText", { name: toDelete?.name ?? "" })}
        confirmLabel={t("list.delete")}
        danger
        onCancel={() => setToDelete(null)}
        onConfirm={() => {
          if (toDelete) remove.mutate(toDelete.id);
          setToDelete(null);
        }}
      />
    </main>
  );
}
