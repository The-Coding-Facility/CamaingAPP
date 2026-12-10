import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { HostCommand, PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { CampaignDetail } from "@warforge/shared";
import { Button } from "../components/Button.js";
import { CopyButton } from "../components/CopyButton.js";
import { ErrorBanner } from "../components/ErrorBanner.js";
import { friendsKey } from "../components/SocialPanel.js";
import { useBackend } from "../backend/context.js";
import { useLocalized } from "../state/localized.js";
import { errorText } from "../state/session.js";
import { HostTools } from "./HostTools.js";

interface Props {
  detail: CampaignDetail;
  view: PlayerView | undefined;
  mode: ModeData | undefined;
  busy: boolean;
  error: string | null;
  onStart(): void;
  onHostCommand?(cmd: HostCommand): void;
}

/** Host: invite code, members and the Start button while the campaign is in setup. */
export function PlayersTab({ detail, view, mode, busy, error, onStart, onHostCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const ready = new Map(view?.players.map((p) => [p.id, p]) ?? []);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {detail.inviteCode && (
        <section className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h3 className="wf-kicker" style={{ margin: 0 }}>
            {t("campaign.inviteCode")}
          </h3>
          <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
            <code className="wf-mono" style={{ flex: 1, fontSize: 26, letterSpacing: ".2em" }}>
              {detail.inviteCode}
            </code>
            <CopyButton text={detail.inviteCode} />
          </div>
          {detail.status === "setup" && (
            <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>
              {t("campaign.joinAsPlayer")}
            </p>
          )}
        </section>
      )}
      <section className="wf-panel">
        <h3 className="wf-kicker" style={{ margin: "0 0 6px" }}>
          {t("campaign.members")} · {t("list.players", { joined: detail.members.length, total: detail.playerCount })}
        </h3>
        {detail.members.length === 0 && <p className="wf-muted">{t("campaign.noMembers")}</p>}
        <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
          {detail.members.map((m) => {
            const p = ready.get(m.playerId);
            return (
              <li key={m.playerId} className="wf-row">
                <span aria-hidden="true" style={{ width: 14, height: 14, borderRadius: "50%", background: m.color, flex: "none" }} />
                <span style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                  <strong>{m.displayName}</strong>
                  <span className="wf-muted" style={{ fontSize: 13 }}>
                    {loc(mode?.factions[m.factionId]?.name) || m.factionId}
                  </span>
                </span>
                {p && (
                  <span className="wf-mono" style={{ fontSize: 12, color: p.eliminated ? "var(--wf-text-3)" : p.ready ? "var(--wf-good)" : "var(--wf-warn)" }}>
                    {p.eliminated ? t("campaign.eliminated") : p.ready ? t("campaign.ready") : t("campaign.waiting")}
                  </span>
                )}
              </li>
            );
          })}
        </ul>
      </section>
      {detail.isHost && view?.isHost && mode && onHostCommand && detail.status !== "setup" && <HostTools view={view} mode={mode} busy={busy} onHostCommand={onHostCommand} />}
      {detail.status === "setup" && detail.isHost && <InviteFriends detail={detail} />}
      {detail.status === "setup" && detail.isHost && (
        <section className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <p className="wf-muted" style={{ margin: 0, fontSize: 14 }}>
            {t("campaign.startHint")}
          </p>
          <Button variant="primary" disabled={busy || detail.members.length === 0} onClick={onStart}>
            {t("campaign.startCampaign")}
          </Button>
          <ErrorBanner message={error} />
        </section>
      )}
    </div>
  );
}

/** Host, server campaigns in setup: invite friends; they see the invitation in their main menu. */
function InviteFriends({ detail }: { detail: CampaignDetail }) {
  const { t } = useTranslation();
  const backend = useBackend();
  const remote = backend.kind === "remote";
  const friends = useQuery({ queryKey: friendsKey(backend.kind), queryFn: () => backend.friends(), enabled: remote });
  const [invited, setInvited] = useState<string[]>([]);
  const [error, setError] = useState<string | null>(null);
  if (!remote) return null;
  const members = new Set(detail.members.map((m) => m.userId));
  const open = (friends.data ?? []).filter((f) => !members.has(f.id));
  const invite = async (userId: string) => {
    setError(null);
    try {
      await backend.inviteFriend(detail.id, userId);
      setInvited((list) => [...list, userId]);
    } catch (e) {
      setError(errorText(e, t));
    }
  };
  return (
    <section aria-label={t("social.inviteTitle")} className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <h3 className="wf-kicker" style={{ margin: 0 }}>
        {t("social.inviteTitle")}
      </h3>
      {friends.data && open.length === 0 && (
        <p className="wf-muted" style={{ margin: 0, fontSize: 14 }}>
          {t("social.noFriendsToInvite")}
        </p>
      )}
      <ul style={{ listStyle: "none", padding: 0, margin: 0 }}>
        {open.map((f) => (
          <li key={f.id} className="wf-row" aria-label={f.displayName}>
            <strong style={{ flex: 1 }}>{f.displayName}</strong>
            {invited.includes(f.id) ? (
              <span className="wf-mono" style={{ fontSize: 13, color: "var(--wf-good)" }}>
                {t("social.invited")}
              </span>
            ) : (
              <Button onClick={() => void invite(f.id)}>{t("social.invite")}</Button>
            )}
          </li>
        ))}
      </ul>
      <ErrorBanner message={error} />
    </section>
  );
}
