import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { BattleView, Command, HostCommand, Outcome, PlayerView, Soldier } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { Sheet } from "../components/Sheet.js";
import { useLocalized } from "../state/localized.js";
import { injuryText, unitTypeName } from "./military-text.js";
import { useRolled } from "./useRolled.js";
import { fieldLabel as fieldName } from "../map/field-label.js";

interface Props {
  open: boolean;
  view: PlayerView;
  mode: ModeData;
  busy: boolean;
  lockManualDice: boolean;
  /** Player battle actions are allowed (intermission, active campaign). */
  canFight: boolean;
  onClose(): void;
  onCommand(cmd: Command): void;
  onHostCommand(cmd: HostCommand): void;
  /** Puts the battle into the calendar (spec §9.22). */
  onSchedule?(b: BattleView): void;
}

const totalOf = (b: BattleView) => b.info?.totalPoints ?? Number.MAX_SAFE_INTEGER;

/** All battles of the round, smallest to largest (spec §8 "Battles" window, §9.14). Minimizable: closing keeps the pill. */
export function BattleWindow({ open, view, mode, busy, lockManualDice, canFight, onClose, onCommand, onHostCommand, onSchedule }: Props) {
  const { t } = useTranslation();
  const battles = [...view.battles].sort((a, b) => totalOf(a) - totalOf(b));
  return (
    <Sheet open={open} title={t("battle.title")} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {battles.length === 0 && <p className="wf-muted">{t("battle.empty")}</p>}
        {battles.map((b) => (
          <div key={b.id} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <BattleCard b={b} view={view} mode={mode} busy={busy} lockManualDice={lockManualDice} canFight={canFight} onCommand={onCommand} onHostCommand={onHostCommand} />
            {onSchedule && !b.limited && b.status !== "resolved" && (
              <Button variant="ghost" style={{ alignSelf: "flex-end" }} onClick={() => onSchedule(b)}>
                {t("realm.calendar.schedule")}
              </Button>
            )}
          </div>
        ))}
        <Button variant="ghost" onClick={onClose}>
          {t("battle.minimize")}
        </Button>
      </div>
    </Sheet>
  );
}

function BattleCard({ b, view, mode, busy, lockManualDice, canFight, onCommand, onHostCommand }: Omit<Props, "open" | "onClose"> & { b: BattleView }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const field = view.fields.find((f) => f.id === b.fieldId);
  const neutralName = b.neutralKind ? t(`neutrals.${b.neutralKind}`) : t("battle.neutral");
  const nameOf = (pid: string) => (pid === "neutral" ? neutralName : pid === "draw" ? t("battle.draw") : view.players.find((p) => p.id === pid)?.name ?? pid);
  const colorOf = (pid: string) => view.players.find((p) => p.id === pid)?.color ?? "var(--wf-text-3)";
  const head = (
    <header style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
      <strong style={{ fontFamily: "var(--wf-font-display)", fontSize: 16 }}>⚔ {fieldName(t, loc, mode, field)}</strong>
      <span className="wf-muted" style={{ fontSize: 12 }}>{field && field.terrain !== "unknown" ? loc(mode.terrain[field.terrain]?.name) : ""}</span>
      <span className="wf-mono" style={{ marginLeft: "auto", fontSize: 11, color: b.status === "resolved" ? "var(--wf-good)" : "var(--wf-warn)" }}>{t(`battle.status_${b.status}`)}</span>
    </header>
  );
  if (b.limited) {
    return (
      <article className="wf-panel" data-battle={b.id} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {head}
        <p className="wf-muted" style={{ margin: 0, fontStyle: "italic" }}>{t("battle.notOnly", { players: b.playerIds.map(nameOf).join(", ") })}</p>
      </article>
    );
  }

  const me = view.me?.id;
  const isHost = view.isHost;
  const mySide = b.sides!.find((s) => s.playerId === me);
  const weather = mode.weather[view.weather.current];
  const soldiersOf = (pid: string) => b.sides!.filter((s) => s.playerId === pid).flatMap((s) => s.forceIds.flatMap((id) => b.rosters![id]?.soldiers ?? []));
  const allSoldiers = b.sides!.flatMap((s) => soldiersOf(s.playerId as string));
  const supplyGoods = Object.entries(mode.units.supply.goods);
  const ownBonuses = mySide
    ? supplyGoods
        .filter(([good]) => mySide.forceIds.some((id) => (view.forces.find((f) => f.id === id)?.supply?.[good]?.streak ?? 0) >= mode.units.supply.streakForBonus))
        .map(([, def]) => loc(def.bonus))
    : [];

  return (
    <article className="wf-panel" data-battle={b.id} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {head}
      {b.info && (
        <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>
          {t("battle.size", { size: b.info.size.replace("x", "″ × "), pieces: b.info.terrainPieces, points: b.info.totalPoints })}
        </p>
      )}
      {weather?.battle && <p style={{ margin: 0, fontSize: 13 }}>{t("battle.weather", { text: loc(weather.battle) })}</p>}
      {ownBonuses.length > 0 && <p style={{ margin: 0, fontSize: 13, color: "var(--wf-good)" }}>{t("battle.supplyBonuses", { list: ownBonuses.join(" · ") })}</p>}

      <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(240px, 1fr))", gap: 8 }}>
        {b.sides!.map((side) => {
          const adv = b.info?.advantage[side.playerId];
          const texts = adv ? mode.battle.tacticalAdvantage.filter((x) => x.min <= adv.net).map((x) => loc(x.text)) : [];
          return (
            <section key={side.playerId} style={{ border: "1px solid var(--wf-line-soft)", borderLeft: `3px solid ${colorOf(side.playerId)}`, padding: "6px 8px", opacity: side.retreated ? 0.55 : 1 }}>
              <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
                <strong>{nameOf(side.playerId)}</strong>
                <span className="wf-kicker" style={{ fontSize: 10 }}>{t(`battle.role_${side.role}`)}</span>
                {side.retreated && <span style={{ fontSize: 12, color: "var(--wf-warn)" }}>{t("battle.retreated")}</span>}
                <span className="wf-mono" style={{ marginLeft: "auto", fontSize: 12 }}>{t("battle.points", { n: side.points })}</span>
              </div>
              {adv && (
                <div style={{ fontSize: 12 }}>
                  <span className="wf-mono" style={{ color: adv.net > 0 ? "var(--wf-good)" : adv.net < 0 ? "var(--wf-bad)" : "var(--wf-text-3)" }}>{t("battle.advantage", { n: adv.net > 0 ? `+${adv.net}` : adv.net })}</span>
                  {adv.morale !== undefined && adv.morale !== 0 && (
                    <>
                      {" · "}
                      <span className="wf-mono">{t("battle.morale", { n: adv.morale > 0 ? `+${adv.morale}` : adv.morale })}</span>
                    </>
                  )}
                  {texts.length > 0 && <span className="wf-muted"> · {texts.join(" ")}</span>}
                </div>
              )}
              {side.forceIds.map((id) => {
                const r = b.rosters![id];
                if (!r) return null;
                return (
                  <div key={id} style={{ marginTop: 4 }}>
                    <div style={{ fontSize: 13, fontWeight: 600 }}>{r.name}</div>
                    <ul style={{ listStyle: "none", margin: 0, padding: 0, fontSize: 12 }}>
                      {r.soldiers.map((s) => (
                        <li key={s.id}>
                          {s.name} · {t(`army.kind_${s.kind}`)} · {unitTypeName(mode, loc, s.typeId)}
                          {s.kind === "unit" ? ` · ${t("army.modelCount", { count: s.models })}` : ""} · {s.points}
                          {(s.equipment.length > 0 || s.skills.length > 0) && <span className="wf-muted"> · {[...s.equipment, ...s.skills].map((g) => g.name).join(", ")}</span>}
                          {s.wounds.length > 0 && <span style={{ color: "var(--wf-bad)" }}> · {s.wounds.map((w) => injuryText(mode, loc, w)).join(" ")}</span>}
                          {s.notes && <span className="wf-muted"> · {s.notes}</span>}
                        </li>
                      ))}
                    </ul>
                  </div>
                );
              })}
            </section>
          );
        })}
      </div>

      {b.status === "open" && Object.keys(b.reports ?? {}).length > 0 && (
        <p className="wf-muted" style={{ margin: 0, fontSize: 12 }}>
          {Object.entries(b.reports!)
            .map(([pid, r]) => t("battle.reported", { name: nameOf(pid), winner: nameOf(r.winner) }))
            .join(" · ")}
        </p>
      )}

      {b.status === "open" && canFight && mySide && !mySide.retreated && (
        <>
          <Button
            variant="ghost"
            style={{ alignSelf: "flex-start" }}
            disabled={busy}
            onClick={() => onCommand({ type: "retreat", battleId: b.id })}
          >
            {mySide.role === "attacker" && mode.battle.retreat.attackerAp > 0 ? t("battle.retreatCost", { ap: mode.battle.retreat.attackerAp }) : t("battle.retreat")}
          </Button>
          <ResultForm
            title={t("battle.report")}
            winners={[...b.sides!.filter((s) => !s.retreated).map((s) => s.playerId as string), "draw"]}
            soldiers={soldiersOf(me!)}
            nameOf={nameOf}
            submitLabel={t("battle.sendReport")}
            busy={busy}
            onSubmit={(winner, outcomes) => onCommand({ type: "reportBattle", battleId: b.id, winner, outcomes })}
          />
        </>
      )}
      {isHost && b.status !== "resolved" && (
        <ResultForm
          title={t("battle.hostReport")}
          winners={[...b.sides!.filter((s) => !s.retreated).map((s) => s.playerId as string), "draw"]}
          soldiers={allSoldiers}
          nameOf={nameOf}
          submitLabel={t("battle.decide")}
          busy={busy}
          onSubmit={(winner, outcomes) => onHostCommand({ type: "decideBattle", battleId: b.id, winner, outcomes })}
        />
      )}

      {b.status !== "open" && b.result && <strong style={{ fontSize: 14 }}>{b.result.winner === "draw" ? t("battle.noWinner") : t("battle.winnerIs", { name: nameOf(b.result.winner) })}</strong>}

      {b.status === "decided" && b.fates && Object.keys(b.fates).length > 0 && (
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <span className="wf-kicker" style={{ fontSize: 10 }}>{t("battle.rolls")}</span>
          {Object.entries(b.fates).map(([sid, fate]) => {
            const owner = b.sides!.find((s) => soldiersOf(s.playerId as string).some((x) => x.id === sid))?.playerId;
            const soldier = allSoldiers.find((x) => x.id === sid);
            const mine = owner === me || isHost;
            return (
              <FateRow
                key={sid}
                soldier={soldier}
                fate={fate}
                mode={mode}
                canRoll={mine && (isHost || canFight) && !fate.done}
                lockManualDice={lockManualDice}
                busy={busy}
                onRoll={(value) => {
                  const cmd = { type: "rollFate" as const, battleId: b.id, soldierId: sid, ...(value !== undefined ? { value } : {}) };
                  if (isHost) onHostCommand(cmd);
                  else onCommand(cmd);
                }}
              />
            );
          })}
        </div>
      )}

      {b.status !== "open" &&
        b.result &&
        view.me?.abilities.some((a) => a.id === "last_will") &&
        Object.entries(b.result.outcomes)
          .filter(([sid, outcome]) => outcome === "fallen" && soldiersOf(me!).some((x) => x.id === sid && x.kind === "character" && x.typeId === "mage"))
          .map(([sid]) => <LastWill key={sid} name={allSoldiers.find((x) => x.id === sid)?.name ?? "?"} mode={mode} />)}

      {b.choiceNeeded && (b.result?.winner === me || isHost) && (canFight || isHost) && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 13 }}>{t("battle.choose")}</span>
          {(["takeOver", "plunder"] as const).map((choice) => (
            <Button
              key={choice}
              variant={choice === "takeOver" ? "primary" : "default"}
              disabled={busy}
              onClick={() => (isHost ? onHostCommand({ type: "battleChoice", battleId: b.id, choice }) : onCommand({ type: "battleChoice", battleId: b.id, choice }))}
            >
              {t(`battle.${choice}`)}
            </Button>
          ))}
        </div>
      )}
    </article>
  );
}

function ResultForm({ title, winners, soldiers, nameOf, submitLabel, busy, onSubmit }: { title: string; winners: string[]; soldiers: Soldier[]; nameOf(pid: string): string; submitLabel: string; busy: boolean; onSubmit(winner: string, outcomes: Record<string, Outcome>): void }) {
  const { t } = useTranslation();
  const [winner, setWinner] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});
  return (
    <fieldset style={{ border: "1px solid var(--wf-line-soft)", padding: "8px 10px", margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
      <legend className="wf-kicker" style={{ fontSize: 10, padding: "0 4px" }}>
        {title}
      </legend>
      <div role="radiogroup" aria-label={t("battle.winner")} style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
        {winners.map((w) => (
          <button key={w} type="button" role="radio" aria-checked={winner === w} className={winner === w ? "wf-btn wf-btn-primary" : "wf-btn"} style={{ minHeight: 34 }} onClick={() => setWinner(w)}>
            {nameOf(w)}
          </button>
        ))}
      </div>
      {soldiers.map((s) => {
        const options: Outcome[] = s.kind === "character" ? ["survived", "fallen"] : ["survived", "belowHalf", "destroyed"];
        return (
          <label key={s.id} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
            <span style={{ flex: 1 }}>{s.name}</span>
            <select
              className="wf-input"
              style={{ width: "auto", minHeight: 32 }}
              aria-label={t("battle.outcomeOf", { name: s.name })}
              value={outcomes[s.id] ?? "survived"}
              onChange={(e) => setOutcomes({ ...outcomes, [s.id]: e.target.value as Outcome })}
            >
              {options.map((o) => (
                <option key={o} value={o}>
                  {t(`battle.outcome_${o}`)}
                </option>
              ))}
            </select>
          </label>
        );
      })}
      <Button
        variant="primary"
        style={{ alignSelf: "flex-start" }}
        disabled={busy || !winner}
        onClick={() => onSubmit(winner!, Object.fromEntries(Object.entries(outcomes).filter(([, o]) => o !== "survived")))}
      >
        {submitLabel}
      </Button>
    </fieldset>
  );
}

function FateRow({ soldier, fate, mode, canRoll, lockManualDice, busy, onRoll }: { soldier: Soldier | undefined; fate: { first?: number; second?: number; done: boolean }; mode: ModeData; canRoll: boolean; lockManualDice: boolean; busy: boolean; onRoll(value?: number): void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [manual, setManual] = useState("");
  const name = soldier?.name ?? "?";
  const character = soldier?.kind === "character";
  const die = character ? (fate.first !== undefined ? "2d6" : "d3") : "d6";
  const first = useRolled(fate.first, character ? 3 : 6);
  const second = useRolled(fate.second, 12, 2);
  const results: { key: string; text: string; rolling: boolean }[] = [];
  const firstDie = t(character ? "battle.die_d3" : "battle.die_d6");
  if (first.rolling) results.push({ key: "first", text: `${firstDie} ${first.shown}`, rolling: true });
  else if (fate.first !== undefined) {
    if (character) results.push({ key: "first", text: `${firstDie} ${fate.first}: ${loc(mode.battle.injuries.character.d3.find((e) => e.roll === fate.first)?.text)}`, rolling: false });
    else results.push({ key: "first", text: `${firstDie} ${fate.first}: ${loc(mode.battle.injuries.unit.d6.find((e) => e.rolls.includes(fate.first!))?.text)}`, rolling: false });
  }
  if (second.rolling) results.push({ key: "second", text: `${t("battle.die_2d6")} ${second.shown}`, rolling: true });
  else if (fate.second !== undefined) results.push({ key: "second", text: `${t("battle.die_2d6")} ${fate.second}: ${injuryText(mode, loc, { roll: fate.second })}`, rolling: false });
  return (
    <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 13 }}>
      <strong>{name}</strong>
      {results.map((r) => (
        <span key={r.key} className="wf-muted" aria-busy={r.rolling || undefined}>
          {r.rolling && (
            <span aria-hidden="true" className="wf-die-rolling">
              🎲{" "}
            </span>
          )}
          {r.text}
        </span>
      ))}
      {canRoll && (
        <span style={{ marginLeft: "auto", display: "inline-flex", gap: 6, alignItems: "center" }}>
          <Button variant="primary" style={{ minHeight: 32 }} disabled={busy} aria-label={t("battle.rollFor", { die: t(`battle.die_${die}`), name })} onClick={() => onRoll()}>
            🎲 {t(`battle.die_${die}`)}
          </Button>
          {!lockManualDice && (
            <>
              <input className="wf-input wf-mono" style={{ width: 64, minHeight: 32 }} type="number" inputMode="numeric" aria-label={t("battle.manual", { name })} value={manual} onChange={(e) => setManual(e.target.value)} />
              <Button
                style={{ minHeight: 32 }}
                disabled={busy || manual === ""}
                onClick={() => {
                  onRoll(Math.trunc(Number(manual)));
                  setManual("");
                }}
              >
                {t("battle.enter")}
              </Button>
            </>
          )}
        </span>
      )}
    </div>
  );
}

/** One die from the browser's random source (a table helper: Last Will changes nothing in the game state). */
const d6 = () => (crypto.getRandomValues(new Uint32Array(1))[0]! % 6) + 1;

/** Last Will (0.6.0): a fallen mage of a realm with the ability rolls 2D6 — doubles except double 1 grant one more spell. */
function LastWill({ name, mode }: { name: string; mode: ModeData }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [roll, setRoll] = useState<[number, number] | null>(null);
  const lucky = roll !== null && roll[0] === roll[1] && roll[0] !== 1;
  return (
    <div role="group" aria-label={t("battle.lastWill", { name })} className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 6, padding: 10 }}>
      <strong style={{ fontSize: 13 }}>{t("battle.lastWill", { name })}</strong>
      <span className="wf-muted" style={{ fontSize: 12 }}>{loc(mode.abilities.last_will?.text)}</span>
      {roll ? (
        <span role="status" style={{ fontSize: 13, color: lucky ? "var(--wf-good)" : undefined }}>
          {roll[0]} + {roll[1]}: {t(lucky ? "battle.lastWillYes" : "battle.lastWillNo")}
        </span>
      ) : (
        <Button variant="primary" style={{ minHeight: 32, alignSelf: "flex-start" }} onClick={() => setRoll([d6(), d6()])}>
          <span aria-hidden="true">🎲 </span>
          {t("battle.lastWillRoll")}
        </Button>
      )}
    </div>
  );
}
