import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useParams } from "react-router";
import type { Command, HostCommand } from "@warforge/engine";
import { useBackend } from "../backend/context.js";
import { ApiError } from "../backend/types.js";
import { ErrorBanner } from "../components/ErrorBanner.js";
import { ScreenHeader } from "../components/ScreenHeader.js";
import { useLocalized } from "../state/localized.js";
import { errorText } from "../state/session.js";
import { PageTransition } from "../theme/PageTransition.js";
import { CampaignThemeScope } from "../theme/ThemeProvider.js";
import { ArmiesTab } from "./ArmiesTab.js";
import { BattleWindow } from "./BattleWindow.js";
import { AtlasTab } from "./AtlasTab.js";
import { EconomyTab } from "./EconomyTab.js";
import { EdictsTab } from "./EdictsTab.js";
import { CalendarTab, type AppointmentDraft } from "./CalendarTab.js";
import { DiplomacyTab } from "./DiplomacyTab.js";
import { MessagesTab } from "./MessagesTab.js";
import { EventsTab } from "./EventsTab.js";
import { LogsTab } from "./LogsTab.js";
import { NotificationBell, useNotifications } from "./NotificationBell.js";
import { QuestsTab } from "./QuestsTab.js";
import { VictoryBanner } from "./VictoryBanner.js";
import { AbilitiesTab } from "./AbilitiesTab.js";
import { MarketTab } from "./MarketTab.js";
import { ResearchTab } from "./ResearchTab.js";
import { OverviewTab } from "./OverviewTab.js";
import { PlayersTab } from "./PlayersTab.js";
import { HandOver } from "./HandOver.js";
import { ReadyButton } from "./ReadyButton.js";
import { seatOf } from "./seat.js";
import { SettingsTab } from "./SettingsTab.js";
import { StatusStrip } from "./StatusStrip.js";
import { TabBar, type TabId } from "./TabBar.js";
import { ViewAsSwitcher, type ViewAsOption } from "./ViewAsSwitcher.js";
import { TutorialCard, TutorialHelp } from "../components/Tutorial.js";
import { useTutorial } from "../state/tutorials.js";
import { RoundBanner } from "./RoundBanner.js";
import { playSound } from "../sound/sound.js";
import { fieldLabel as fieldName, isRoutesMap } from "../map/field-label.js";
import { FeedbackButton } from "../components/FeedbackButton.js";
import { modeShowsPage } from "./mode-pages.js";

export function CampaignRoute() {
  const { id } = useParams();
  return <CampaignScreen id={id ?? ""} />;
}

/** One campaign: Overview · Atlas · Armies · Economy, then Research, Market and the realm tabs, Players (host) and Settings behind "More" on phones. */
export function CampaignScreen({ id }: { id: string }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const backend = useBackend();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const k = backend.kind;

  const detailQ = useQuery({ queryKey: ["campaign", k, id], queryFn: () => backend.getCampaign(id) });
  const modeQ = useQuery({ queryKey: ["mode", k, id], queryFn: () => backend.getModeData(id), staleTime: Infinity });
  const detail = detailQ.data;
  const mode = modeQ.data;
  const started = !!detail && detail.status !== "setup";

  // Pass & Play (Test mode): the device belongs to one seat at a time; no free switching.
  const passAndPlay = k === "local" && !!detail?.passAndPlay;
  const hostViewQ = useQuery({ queryKey: ["view", k, id, "host"], queryFn: () => backend.getView(id, "host"), enabled: started && passAndPlay });
  const seat = passAndPlay && hostViewQ.data ? seatOf(hostViewQ.data) : undefined;
  const [unlocked, setUnlocked] = useState<string | null>(null);

  const options: ViewAsOption[] = useMemo(() => {
    if (!detail || passAndPlay) return [];
    if (k === "local") return [{ id: "host", label: t("campaign.host") }, ...detail.members.map((m) => ({ id: m.playerId, label: m.displayName, color: m.color }))];
    if (detail.isHost && detail.myPlayerId) return [{ id: "host", label: t("campaign.host") }, { id: "player", label: t("campaign.mySeat") }];
    return [];
  }, [detail, k, t, passAndPlay]);
  const [viewAs, setViewAs] = useState("host");
  const viewAsParam = passAndPlay ? seat : options.length > 1 ? viewAs : undefined;
  const viewKey = ["view", k, id, viewAsParam ?? "me"];
  const viewQ = useQuery({ queryKey: viewKey, queryFn: () => backend.getView(id, viewAsParam), enabled: started && (!passAndPlay || !!seat) });
  const view = viewQ.data;

  useEffect(
    () =>
      backend.subscribe(id, () => {
        void qc.invalidateQueries({ queryKey: ["view", k, id] });
        void qc.invalidateQueries({ queryKey: ["campaign", k, id] });
      }),
    [backend, id, k, qc],
  );

  const realmTabs: TabId[] = ["edicts", "diplomacy", "messages", "calendar", "quests", "events", "logs"];
  const allTabs: TabId[] = started ? ["overview", "atlas", "armies", "economy", "research", "abilities", "market", ...realmTabs, ...(detail?.isHost ? (["players"] as const) : []), "settings"] : [detail?.isHost ? "players" : "overview", "settings"];
  // 0.11.0: no pages for what the mode does not have (diplomacy, edicts, abilities, market).
  const tabs = allTabs.filter((tab) => modeShowsPage(mode, tab));
  const [tab, setTab] = useState<TabId | null>(null);
  const current: TabId = tab && tabs.includes(tab) ? tab : started ? "atlas" : tabs[0]!;
  const tip = useTutorial(current);
  const [dir, setDir] = useState<"forward" | "back">("forward");
  const notes = useNotifications(id, view);
  const changeTab = (next: TabId) => {
    setDir(tabs.indexOf(next) >= tabs.indexOf(current) ? "forward" : "back");
    setTab(next);
  };
  useEffect(() => {
    if (current === "events" || current === "logs") notes.markLog();
    if (current === "messages") notes.markMessages();
  }, [current, notes.newLog, notes.newMessages]);

  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // New battles sound the alarm once.
  const openBattleCount = view ? view.battles.filter((b) => b.status !== "resolved").length : 0;
  const lastBattles = useRef(openBattleCount);
  useEffect(() => {
    if (openBattleCount > lastBattles.current) playSound("battle");
    lastBattles.current = openBattleCount;
  }, [openBattleCount]);
  const refresh = async () => {
    await Promise.all([qc.invalidateQueries({ queryKey: ["view", k, id] }), qc.invalidateQueries({ queryKey: ["campaign", k, id] }), qc.invalidateQueries({ queryKey: ["campaigns"] })]);
  };
  const run = async (fn: () => Promise<void>) => {
    setBusy(true);
    setError(null);
    try {
      await fn();
    } catch (e) {
      setError(errorText(e, t));
      playSound("error");
      if (e instanceof ApiError && e.code === "STALE_ROUND") await refresh();
    } finally {
      setBusy(false);
    }
  };

  const actAs = k === "local" && viewAsParam && viewAsParam !== "host" ? viewAsParam : undefined;
  const onCommand = (cmd: Command) =>
    run(async () => {
      const v = await backend.sendCommand(id, cmd, view!.round, actAs);
      qc.setQueryData(viewKey, v);
    });
  const onHostCommand = (cmd: HostCommand) =>
    run(async () => {
      await backend.sendHostCommand(id, cmd, view!.round);
      await refresh();
    });
  const [battlesOpen, setBattlesOpen] = useState(false);
  const [calendarDraft, setCalendarDraft] = useState<AppointmentDraft | null>(null);
  const clearDraft = useCallback(() => setCalendarDraft(null), []);
  const [recruitAt, setRecruitAt] = useState<{ fieldId: string; siteId: string } | null>(null);
  const onRecruitAt = (site: { fieldId: string; siteId: string }) => {
    setRecruitAt(site);
    changeTab("armies");
  };
  const onNextRound = () =>
    run(async () => {
      await backend.nextRound(id, view!.round);
      await refresh();
    });
  const onStart = () =>
    run(async () => {
      await backend.startCampaign(id, 0);
      await refresh();
    });

  if (detailQ.isError)
    return (
      <main className="wf-page">
        <ScreenHeader title={t("campaign.info")} />
        <ErrorBanner message={errorText(detailQ.error, t)} />
      </main>
    );
  if (!detail)
    return (
      <main className="wf-page" style={{ display: "grid", placeItems: "center" }}>
        <p className="wf-kicker wf-blink">{t("common.loading")}</p>
      </main>
    );

  const canAct = !!view?.me && view.phase === "orders" && detail.status === "active";
  const canFight = !!view?.me && view.phase === "intermission" && detail.status === "active";
  const openBattles = view ? view.battles.filter((b) => b.status !== "resolved").length : 0;
  const intermission = view?.phase === "intermission";
  const mainAction =
    view && detail.status === "active" ? (
      view.isHost ? (
        <ReadyButton mode="host" ready={false} busy={busy} label={intermission ? t("battle.finishRound") : undefined} disabled={intermission && openBattles > 0} hint={intermission && openBattles > 0 ? t("battle.finishHint") : undefined} onReady={() => undefined} onNextRound={onNextRound} />
      ) : view.me ? (
        <ReadyButton
          mode="player"
          ready={view.me.ready}
          busy={busy}
          disabled={!view.me.ready && view.approvals.some((r) => r.playerId === view.me!.id)}
          hint={!view.me.ready && view.approvals.some((r) => r.playerId === view.me!.id) ? t("approvals.readyHint") : undefined}
          onReady={(ready) => {
            if (ready) playSound("ready");
            void onCommand({ type: "setReady", ready });
          }}
          onNextRound={() => undefined}
        />
      ) : null
    ) : null;

  const seatMember = detail.members.find((m) => m.playerId === seat);
  if (passAndPlay && seat && unlocked !== seat)
    return (
      <CampaignThemeScope theme={detail.settings.campaignTheme}>
        <HandOver
          key={seat}
          name={seatMember?.displayName ?? null}
          color={seatMember?.color}
          needsPin={!!detail.pinPlayers?.includes(seat)}
          onUnlock={async (pin) => {
            const ok = seat === "host" || !backend.checkPin || (await backend.checkPin(id, seat, pin));
            if (ok) setUnlocked(seat);
            return ok;
          }}
        />
      </CampaignThemeScope>
    );

  return (
    <CampaignThemeScope theme={detail.settings.campaignTheme}>
      <div className="wf-campaign">
        <TabBar tabs={tabs} current={current} onChange={changeTab} />
        <main className="wf-page" style={{ paddingBottom: 24 }}>
          <ScreenHeader
            title={detail.name}
            kicker={`${loc(mode?.meta.name) || detail.modeId} · ${t("list.players", { joined: detail.joinedCount, total: detail.playerCount })}`}
            right={
              <div style={{ display: "flex", gap: 8, alignItems: "center" }}>
                <TutorialHelp tip={tip} />
                <FeedbackButton page={`campaign/${current}`} />
                <NotificationBell count={notes.newLog + notes.newMessages} onOpen={() => changeTab(notes.newLog > 0 || notes.newMessages === 0 ? "events" : "messages")} />
                {mainAction}
              </div>
            }
          />
          {passAndPlay && seat && (
            <p className="wf-kicker" style={{ margin: "0 0 10px", color: seatMember?.color ?? "var(--wf-accent)" }}>
              {seatMember ? t("pass.turn", { name: seatMember.displayName }) : t("pass.hostTurn")}
            </p>
          )}
          {view && mode && <RoundBanner round={view.round} season={loc(mode.seasons.find((s) => s.id === view.season)?.name)} />}
          {view && <VictoryBanner view={view} />}
          {options.length > 1 && started && (
            <div style={{ marginBottom: 10 }}>
              <ViewAsSwitcher options={options} value={viewAs} onChange={setViewAs} />
            </div>
          )}
          {view && mode && <StatusStrip view={view} mode={mode} maxAp={detail.settings.maxAp} />}
          {view && view.battles.length > 0 && (
            <button type="button" className={`wf-btn wf-battle-pill${openBattles > 0 ? " wf-battle-pill-open" : ""}`} style={{ width: "100%", marginBottom: 10 }} onClick={() => setBattlesOpen(true)}>
              <span aria-hidden="true">⚔ </span>
              {openBattles > 0 ? t("battle.pill", { open: openBattles }) : t("battle.pillDone")}
            </button>
          )}
          {current !== "atlas" && <ErrorBanner message={error} />}
          <TutorialCard tip={tip} />
          <PageTransition pageKey={current} direction={dir}>
            <div style={{ paddingBottom: 8 }}>
              {current === "overview" &&
                (view && mode ? (
                  <OverviewTab view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} onHostCommand={onHostCommand} />
                ) : (
                  <section className="wf-panel">
                    <p style={{ margin: 0 }}>{t("campaign.notStarted")}</p>
                  </section>
                ))}
              {current === "atlas" && view && mode && <AtlasTab view={view} mode={mode} canAct={canAct} busy={busy} error={error} onCommand={onCommand} onRecruitAt={onRecruitAt} />}
              {current === "armies" && view && mode && (
                <ArmiesTab view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} onHostCommand={onHostCommand} recruitAt={recruitAt} onRecruitShown={() => setRecruitAt(null)} />
              )}
              {current === "economy" && view && mode && (
                <EconomyTab view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} onOpenPlayer={k === "local" && view.isHost && !passAndPlay ? (pid) => setViewAs(pid) : undefined} />
              )}
              {current === "research" && view && mode && <ResearchTab view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} />}
              {current === "abilities" && view && mode && <AbilitiesTab view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} onOpenResearch={() => changeTab("research")} />}
              {current === "market" && view && mode && <MarketTab view={view} mode={mode} canAct={canAct} canBuyFromMerchant={!!view.me && detail.status === "active" && view.phase !== "ended"} busy={busy} onCommand={onCommand} />}
              {current === "edicts" && view && mode && <EdictsTab view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} />}
              {current === "diplomacy" && view && mode && <DiplomacyTab view={view} mode={mode} settings={detail.settings} canAct={canAct} busy={busy} onCommand={onCommand} onHostCommand={onHostCommand} />}
              {current === "messages" && view && <MessagesTab view={view} mode={mode} busy={busy} onCommand={onCommand} onHostCommand={onHostCommand} />}
              {current === "quests" && view && mode && <QuestsTab view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} onHostCommand={onHostCommand} />}
              {current === "events" && view && mode && <EventsTab view={view} mode={mode} />}
              {current === "logs" && view && mode && <LogsTab view={view} mode={mode} />}
              {current === "calendar" && view && <CalendarTab view={view} busy={busy} draft={calendarDraft} onDraftUsed={clearDraft} onCommand={onCommand} onHostCommand={onHostCommand} />}
              {current === "players" && <PlayersTab detail={detail} view={view} mode={mode} busy={busy} error={error} onStart={onStart} onHostCommand={onHostCommand} />}
              {current === "settings" && (
                <SettingsTab
                  detail={detail}
                  view={view}
                  mode={mode}
                  busy={busy}
                  onHostCommand={onHostCommand}
                  onEmail={k === "remote" ? (on) => run(async () => { await backend.setEmailNotifications(id, on); await refresh(); }) : undefined}
                  onArchive={() => run(async () => { await backend.archiveCampaign(id); await refresh(); })}
                  onDelete={() => run(async () => { await backend.deleteCampaign(id); await qc.invalidateQueries({ queryKey: ["campaigns"] }); navigate("/campaigns", { replace: true }); })}
                />
              )}
            </div>
          </PageTransition>
        </main>
        {view && mode && (
          <BattleWindow
            open={battlesOpen}
            view={view}
            mode={mode}
            busy={busy}
            lockManualDice={detail.settings.lockManualDice}
            canFight={canFight}
            onClose={() => setBattlesOpen(false)}
            onCommand={onCommand}
            onHostCommand={onHostCommand}
            onSchedule={(b) => {
              const field = view.fields.find((f) => f.id === b.fieldId);
              setCalendarDraft({ title: isRoutesMap(mode) ? t("realm.calendar.battleTitleAt", { where: fieldName(t, loc, mode, field) }) : t("realm.calendar.battleTitle", { q: field?.q, r: field?.r }), invitees: [...b.playerIds, "host"], battleId: b.id });
              setBattlesOpen(false);
              changeTab("calendar");
            }}
          />
        )}
      </div>
    </CampaignThemeScope>
  );
}
