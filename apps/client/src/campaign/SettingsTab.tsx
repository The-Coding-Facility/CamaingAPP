import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ModeData } from "@warforge/modes";
import type { CampaignDetail } from "@warforge/shared";
import { Button } from "../components/Button.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { CopyButton } from "../components/CopyButton.js";
import { useLocalized } from "../state/localized.js";

export function SettingsTab({ detail, mode, onArchive, onDelete }: { detail: CampaignDetail; mode: ModeData | undefined; onArchive(): void; onDelete(): void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [confirm, setConfirm] = useState(false);
  const row = (k: string, v: string) => (
    <li className="wf-row" style={{ justifyContent: "space-between" }}>
      <span className="wf-muted">{k}</span>
      <span style={{ textAlign: "right" }}>{v}</span>
    </li>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <section className="wf-panel">
        <h3 className="wf-kicker" style={{ margin: "0 0 6px" }}>
          {t("campaign.info")}
        </h3>
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {row(t("campaign.mode"), `${loc(mode?.meta.name) || detail.modeId}${mode ? ` v${mode.meta.version}` : ""}`)}
          {row(t("campaign.status"), t(`status.${detail.status}`))}
          {row(t("common.round"), String(detail.round))}
          {row(t("campaign.players"), t("list.players", { joined: detail.joinedCount, total: detail.playerCount }))}
          {row(t("campaign.style"), t(`wizard.theme_${detail.settings.campaignTheme}`))}
          {row(t("wizard.apPerRound"), `${detail.settings.apPerRound} / ${detail.settings.maxAp}`)}
          {row(t("wizard.fogOfWar"), detail.settings.fogOfWar ? t("common.yes") : t("common.no"))}
          {row(t("wizard.lockManualDice"), detail.settings.lockManualDice ? t("common.yes") : t("common.no"))}
          {detail.createdAt && row(t("campaign.created"), new Date(detail.createdAt).toLocaleDateString())}
        </ul>
      </section>
      <section className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h3 className="wf-kicker" style={{ margin: 0 }}>
          {t("campaign.mapKey")}
        </h3>
        <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
          <code className="wf-mono" style={{ fontSize: 12, wordBreak: "break-all", flex: 1 }}>
            {detail.settings.mapKey}
          </code>
          <CopyButton text={detail.settings.mapKey} />
        </div>
      </section>
      {detail.isHost && (
        <section className="wf-panel" style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
          {detail.status !== "archived" && <Button onClick={onArchive}>{t("campaign.archive")}</Button>}
          <Button variant="ghost" style={{ color: "var(--wf-accent)" }} onClick={() => setConfirm(true)}>
            {t("campaign.delete")}
          </Button>
        </section>
      )}
      <ConfirmDialog
        open={confirm}
        title={t("list.deleteTitle")}
        text={t("list.deleteText", { name: detail.name })}
        confirmLabel={t("list.delete")}
        danger
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          onDelete();
        }}
      />
    </div>
  );
}
