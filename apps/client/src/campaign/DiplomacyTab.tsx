import { useState } from "react";
import { useTranslation } from "react-i18next";
import { embassyIn, embassyReady, nodeUnlocks, treatyExtension, type Command, type HostCommand, type Offer, type PlayerView, type TreatyKind } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { CampaignSettings } from "@warforge/shared";
import { Button } from "../components/Button.js";
import { useLocalized } from "../state/localized.js";
import { amountsText, resourceName } from "./economy-text.js";
import { EmbassyPanel } from "./EmbassyPanel.js";
import { blockerText, speakerName } from "./realm-text.js";
import { fieldLabel as fieldName } from "../map/field-label.js";

interface Props {
  view: PlayerView;
  mode: ModeData;
  settings: CampaignSettings;
  canAct: boolean;
  busy: boolean;
  onCommand(cmd: Command): void;
  onHostCommand(cmd: HostCommand): void;
}

const KINDS: TreatyKind[] = ["non_aggression", "trade_agreement", "peace_treaty", "alliance", "blood_pact"];

/** Why the viewer cannot propose `kind` to `to` (mirrors the engine's rule with what the view shows). */
function blocker(view: PlayerView, mode: ModeData, settings: CampaignSettings, to: string, kind: TreatyKind): string | null {
  const me = view.me!;
  const def = mode.diplomacy.treaties[kind];
  const pair = (a: string, b: string) => (a === me.id && b === to) || (a === to && b === me.id);
  if (view.diplomacy.treaties.some((t) => t.kind === kind && pair(...t.parties) && (t.endsRound === null || t.endsRound >= view.round))) return "ALREADY";
  if (view.diplomacy.offers.some((o) => o.kind === kind && pair(o.from, o.to))) return "ALREADY";
  if (def.advanced && !settings.advancedDiplomacy) return "ADVANCED_DIPLOMACY_OFF";
  if (def.requires && !me.research.done.some((n) => nodeUnlocks(mode, n).includes(def.requires!))) return "RESEARCH_NEEDED";
  const ext = settings.advancedDiplomacy ? treatyExtension(mode, kind) : null;
  if (ext) {
    const e = embassyIn(view.diplomacy.embassies, me.id, to);
    if (!e || !embassyReady(e, view.round) || !e.extensions.includes(ext)) return "EMBASSY_NEEDED";
  }
  return null;
}

/** Diplomacy (spec §9.17): offers need a round to arrive; treaties, trade and (host) teams. */
export function DiplomacyTab(props: Props) {
  return props.view.me ? <PlayerDiplomacy {...props} /> : <HostDiplomacy {...props} />;
}

function OfferText({ o, mode }: { o: Offer; mode: ModeData }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  if (o.kind === "swap") return <>{t("realm.diplomacy.swapText", { give: amountsText(mode, loc, o.give ?? {}), get: amountsText(mode, loc, o.get ?? {}) })}</>;
  if (o.kind === "negotiations") return <>{t("realm.diplomacy.negotiations")}</>;
  return <>{loc(mode.diplomacy.treaties[o.kind].name)}</>;
}

function PlayerDiplomacy({ view, mode, settings, canAct, busy, onCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const me = view.me!;
  const others = view.players.filter((p) => p.id !== me.id && !p.eliminated);
  const incoming = view.diplomacy.offers.filter((o) => o.to === me.id);
  const outgoing = view.diplomacy.offers.filter((o) => o.from === me.id);
  const traders = others.filter((p) => view.diplomacy.treaties.some((tr) => tr.parties.includes(p.id) && mode.diplomacy.treaties[tr.kind].trade && (tr.endsRound === null || tr.endsRound >= view.round)));
  const can = canAct && !busy;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <p className="wf-muted" style={{ margin: 0 }}>{t("realm.diplomacy.hint", { n: mode.diplomacy.arrivalRounds })}</p>
      <section aria-label={t("realm.diplomacy.offers")} className="wf-panel">
        <h3 className="wf-title" style={{ fontSize: 17, marginTop: 0 }}>{t("realm.diplomacy.offers")}</h3>
        {incoming.length + outgoing.length === 0 && <p className="wf-muted" style={{ margin: 0 }}>{t("realm.diplomacy.noOffers")}</p>}
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {incoming.map((o) => (
            <li key={o.id} aria-label={t("realm.diplomacy.offerFrom", { name: speakerName(view, t, o.from) })} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span>
                {t("realm.diplomacy.offerFrom", { name: speakerName(view, t, o.from) })}: <OfferText o={o} mode={mode} />
              </span>
              <span style={{ marginLeft: "auto", display: "flex", gap: 6 }}>
                <Button variant="primary" disabled={!can} onClick={() => onCommand({ type: "answerOffer", offerId: o.id, accept: true })}>
                  {t("realm.diplomacy.accept")}
                </Button>
                <Button disabled={!can} onClick={() => onCommand({ type: "answerOffer", offerId: o.id, accept: false })}>
                  {t("realm.diplomacy.decline")}
                </Button>
              </span>
            </li>
          ))}
          {outgoing.map((o) => (
            <li key={o.id} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
              <span>
                {t("realm.diplomacy.offerTo", { name: speakerName(view, t, o.to) })}: <OfferText o={o} mode={mode} />
                <span className="wf-muted"> · {o.arrivesRound > view.round ? t("realm.diplomacy.arrives", { round: o.arrivesRound }) : t("realm.diplomacy.waiting")}</span>
              </span>
              <Button style={{ marginLeft: "auto" }} disabled={!can} onClick={() => onCommand({ type: "withdrawOffer", offerId: o.id })}>
                {t("realm.diplomacy.withdraw")}
              </Button>
            </li>
          ))}
        </ul>
      </section>
      <section aria-label={t("realm.diplomacy.realms")} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        {others.map((p) => (
          <RealmCard key={p.id} id={p.id} name={p.name} color={p.color} view={view} mode={mode} settings={settings} can={can} onCommand={onCommand} />
        ))}
      </section>
      {traders.length > 0 && <TradePanel mode={mode} traders={traders.map((p) => ({ id: p.id, name: p.name }))} can={can} onCommand={onCommand} />}
      {view.diplomacy.shipments.length > 0 && (
        <section className="wf-panel" aria-label={t("realm.diplomacy.shipments")}>
          <h3 className="wf-title" style={{ fontSize: 17, marginTop: 0 }}>{t("realm.diplomacy.shipments")}</h3>
          {view.diplomacy.shipments.map((sh) => (
            <p key={sh.id} style={{ margin: "4px 0" }}>
              {amountsText(mode, loc, sh.resources)} · {speakerName(view, t, sh.from)} → {speakerName(view, t, sh.to)} · {t("realm.diplomacy.arrives", { round: sh.arrivesRound })}
            </p>
          ))}
        </section>
      )}
    </div>
  );
}

function RealmCard({ id, name, color, view, mode, settings, can, onCommand }: { id: string; name: string; color: string; view: PlayerView; mode: ModeData; settings: CampaignSettings; can: boolean; onCommand(cmd: Command): void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [kind, setKind] = useState<TreatyKind>("non_aggression");
  const treaties = view.diplomacy.treaties.filter((tr) => tr.parties.includes(id));
  const block = blocker(view, mode, settings, id, kind);
  return (
    <article className="wf-panel" aria-label={name} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <strong style={{ color }}>{name}</strong>
      {treaties.length === 0 ? (
        <span className="wf-muted">{t("realm.diplomacy.noTreaty")}</span>
      ) : (
        treaties.map((tr) => (
          <div key={tr.id} style={{ display: "flex", gap: 8, alignItems: "center" }}>
            <span>{loc(mode.diplomacy.treaties[tr.kind].name)}</span>
            {tr.endsRound !== null ? (
              <span className="wf-muted">{t("realm.diplomacy.endsAfter", { round: tr.endsRound })}</span>
            ) : (
              <Button style={{ marginLeft: "auto" }} disabled={!can} aria-label={t("realm.diplomacy.cancelNamed", { name: loc(mode.diplomacy.treaties[tr.kind].name) })} onClick={() => onCommand({ type: "cancelTreaty", treatyId: tr.id })}>
                {t("realm.diplomacy.cancel")}
              </Button>
            )}
          </div>
        ))
      )}
      <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
        <select className="wf-input" value={kind} aria-label={t("realm.diplomacy.kindFor", { name })} onChange={(e) => setKind(e.target.value as TreatyKind)}>
          {KINDS.map((k) => (
            <option key={k} value={k}>
              {loc(mode.diplomacy.treaties[k].name)}
            </option>
          ))}
        </select>
        <Button variant="primary" disabled={!can || !!block} aria-label={t("realm.diplomacy.proposeTo", { name })} onClick={() => onCommand({ type: "proposeTreaty", to: id, kind })}>
          {t("realm.diplomacy.propose")}
        </Button>
      </div>
      <span className="wf-muted" style={{ fontSize: 14 }}>{block ? blockerText(mode, loc, t, view, block) : loc(mode.diplomacy.treaties[kind].text)}</span>
      {settings.advancedDiplomacy && <EmbassyPanel id={id} name={name} view={view} mode={mode} can={can} onCommand={onCommand} />}
    </article>
  );
}

function TradePanel({ mode, traders, can, onCommand }: { mode: ModeData; traders: { id: string; name: string }[]; can: boolean; onCommand(cmd: Command): void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const goods = Object.keys(mode.resources).filter((r) => mode.resources[r]?.market);
  const [to, setTo] = useState(traders[0]!.id);
  const [give, setGive] = useState(goods[0] ?? "gold");
  const [giveN, setGiveN] = useState(10);
  const [get, setGet] = useState(goods[1] ?? "gold");
  const [getN, setGetN] = useState(10);
  const target = traders.some((x) => x.id === to) ? to : traders[0]!.id;
  const resSelect = (value: string, set: (v: string) => void, label: string) => (
    <select className="wf-input" value={value} aria-label={label} onChange={(e) => set(e.target.value)}>
      {[...new Set(["gold", ...goods])].map((r) => (
        <option key={r} value={r}>
          {resourceName(mode, loc, r)}
        </option>
      ))}
    </select>
  );
  return (
    <section className="wf-panel" aria-label={t("realm.diplomacy.trade")} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      <h3 className="wf-title" style={{ fontSize: 17, margin: 0 }}>{t("realm.diplomacy.trade")}</h3>
      <select className="wf-input" value={target} aria-label={t("realm.diplomacy.tradeWith")} onChange={(e) => setTo(e.target.value)}>
        {traders.map((x) => (
          <option key={x.id} value={x.id}>
            {x.name}
          </option>
        ))}
      </select>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <span className="wf-muted">{t("realm.diplomacy.give")}</span>
        <input className="wf-input" type="number" min={1} value={giveN} aria-label={t("realm.diplomacy.giveAmount")} style={{ width: 90 }} onChange={(e) => setGiveN(Math.max(1, Math.floor(Number(e.target.value) || 1)))} />
        {resSelect(give, setGive, t("realm.diplomacy.giveWhat"))}
        <Button disabled={!can} onClick={() => onCommand({ type: "sendResources", to: target, resources: { [give]: giveN } })}>
          {t("realm.diplomacy.send")}
        </Button>
      </div>
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap", alignItems: "center" }}>
        <span className="wf-muted">{t("realm.diplomacy.get")}</span>
        <input className="wf-input" type="number" min={1} value={getN} aria-label={t("realm.diplomacy.getAmount")} style={{ width: 90 }} onChange={(e) => setGetN(Math.max(1, Math.floor(Number(e.target.value) || 1)))} />
        {resSelect(get, setGet, t("realm.diplomacy.getWhat"))}
        <Button disabled={!can} onClick={() => onCommand({ type: "proposeSwap", to: target, give: { [give]: giveN }, get: { [get]: getN } })}>
          {t("realm.diplomacy.proposeSwap")}
        </Button>
      </div>
    </section>
  );
}

function HostDiplomacy({ view, mode, settings, busy, onHostCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const alive = view.players.filter((p) => !p.eliminated);
  const [from, setFrom] = useState(alive[0]?.id ?? "");
  const [to, setTo] = useState(alive[1]?.id ?? "");
  const [kind, setKind] = useState<TreatyKind>("non_aggression");
  const [teams, setTeams] = useState<Record<string, string>>({});
  const pick = (value: string, set: (v: string) => void, label: string) => (
    <select className="wf-input" value={value} aria-label={label} onChange={(e) => set(e.target.value)}>
      {alive.map((p) => (
        <option key={p.id} value={p.id}>
          {p.name}
        </option>
      ))}
    </select>
  );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <section className="wf-panel" aria-label={t("realm.diplomacy.treaties")}>
        <h3 className="wf-title" style={{ fontSize: 17, marginTop: 0 }}>{t("realm.diplomacy.treaties")}</h3>
        {view.diplomacy.treaties.length === 0 && <p className="wf-muted" style={{ margin: 0 }}>{t("realm.diplomacy.noTreaties")}</p>}
        {view.diplomacy.treaties.map((tr) => (
          <p key={tr.id} style={{ margin: "4px 0" }}>
            {loc(mode.diplomacy.treaties[tr.kind].name)}: {tr.parties.map((p) => speakerName(view, t, p)).join(" & ")}
            {tr.endsRound !== null && <span className="wf-muted"> · {t("realm.diplomacy.endsAfter", { round: tr.endsRound })}</span>}
          </p>
        ))}
      </section>
      <section className="wf-panel" aria-label={t("realm.diplomacy.embassies")}>
        <h3 className="wf-title" style={{ fontSize: 17, marginTop: 0 }}>{t("realm.diplomacy.embassies")}</h3>
        {view.diplomacy.embassies.length === 0 && <p className="wf-muted" style={{ margin: 0 }}>{t("realm.diplomacy.noEmbassies")}</p>}
        {view.diplomacy.embassies.map((e) => {
          const ready = embassyReady(e, view.round);
          const parts = ready ? e.extensions.map((x) => loc(mode.buildings.embassy?.extensions[x]?.name) || x) : [t("realm.diplomacy.embassyReadyIn", { round: e.readyRound })];
          const field = fieldName(t, loc, mode, view.fields.find((f) => f.id === e.fieldId)) || e.fieldId;
          return (
            <p key={e.id} style={{ margin: "4px 0" }}>
              {[t("realm.diplomacy.embassyOf", { owner: speakerName(view, t, e.ownerId), host: speakerName(view, t, e.hostId) }), field, ...parts].join(" · ")}
            </p>
          );
        })}
      </section>
      <section className="wf-panel" aria-label={t("realm.diplomacy.hostOffer")} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h3 className="wf-title" style={{ fontSize: 17, margin: 0 }}>{t("realm.diplomacy.hostOffer")}</h3>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {pick(from, setFrom, t("realm.diplomacy.from"))}
          {pick(to, setTo, t("realm.diplomacy.to"))}
          <select className="wf-input" value={kind} aria-label={t("realm.diplomacy.kind")} onChange={(e) => setKind(e.target.value as TreatyKind)}>
            {KINDS.map((k) => (
              <option key={k} value={k}>
                {loc(mode.diplomacy.treaties[k].name)}
              </option>
            ))}
          </select>
        </div>
        <Button variant="primary" disabled={busy || !from || !to || from === to} onClick={() => onHostCommand({ type: "createOffer", from, to, kind })}>
          {t("realm.diplomacy.createOffer")}
        </Button>
      </section>
      {settings.teams && (
        <section className="wf-panel" aria-label={t("realm.diplomacy.teams")} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h3 className="wf-title" style={{ fontSize: 17, margin: 0 }}>{t("realm.diplomacy.teams")}</h3>
          {view.players.map((p) => (
            <div key={p.id} style={{ display: "flex", gap: 8, alignItems: "center" }}>
              <span style={{ minWidth: 100 }}>{p.name}</span>
              <input className="wf-input" value={teams[p.id] ?? p.team ?? ""} aria-label={t("realm.diplomacy.teamOf", { name: p.name })} maxLength={40} onChange={(e) => setTeams({ ...teams, [p.id]: e.target.value })} />
              <Button disabled={busy} onClick={() => onHostCommand({ type: "setTeam", playerId: p.id, team: (teams[p.id] ?? p.team ?? "").trim() || null })}>
                {t("common.save")}
              </Button>
            </div>
          ))}
        </section>
      )}
    </div>
  );
}
