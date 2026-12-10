import { useQuery } from "@tanstack/react-query";
import { m } from "motion/react";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { APP_VERSION, type CampaignSummary } from "@warforge/shared";
import { useBackend } from "../backend/context.js";
import { BookIcon, ChevronIcon, Crest, CrownIcon, GearIcon, ShieldIcon, SwordsIcon } from "../components/Icons.js";
import { FeedbackButton } from "../components/FeedbackButton.js";
import { SettingsSheet } from "../components/SettingsSheet.js";
import { Announcements, Invitations } from "../components/MenuNotices.js";
import { Tile } from "../components/Tile.js";
import { useContent } from "../state/content.js";
import { useMe } from "../state/session.js";
import { useTheme } from "../theme/ThemeProvider.js";
import { LanguagePill } from "../components/LanguagePill.js";
import { TutorialCard, TutorialHelp } from "../components/Tutorial.js";
import { useTutorial, type TutorialState } from "../state/tutorials.js";

/** The leather cover opens once per app start (Fantasy). */
let coverOpened = false;

function useLatestCampaign(): CampaignSummary | undefined {
  const backend = useBackend();
  const q = useQuery({ queryKey: ["campaigns", backend.kind], queryFn: () => backend.listCampaigns() });
  const all = [...(q.data?.hosted ?? []), ...(q.data?.joined ?? [])];
  return all.find((c) => c.status === "active") ?? all.find((c) => c.status === "setup");
}

function useEntries() {
  const { t } = useTranslation();
  const backend = useBackend();
  const me = useMe().data;
  const entries = [
    { key: "start", title: t("menu.start"), sub: t("menu.startSub"), icon: <CrownIcon />, to: "/new" },
    { key: "join", title: t("menu.join"), sub: t("menu.joinSub"), icon: <SwordsIcon />, to: "/join", disabled: backend.kind === "local", badge: backend.kind === "local" ? t("menu.serverOnly") : undefined },
    { key: "manual", title: t("menu.manual"), sub: t("menu.manualSub"), icon: <BookIcon />, to: "/manual" },
  ];
  if (me?.role === "admin" && backend.kind === "remote") entries.push({ key: "command", title: t("menu.command"), sub: t("menu.commandSub"), icon: <ShieldIcon />, to: "/command", disabled: false, badge: undefined });
  return entries;
}

function ContinueCard({ campaign }: { campaign: CampaignSummary | undefined }) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  if (!campaign)
    return (
      <Link to="/campaigns" className="wf-panel" style={{ display: "flex", alignItems: "center", justifyContent: "space-between", color: "var(--wf-text)" }}>
        <span className="wf-muted">{t("menu.noCampaign")}</span>
        <span style={{ display: "flex", alignItems: "center" }}>
          {t("menu.allCampaigns")} <ChevronIcon />
        </span>
      </Link>
    );
  const sub = t("menu.resumeSub", { round: campaign.round, status: t(`status.${campaign.status}`) });
  if (theme === "fantasy")
    return (
      <Link to={`/c/${campaign.id}`} style={{ position: "relative", display: "flex", gap: 12, padding: "12px 14px 12px 24px", background: "rgba(255,248,228,.55)", border: "1px solid rgba(91,67,48,.35)", borderRadius: 4, color: "var(--wf-text)" }}>
        <span aria-hidden="true" style={{ position: "absolute", left: 8, top: -8, width: 10, height: 62, background: "linear-gradient(#a4231f,#7a1414)", clipPath: "polygon(0 0,100% 0,100% 100%,50% 85%,0 100%)" }} />
        <span style={{ display: "flex", flexDirection: "column", gap: 1, flex: 1, minWidth: 0 }}>
          <span style={{ fontFamily: "var(--wf-font-display)", fontSize: 11, letterSpacing: ".22em", color: "var(--wf-accent)" }}>{t("menu.resume").toUpperCase()}</span>
          <span style={{ fontSize: 18, fontWeight: 600 }}>{campaign.name}</span>
          <span style={{ fontSize: 14, fontStyle: "italic", color: "var(--wf-text-2)" }}>{sub}</span>
        </span>
        <span style={{ alignSelf: "center" }}>
          <ChevronIcon />
        </span>
      </Link>
    );
  return (
    <Link
      to={`/c/${campaign.id}`}
      style={{ display: "flex", alignItems: "center", gap: 12, padding: "14px 16px", background: "linear-gradient(90deg, rgba(255,59,71,.22), rgba(16,18,26,.92))", border: "1px solid rgba(255,59,71,.55)", clipPath: "polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px)", color: "var(--wf-text)" }}
    >
      <span aria-hidden="true" className="wf-blink" style={{ width: 10, height: 10, background: "#ff3b47", boxShadow: "0 0 12px #ff3b47" }} />
      <span style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1, minWidth: 0 }}>
        <span className="wf-mono" style={{ fontSize: 10, letterSpacing: ".2em", color: "var(--wf-info)" }}>{t("menu.resume").toUpperCase()}</span>
        <span style={{ fontFamily: "var(--wf-font-display)", fontWeight: 700, fontSize: 17, textTransform: "uppercase", overflow: "hidden", textOverflow: "ellipsis", whiteSpace: "nowrap" }}>{campaign.name}</span>
        <span style={{ fontSize: 12, color: "var(--wf-text-2)" }}>{sub}</span>
      </span>
      <ChevronIcon />
    </Link>
  );
}

/** The admin's version text, or the app version. */
function useVersionText(): string {
  return useContent()?.versionText ?? APP_VERSION;
}

/** Settings bottom-left, version in the middle, language and feedback bottom-right. */
function BottomBar({ onSettings, tip }: { onSettings(): void; tip: TutorialState }) {
  const { t } = useTranslation();
  const version = useVersionText();
  return (
    <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 22 }}>
      <span style={{ display: "flex", alignItems: "center", gap: 6 }}>
        <button type="button" className="wf-btn wf-seal" aria-label={t("menu.settings")} onClick={onSettings}>
          <GearIcon />
        </button>
        <TutorialHelp tip={tip} />
      </span>
      <span aria-hidden="true" className="wf-muted" style={{ fontSize: 13 }}>
        — {version} —
      </span>
      <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <LanguagePill />
        <FeedbackButton page="menu" />
      </span>
    </div>
  );
}

function AllCampaignsLink() {
  const { t } = useTranslation();
  return (
    <p style={{ margin: "8px 0 0", textAlign: "right" }}>
      <Link to="/campaigns" style={{ display: "inline-flex", alignItems: "center", fontSize: 14 }}>
        {t("menu.allCampaigns")} <ChevronIcon />
      </Link>
    </p>
  );
}

function FantasyMenu({ onSettings, tip }: { onSettings(): void; tip: TutorialState }) {
  const { t } = useTranslation();
  const { reduceMotion } = useTheme();
  const entries = useEntries();
  const latest = useLatestCampaign();
  const [showCover] = useState(() => !coverOpened && !reduceMotion);
  coverOpened = true;
  return (
    <main className="wf-page" style={{ perspective: 1600, overflow: "hidden" }}>
      <header className="wf-enter" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 4, paddingTop: 22, animationDelay: showCover ? ".9s" : "0s" }}>
        <Crest />
        <span style={{ fontFamily: "var(--wf-font-display)", fontSize: 11, letterSpacing: ".32em", color: "var(--wf-text-3)" }}>{t("app.chronicleOf").toUpperCase()}</span>
        <h1 className="wf-title" style={{ fontSize: 36, letterSpacing: ".1em" }}>
          <span style={{ color: "var(--wf-accent)" }}>W</span>AR-FORGE
        </h1>
        <p style={{ margin: 0, fontStyle: "italic", fontSize: 16, color: "var(--wf-text-2)" }}>{t("app.fantasySubtitle")}</p>
        <svg width="180" height="14" viewBox="0 0 180 14" fill="none" stroke="#a87b2a" strokeWidth="1.2" aria-hidden="true" style={{ marginTop: 6 }}>
          <path d="M2 7 H70 M110 7 H178" />
          <path d="M74 7 C80 1 86 1 90 7 C94 13 100 13 106 7" />
          <circle cx="90" cy="7" r="2" fill="#8e1b1b" stroke="none" />
        </svg>
      </header>
      <Announcements />
      <Invitations />
      <div style={{ marginTop: 12 }}>
        <TutorialCard tip={tip} />
      </div>
      <nav className="wf-enter" style={{ paddingTop: 14, animationDelay: showCover ? "1.2s" : ".1s" }}>
        <p style={{ margin: "0 0 6px", fontFamily: "var(--wf-font-display)", fontSize: 13, letterSpacing: ".3em", color: "var(--wf-accent)", textAlign: "center" }}>{t("menu.contents").toUpperCase()}</p>
        {entries.map((e, i) => (
          <Tile key={e.key} index={i} title={e.title} sub={e.sub} icon={e.icon} to={e.to} disabled={e.disabled} badge={e.badge} />
        ))}
      </nav>
      <div className="wf-enter" style={{ paddingTop: 18, animationDelay: showCover ? "1.5s" : ".2s" }}>
        <ContinueCard campaign={latest} />
        {latest && <AllCampaignsLink />}
      </div>
      <BottomBar onSettings={onSettings} tip={tip} />
      {showCover && (
        <m.div
          aria-hidden="true"
          style={{ position: "absolute", inset: 0, transformOrigin: "left center", backfaceVisibility: "hidden", borderRadius: "4px 10px 10px 4px", background: "radial-gradient(80% 60% at 50% 40%, #4a2617, #2a140c 70%)", boxShadow: "inset 0 0 0 10px #241109, inset 0 0 0 12px #a87b2a, inset 0 0 0 14px #241109", display: "flex", alignItems: "center", justifyContent: "center", zIndex: 5 }}
          initial={{ rotateY: 0 }}
          animate={{ rotateY: -178 }}
          transition={{ duration: 1.3, delay: 0.25, ease: [0.6, 0.05, 0.3, 1] }}
        >
          <Crest size={120} stroke="#c9a24f" inner="#c9a24f" cross="#c9a24f" />
        </m.div>
      )}
    </main>
  );
}

function SciFiMenu({ onSettings, tip }: { onSettings(): void; tip: TutorialState }) {
  const { t } = useTranslation();
  const backend = useBackend();
  const entries = useEntries();
  const latest = useLatestCampaign();
  const versionText = useContent()?.versionText;
  return (
    <main className="wf-page">
      <header className="wf-enter" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 10, paddingTop: 30 }}>
        <Crest size={56} stroke="#ff3b47" inner="#7fe3ff" cross="#e8ecf2" />
        <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
          <span aria-hidden="true" className="wf-mono" style={{ color: "var(--wf-accent)", fontSize: 22 }}>
            [
          </span>
          <h1 className="wf-title wf-glitch" style={{ fontSize: 34, letterSpacing: ".14em" }}>
            WAR-FORGE
          </h1>
          <span aria-hidden="true" className="wf-mono" style={{ color: "var(--wf-accent)", fontSize: 22 }}>
            ]
          </span>
        </div>
        <p className="wf-mono" style={{ margin: 0, fontSize: 11, letterSpacing: ".3em", color: "var(--wf-info)", textTransform: "uppercase", textAlign: "center" }}>{t("app.scifiSubtitle")}</p>
        <p className="wf-mono" style={{ margin: 0, fontSize: 10, letterSpacing: ".2em", color: "var(--wf-text-3)" }}>
          {versionText ?? `${t("app.build").toUpperCase()} ${APP_VERSION}`}{" "}
          <span className="wf-blink" style={{ color: backend.kind === "local" ? "var(--wf-warn)" : "var(--wf-good)" }}>
            ● {(backend.kind === "local" ? t("start.testBadge") : t("app.online")).toUpperCase()}
          </span>
        </p>
      </header>
      <Announcements />
      <Invitations />
      <div style={{ marginTop: 12 }}>
        <TutorialCard tip={tip} />
      </div>
      <nav style={{ display: "grid", gridTemplateColumns: "repeat(2, minmax(0, 1fr))", gap: 12, paddingTop: 24 }}>
        {entries.map((e, i) => (
          <div key={e.key} className="wf-enter" style={{ animationDelay: `${0.1 + i * 0.08}s` }}>
            <Tile index={i} title={e.title} sub={e.sub} icon={e.icon} to={e.to} disabled={e.disabled} badge={e.badge} />
          </div>
        ))}
      </nav>
      <div className="wf-enter" style={{ paddingTop: 16, animationDelay: ".45s" }}>
        <ContinueCard campaign={latest} />
        {latest && <AllCampaignsLink />}
      </div>
      <BottomBar onSettings={onSettings} tip={tip} />
    </main>
  );
}

export function MainMenu() {
  const { theme } = useTheme();
  const [settingsOpen, setSettingsOpen] = useState(false);
  const openSettings = () => setSettingsOpen(true);
  const tip = useTutorial("menu");
  return (
    <>
      {theme === "fantasy" ? <FantasyMenu onSettings={openSettings} tip={tip} /> : <SciFiMenu onSettings={openSettings} tip={tip} />}
      <SettingsSheet open={settingsOpen} onClose={() => setSettingsOpen(false)} />
    </>
  );
}
