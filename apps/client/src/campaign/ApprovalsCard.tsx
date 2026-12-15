import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { ApprovalDecision, ApprovalView, Command, HostCommand, PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { useLocalized } from "../state/localized.js";
import { goldWord } from "./economy-text.js";
import { unitTypeName } from "./military-text.js";

interface Props {
  view: PlayerView;
  mode: ModeData;
  busy: boolean;
  onCommand(cmd: Command): void;
  onHostCommand?(cmd: HostCommand): void;
}

/**
 * 0.12.0: purchases waiting for approval — the host and the deputy decide (approve, reject, correct the price);
 * the buyer sees that it waits. Nothing is shown when there is nothing to show.
 */
export function ApprovalsCard({ view, mode, busy, onCommand, onHostCommand }: Props) {
  const { t } = useTranslation();
  if (view.approvals.length === 0) return null;
  const decide = (r: ApprovalView, decision: ApprovalDecision, price?: number) => {
    const cmd = { type: "decideApproval" as const, requestId: r.id, decision, ...(price !== undefined ? { price } : {}) };
    if (view.isHost) onHostCommand?.(cmd);
    else onCommand(cmd);
  };
  return (
    <section className="wf-panel" aria-label={t("approvals.title")} style={{ gridColumn: "1 / -1", display: "flex", flexDirection: "column", gap: 8, borderColor: "var(--wf-warn)" }}>
      <h3 className="wf-kicker" style={{ margin: 0 }}>{t("approvals.title")}</h3>
      {view.approvals.map((r) => (
        <Request key={r.id} r={r} view={view} mode={mode} busy={busy} onDecide={(d, p) => decide(r, d, p)} />
      ))}
    </section>
  );
}

function Request({ r, view, mode, busy, onDecide }: { r: ApprovalView; view: PlayerView; mode: ModeData; busy: boolean; onDecide(d: ApprovalDecision, price?: number): void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [price, setPrice] = useState(String(r.price));
  const who = view.players.find((p) => p.id === r.playerId)?.name ?? "?";
  const name = r.soldier?.name ?? "?";
  const gold = goldWord(mode, loc) ?? t("approvals.gold");
  const parts = [
    t(r.kind === "recruit" ? "approvals.recruit" : "approvals.upgrade"),
    r.soldier ? unitTypeName(mode, loc, r.soldier.typeId) : "",
    r.soldier && r.soldier.kind === "unit" ? t("army.modelCount", { count: r.soldier.models }) : "",
    `${r.price} ${gold}`,
  ].filter(Boolean);
  const value = Number.parseInt(price, 10);
  return (
    <div role="group" aria-label={`${who} · ${name}`} style={{ display: "flex", flexDirection: "column", gap: 6, paddingTop: 6, borderTop: "1px solid var(--wf-line-soft)" }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <strong>
          {who} · {name}
        </strong>
        <span className="wf-muted" style={{ fontSize: 13 }}>
          {parts.join(" · ")}
        </span>
      </div>
      {r.change && (r.change.points > 0 || r.change.equipment.length > 0) && (
        <span className="wf-muted" style={{ fontSize: 12 }}>
          {[r.change.points > 0 ? t("approvals.morePoints", { n: r.change.points }) : "", ...r.change.equipment.map((g) => g.name)].filter(Boolean).join(" · ")}
        </span>
      )}
      {r.canDecide ? (
        <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <Button variant="primary" disabled={busy} onClick={() => onDecide("approve")}>
            {t("approvals.approve")}
          </Button>
          <Button variant="ghost" disabled={busy} onClick={() => onDecide("reject")}>
            {t("approvals.reject")}
          </Button>
          <label style={{ display: "flex", alignItems: "center", gap: 6, fontSize: 13 }}>
            <span>{t("approvals.correct")}</span>
            <input className="wf-input" type="number" min={0} inputMode="numeric" style={{ width: 90 }} value={price} onChange={(e) => setPrice(e.target.value)} />
          </label>
          <Button disabled={busy || !Number.isInteger(value) || value < 0} onClick={() => onDecide("correct", value)}>
            {t("approvals.setPrice")}
          </Button>
        </div>
      ) : (
        <span style={{ fontSize: 13, color: "var(--wf-warn)" }}>{t("approvals.waiting")}</span>
      )}
    </div>
  );
}
