import type { TFunction } from "i18next";
import { useState } from "react";
import { useTranslation } from "react-i18next";
import { distance, type Command, type EdictOption, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { useLocalized } from "../state/localized.js";
import { blockerText, costText } from "./realm-text.js";

interface Props {
  view: PlayerView;
  mode: ModeData;
  canAct: boolean;
  busy: boolean;
  onCommand(cmd: Command): void;
}

/** Edicts (spec §9.16): interventions with the realm's rituals, and lasting decrees. */
export function EdictsTab(props: Props) {
  const { t } = useTranslation();
  const [part, setPart] = useState<"interventions" | "decrees">("interventions");
  if (!props.view.me)
    return (
      <section className="wf-panel">
        <p style={{ margin: 0 }}>{t("realm.edicts.hostNote")}</p>
      </section>
    );
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div style={{ display: "flex", gap: 8 }}>
        {(["interventions", "decrees"] as const).map((p) => (
          <button key={p} type="button" className={`wf-btn${part === p ? " wf-btn-primary" : ""}`} aria-pressed={part === p} onClick={() => setPart(p)}>
            {t(`realm.edicts.${p}`)}
          </button>
        ))}
      </div>
      {part === "interventions" ? <Interventions {...props} /> : <Decrees {...props} />}
    </div>
  );
}

function Interventions({ view, mode, canAct, busy, onCommand }: Props) {
  const { t } = useTranslation();
  const me = view.me!;
  return (
    <section aria-label={t("realm.edicts.interventions")}>
      {me.edictOptions.length === 0 && <p className="wf-muted">{t("realm.edicts.none")}</p>}
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {me.edictOptions.map((o) => (
          <EdictCard key={o.id} option={o} view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} />
        ))}
      </ul>
    </section>
  );
}

function EdictCard({ option, view, mode, canAct, busy, onCommand }: Props & { option: EdictOption }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const def = option.kind === "ritual" ? mode.edicts.rituals[option.id]! : mode.edicts.interventions[option.id]!;
  const name = loc(def.name);
  const target = def.effect.target ?? "none";
  const choices = targetChoices(view, mode, target, t);
  const [choice, setChoice] = useState("");
  const picked = choices.some((c) => c.id === choice) ? choice : "";
  const needsTarget = target !== "none";
  const state = option.readyRound ? t("realm.edicts.readyIn", { round: option.readyRound }) : option.blocker ? blockerText(mode, loc, t, view, option.blocker) : null;
  const issue = () => {
    const cmd: Command = { type: "issueEdict", edictId: option.id };
    if (target === "realm") cmd.targetPlayerId = picked;
    else if (target === "lostSoldier") cmd.soldierId = picked;
    else if (needsTarget) cmd.fieldId = picked;
    onCommand(cmd);
  };
  return (
    <li className="wf-panel" aria-label={name} style={{ padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
      <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <strong>{name}</strong>
        {option.kind === "ritual" && <span className="wf-kicker">{t("realm.edicts.ritual")}</span>}
        <span className="wf-muted" style={{ marginLeft: "auto", fontSize: 14 }}>
          {costText(mode, loc, t, view, option.cost)}
          {def.cooldown > 0 && ` · ${t("realm.edicts.cooldown", { n: def.cooldown })}`}
        </span>
      </div>
      <span style={{ fontSize: 15 }}>{loc(def.text)}</span>
      {needsTarget && (
        <label style={{ display: "flex", gap: 8, alignItems: "center" }}>
          <span className="wf-muted">{t("realm.edicts.target")}</span>
          <select className="wf-input" value={picked} onChange={(e) => setChoice(e.target.value)} aria-label={t("realm.edicts.targetFor", { name })}>
            <option value="">{choices.length === 0 ? t("realm.edicts.noTarget") : t("realm.edicts.pick")}</option>
            {choices.map((c) => (
              <option key={c.id} value={c.id}>
                {c.label}
              </option>
            ))}
          </select>
        </label>
      )}
      <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
        {state && <span className="wf-muted" style={{ fontSize: 14 }}>{state}</span>}
        <Button variant="primary" style={{ marginLeft: "auto" }} disabled={!canAct || busy || !!option.blocker || (needsTarget && !picked)} aria-label={t("realm.edicts.issueNamed", { name })} onClick={issue}>
          {t("realm.edicts.issue")}
        </Button>
      </div>
    </li>
  );
}

function targetChoices(view: PlayerView, mode: ModeData, target: string, t: TFunction): { id: string; label: string }[] {
  const me = view.me!;
  const own = view.fields.filter((f) => f.ownerId === me.id);
  const label = (f: { q: number; r: number }) => t("campaign.field", { q: f.q, r: f.r });
  if (target === "ownField") return own.map((f) => ({ id: f.id, label: label(f) }));
  if (target === "infectedOwnField") return own.filter((f) => f.infected).map((f) => ({ id: f.id, label: label(f) }));
  if (target === "neighborField")
    return view.fields
      .filter((f) => f.visibility === "visible" && f.ownerId !== me.id && mode.terrain[f.terrain]?.passable && own.some((o) => distance(o, f) === 1))
      .map((f) => ({ id: f.id, label: label(f) }));
  if (target === "realm") return view.players.filter((p) => p.id !== me.id && !p.eliminated).map((p) => ({ id: p.id, label: p.name }));
  if (target === "lostSoldier") return [...me.fallen].reverse().map((s) => ({ id: s.id, label: s.name }));
  return [];
}

function Decrees({ view, mode, canAct, busy, onCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const active = new Set(view.me!.edicts.decrees);
  return (
    <section aria-label={t("realm.edicts.decrees")}>
      <p className="wf-muted" style={{ marginTop: 0 }}>{t("realm.edicts.decreeHint")}</p>
      <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 10 }}>
        {Object.entries(mode.edicts.decrees).map(([id, d]) => {
          const on = active.has(id);
          const name = loc(d.name);
          return (
            <li key={id} className="wf-panel" aria-label={name} style={{ padding: 12, display: "flex", flexDirection: "column", gap: 6 }}>
              <div style={{ display: "flex", alignItems: "baseline", gap: 8 }}>
                <strong>{name}</strong>
                {on && <span className="wf-kicker">{t("realm.edicts.active")}</span>}
                <span className="wf-muted" style={{ marginLeft: "auto", fontSize: 14 }}>{t("realm.edicts.upkeep", { cost: costText(mode, loc, t, view, d.upkeep) })}</span>
              </div>
              <span style={{ fontSize: 15 }}>{loc(d.text)}</span>
              <Button variant={on ? undefined : "primary"} style={{ alignSelf: "flex-end" }} disabled={!canAct || busy} aria-pressed={on} aria-label={t(on ? "realm.edicts.revokeNamed" : "realm.edicts.proclaimNamed", { name })} onClick={() => onCommand({ type: "setDecree", decreeId: id, on: !on })}>
                {t(on ? "realm.edicts.revoke" : "realm.edicts.proclaim")}
              </Button>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
