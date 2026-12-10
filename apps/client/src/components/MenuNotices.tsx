import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import type { ContentDto } from "@warforge/shared";
import { useBackend } from "../backend/context.js";
import { useSettings } from "../state/settings.js";
import { useText2 } from "../state/text2.js";
import { useWelcome } from "../state/welcome.js";
import { Button } from "./Button.js";
import { Sheet } from "./Sheet.js";

/** Field Manual, tutorials, announcements and version text from the server (built-in defaults in Test mode). */
export function useContent(): ContentDto | undefined {
  const backend = useBackend();
  return useQuery({ queryKey: ["content", backend.kind], queryFn: () => backend.getContent(), staleTime: 60_000 }).data;
}

/** The admin's announcements; closed ones stay closed on this device. */
export function Announcements() {
  const { t } = useTranslation();
  const tx = useText2();
  const content = useContent();
  const dismissed = useSettings((s) => s.dismissedAnnouncements);
  const shown = (content?.announcements ?? []).filter((a) => !dismissed.includes(a.id));
  if (shown.length === 0) return null;
  const dismiss = (id: string) => {
    // Keep only ids that still exist, so the list cannot grow forever.
    const live = new Set(content?.announcements.map((a) => a.id));
    useSettings.getState().set({ dismissedAnnouncements: [...dismissed.filter((d) => live.has(d)), id] });
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
      {shown.map((a) => (
        <div key={a.id} role="status" aria-label={t("menu.announcement")} className="wf-panel wf-enter" style={{ display: "flex", alignItems: "flex-start", gap: 10, borderLeft: "3px solid var(--wf-accent)" }}>
          <span aria-hidden="true" style={{ color: "var(--wf-accent)", fontWeight: 700 }}>!</span>
          <p style={{ margin: 0, flex: 1, whiteSpace: "pre-wrap" }}>{tx(a.text)}</p>
          <button type="button" className="wf-btn wf-btn-ghost" style={{ padding: "2px 8px" }} onClick={() => dismiss(a.id)}>
            {t("menu.dismiss")}
          </button>
        </div>
      ))}
    </div>
  );
}

/** Campaign invitations from friends: Join opens the join screen with the code filled in. */
export function Invitations() {
  const { t } = useTranslation();
  const backend = useBackend();
  const qc = useQueryClient();
  const key = ["invitations", backend.kind];
  const q = useQuery({ queryKey: key, queryFn: () => backend.invitations(), enabled: backend.kind === "remote" });
  const list = q.data ?? [];
  if (list.length === 0) return null;
  const dismiss = async (id: string) => {
    await backend.dismissInvitation(id).catch(() => undefined);
    await qc.invalidateQueries({ queryKey: key });
  };
  return (
    <section aria-label={t("menu.invitations")} className="wf-panel wf-enter" style={{ display: "flex", flexDirection: "column", gap: 8, marginTop: 12 }}>
      <h2 className="wf-kicker" style={{ margin: 0 }}>{t("menu.invitations")}</h2>
      {list.map((i) => (
        <div key={i.id} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
          <span style={{ flex: 1, minWidth: 160 }}>{t("menu.invitedBy", { host: i.hostName, campaign: i.campaignName })}</span>
          <Link className="wf-btn wf-btn-primary" to={`/join?code=${encodeURIComponent(i.inviteCode)}`}>
            {t("join.join")}
          </Link>
          <button type="button" className="wf-btn wf-btn-ghost" onClick={() => void dismiss(i.id)}>
            {t("menu.dismiss")}
          </button>
        </div>
      ))}
    </section>
  );
}

/** Shown once after registering, when the admin has written a welcome message. */
export function WelcomeSheet() {
  const { t } = useTranslation();
  const tx = useText2();
  const text = useWelcome((s) => s.text);
  const clear = useWelcome((s) => s.clear);
  return (
    <Sheet open={!!text} title={t("menu.welcome")} onClose={clear}>
      <p style={{ marginTop: 0, whiteSpace: "pre-wrap" }}>{text ? tx(text) : ""}</p>
      <Button variant="primary" block onClick={clear}>
        {t("common.gotIt")}
      </Button>
    </Sheet>
  );
}
