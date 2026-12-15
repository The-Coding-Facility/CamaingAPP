import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ModeData } from "@warforge/modes";
import type { HostCommand, PlayerView } from "@warforge/engine";
import type { CampaignDetail } from "@warforge/shared";
import { Toggle } from "../components/Toggle.js";
import { Button } from "../components/Button.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { CopyButton } from "../components/CopyButton.js";
import { useLocalized } from "../state/localized.js";
import { PriceListSettings } from "./PriceListCard.js";

interface Props {
  detail: CampaignDetail;
  mode: ModeData | undefined;
  busy?: boolean;
  onArchive(): void;
  onDelete(): void;
  /** Host: change settings while the campaign runs. */
  onHostCommand?(cmd: HostCommand): void;
  /** Members of server campaigns: e-mail notifications on or off. */
  onEmail?(on: boolean): void;
  /** 0.12.0: the campaign's view (the price list). */
  view?: PlayerView | null;
}

const LIVE = ["inactiveHost", "randomEvents", "visibleBattles", "lockManualDice"] as const;

export function SettingsTab({ detail, mode, busy, onArchive, onDelete, onHostCommand, onEmail, view }: Props) {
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
          {row(t("neutrals.settings"), detail.settings.neutrals?.enabled ? t("neutrals.settingsValue", { pct: detail.settings.neutrals.chancePct }) : t("common.no"))}
          {row(t("wizard.victory"), `${t(`wizard.victory_${detail.settings.victory}`)}${detail.settings.victory === "domination" ? ` · ${detail.settings.dominationPct} %` : detail.settings.victory === "roundLimit" ? ` · ${t("campaign.round", { n: detail.settings.roundLimit })}` : ""}`)}
          {detail.createdAt && row(t("campaign.created"), new Date(detail.createdAt).toLocaleDateString())}
        </ul>
      </section>
      {detail.isHost && onHostCommand && detail.status === "active" && (
        <section className="wf-panel" aria-label={t("realm.settings.live")}>
          <h3 className="wf-kicker" style={{ margin: "0 0 6px" }}>{t("realm.settings.live")}</h3>
          {LIVE.map((k) => (
            <Toggle key={k} label={t(`wizard.${k}`)} hint={k === "inactiveHost" ? t("wizard.inactiveHostHint") : undefined} checked={!!detail.settings[k]} onChange={(v) => !busy && onHostCommand({ type: "updateSettings", patch: { [k]: v } })} />
          ))}
          <Toggle
            label={t("wizard.purchaseApproval")}
            hint={t("wizard.purchaseApprovalHint")}
            checked={!!detail.settings.purchaseApproval?.enabled}
            onChange={(v) => !busy && onHostCommand({ type: "updateSettings", patch: { purchaseApproval: { enabled: v, deputy: detail.settings.purchaseApproval?.deputy ?? null } } })}
          />
          {detail.settings.purchaseApproval?.enabled && (
            <label style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 6 }}>
              <span className="wf-label">{t("approvals.deputy")}</span>
              <select
                className="wf-input"
                value={detail.settings.purchaseApproval.deputy ?? ""}
                disabled={busy}
                onChange={(e) => onHostCommand({ type: "updateSettings", patch: { purchaseApproval: { enabled: true, deputy: e.target.value || null } } })}
              >
                <option value="">{t("approvals.noDeputy")}</option>
                {detail.members.map((m) => (
                  <option key={m.playerId} value={m.playerId}>
                    {m.displayName}
                  </option>
                ))}
              </select>
              <span className="wf-muted" style={{ fontSize: 12 }}>{t("approvals.deputyHint")}</span>
            </label>
          )}
        </section>
      )}
      {detail.isHost && onHostCommand && detail.status === "active" && view && <PriceListSettings view={view} busy={!!busy} onHostCommand={onHostCommand} />}
      {onEmail && detail.myPlayerId && (
        <section className="wf-panel">
          <Toggle label={t("realm.settings.email")} hint={t("realm.settings.emailHint")} checked={!!detail.emailNotifications} onChange={(v) => onEmail(v)} />
        </section>
      )}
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
