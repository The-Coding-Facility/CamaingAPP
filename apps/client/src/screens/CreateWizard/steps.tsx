import type { ModeSummary } from "@warforge/shared";
import { useTranslation } from "react-i18next";
import { Button } from "../../components/Button.js";
import { FieldGrid, NumberField, SelectField, TextField } from "../../components/Fields.js";
import { Toggle } from "../../components/Toggle.js";
import { PLAYER_COLORS } from "../../state/colors.js";
import { useLocalized } from "../../state/localized.js";
import { effectivePlayers, factionChoices, keyParams, weightKeysOf, type FieldError, type Toggles, type WizardState } from "./state.js";

export interface StepProps {
  s: WizardState;
  set(patch: Partial<WizardState>): void;
  errors: Record<string, FieldError>;
  modes: ModeSummary[];
  mode: ModeSummary | undefined;
  local: boolean;
  chooseMode(id: string): void;
}

function useErr(errors: Record<string, FieldError>) {
  const { t } = useTranslation();
  return (k: string) => (errors[k] ? t(errors[k]!.key, errors[k]!.params ?? {}) : null);
}

/** 0.12.0: the mode a mode key belongs to ("burning-worlds@0.1.0" → "burning-worlds"). */
const baseOf = (key: string) => key.split("@")[0]!;

export function StepDetails({ s, set, errors, modes, mode, chooseMode }: StepProps) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const name = s.name.trim();
  // One entry per mode (its newest version); older versions of the chosen mode in a list below (0.12.0).
  const newest = modes.filter((m) => m.latest !== false || !modes.some((o) => o.latest !== false && baseOf(o.id) === baseOf(m.id)));
  const versions = modes.filter((m) => baseOf(m.id) === baseOf(s.modeId));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <TextField label={t("wizard.name")} value={s.name} maxLength={60} onChange={(name) => set({ name })} hint={t("wizard.nameHint")} error={name.length > 0 && errors.name ? t("wizard.nameHint") : null} />
      <div>
        <p className="wf-label">{t("wizard.mode")}</p>
        <div role="radiogroup" aria-label={t("wizard.mode")} style={{ display: "grid", gap: 10 }}>
          {newest.map((m) => (
            <label key={m.id} className="wf-panel" style={{ display: "flex", gap: 12, alignItems: "center", cursor: "pointer", outline: baseOf(s.modeId) === baseOf(m.id) ? "2px solid var(--wf-accent)" : undefined }}>
              <input type="radio" name="mode" checked={baseOf(s.modeId) === baseOf(m.id)} onChange={() => chooseMode(m.id)} style={{ accentColor: "var(--wf-accent)" }} />
              <span style={{ display: "flex", flexDirection: "column", gap: 2, flex: 1 }}>
                <strong style={{ fontFamily: "var(--wf-font-display)", fontSize: 18 }}>{loc(m.name)}</strong>
                <span className="wf-muted" style={{ fontSize: 13 }}>
                  v{m.version} · {t("wizard.factionCount", { count: m.factions.length })}
                </span>
              </span>
              {m.wip && (
                <span className="wf-badge" style={{ color: "var(--wf-warn)" }}>
                  {t("wizard.wip")}
                </span>
              )}
            </label>
          ))}
        </div>
        {/* 0.12.0: a mode with map variants asks for the map first (Burning Worlds: Standard or Burned). */}
        {(mode?.mapVariants?.length ?? 0) > 0 && (
          <div role="radiogroup" aria-label={t("wizard.mapVariant")} style={{ display: "flex", flexDirection: "column", gap: 6, marginTop: 12 }}>
            <p className="wf-label" style={{ margin: 0 }}>{t("wizard.mapVariant")}</p>
            {[{ id: "standard", name: null as null | ModeSummary["name"], hint: undefined as ModeSummary["name"] | undefined }, ...mode!.mapVariants!].map((v, i) => (
              <label key={v.id} style={{ display: "flex", gap: 10, alignItems: "baseline", cursor: "pointer" }}>
                <input type="radio" name="mapVariant" checked={s.map.variant === i} onChange={() => set({ map: { ...s.map, variant: i } })} style={{ accentColor: "var(--wf-accent)" }} />
                <span style={{ display: "flex", flexDirection: "column", gap: 2 }}>
                  <span>{v.name ? loc(v.name) : t("wizard.mapStandard")}</span>
                  {v.hint && <span className="wf-muted" style={{ fontSize: 13 }}>{loc(v.hint)}</span>}
                </span>
              </label>
            ))}
          </div>
        )}
        {versions.length > 1 && (
          <label style={{ display: "flex", flexDirection: "column", gap: 4, marginTop: 10 }}>
            <span className="wf-label">{t("wizard.version")}</span>
            <select className="wf-input" value={s.modeId} onChange={(e) => chooseMode(e.target.value)}>
              {versions.map((v) => (
                <option key={v.id} value={v.id}>
                  {v.latest === false ? `v${v.version}` : t("wizard.newestVersion", { version: v.version })}
                </option>
              ))}
            </select>
          </label>
        )}
      </div>
    </div>
  );
}

const TOGGLES: (keyof Toggles)[] = ["fogOfWar", "visibleBattles", "randomSpawn", "allowDuplicateFactions", "lockManualDice", "randomEvents", "teams", "advancedDiplomacy", "inactiveHost"];
const HINTS: Partial<Record<keyof Toggles, string>> = { fogOfWar: "wizard.fogOfWarHint", lockManualDice: "wizard.lockManualDiceHint", inactiveHost: "wizard.inactiveHostHint" };

export function StepRules({ s, set, errors, local, mode }: StepProps) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const err = useErr(errors);
  // 0.10.0: the wagon start, named with the mode's own words ("Wagon (+50 % Gold)", "Colony ship (+50 % Credits)").
  const wagon = mode?.wagon;
  const wagonName = (s.labels.wagon?.trim() || loc(mode?.labels?.wagon)) ?? "";
  const goldName = (s.labels.gold?.trim() || loc(mode?.labels?.gold)) ?? "";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <FieldGrid>
        {!local && <NumberField label={t("wizard.playerCount")} value={s.playerCount} min={1} max={25} onChange={(playerCount) => set({ playerCount })} error={err("playerCount")} />}
        <NumberField label={t("wizard.apPerRound")} value={s.apPerRound} min={1} max={10} onChange={(apPerRound) => set({ apPerRound })} error={err("apPerRound")} />
        <NumberField label={t("wizard.maxAp")} value={s.maxAp} min={1} max={30} onChange={(maxAp) => set({ maxAp })} error={err("maxAp")} />
        <NumberField label={t("wizard.startingGold")} value={s.startingGold} min={0} onChange={(startingGold) => set({ startingGold })} error={err("startingGold")} />
        {mode?.merchants !== false && <NumberField label={t("wizard.merchantThreshold")} value={s.merchantThreshold} min={0} onChange={(merchantThreshold) => set({ merchantThreshold })} error={err("merchantThreshold")} hint={t("wizard.merchantHint")} />}
      </FieldGrid>
      <FieldGrid>
        <SelectField label={t("wizard.victory")} value={s.victory} onChange={(victory) => set({ victory })} options={(["annihilation", "domination", "roundLimit", "host"] as const).map((v) => ({ value: v, label: t(`wizard.victory_${v}`) }))} />
        {s.victory === "domination" && <NumberField label={t("wizard.dominationPct")} value={s.dominationPct} min={10} max={100} onChange={(dominationPct) => set({ dominationPct })} error={err("dominationPct")} />}
        {s.victory === "roundLimit" && <NumberField label={t("wizard.roundLimit")} value={s.roundLimit} min={1} max={500} onChange={(roundLimit) => set({ roundLimit })} error={err("roundLimit")} />}
        <SelectField label={t("wizard.campaignTheme")} value={s.campaignTheme} onChange={(campaignTheme) => set({ campaignTheme })} options={(["player", "fantasy", "scifi"] as const).map((v) => ({ value: v, label: t(`wizard.theme_${v}`) }))} />
        <SelectField
          label={t("wizard.startVariant")}
          value={s.startVariant}
          onChange={(startVariant) => set({ startVariant })}
          options={[
            { value: "castle", label: t("wizard.start_castle") },
            { value: "wagon", label: t("wizard.start_wagon", { name: wagonName, pct: wagon?.goldBonusPct ?? 0, gold: goldName }), disabled: !wagon },
          ]}
        />
        {s.startVariant === "wagon" && wagon && <p className="wf-muted" style={{ margin: 0, fontSize: 13, gridColumn: "1 / -1" }}>{t("wizard.wagonHint", { name: wagonName, rounds: wagon.settleRounds })}</p>}
      </FieldGrid>
      <div>
        {TOGGLES.filter((k) => k !== "advancedDiplomacy" || mode?.diplomacy !== false).map((k) => (
          <Toggle key={k} label={t(`wizard.${k}`)} hint={HINTS[k] ? t(HINTS[k]!) : undefined} checked={s[k]} onChange={(v) => set({ [k]: v } as Partial<WizardState>)} />
        ))}
        <Toggle label={t("wizard.purchaseApproval")} hint={t("wizard.purchaseApprovalHint")} checked={s.purchaseApproval} onChange={(purchaseApproval) => set({ purchaseApproval })} />
        {(mode?.missions?.length ?? 0) > 0 && (
          <Toggle label={t("wizard.startMissions")} hint={t("wizard.startMissionsHint")} checked={s.startMissions.enabled} onChange={(enabled) => set({ startMissions: { ...s.startMissions, enabled } })} />
        )}
      </div>
      {s.startMissions.enabled && mode?.missions && <MissionPicker s={s} set={set} missions={mode.missions} error={err("missions")} choicesError={err("missionChoices")} />}
    </div>
  );
}

/** Start missions: which ones are on offer (all by default) and how many each player chooses from. */
function MissionPicker({ s, set, missions, error, choicesError }: { s: WizardState; set(p: Partial<WizardState>): void; missions: NonNullable<ModeSummary["missions"]>; error: string | null; choicesError: string | null }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const sm = s.startMissions;
  const toggle = (id: string, on: boolean) => set({ startMissions: { ...sm, left: on ? sm.left.filter((x) => x !== id) : [...sm.left, id] } });
  return (
    <div className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <NumberField label={t("wizard.missionChoices")} value={sm.choices} min={2} max={4} onChange={(choices) => set({ startMissions: { ...sm, choices } })} error={choicesError} />
      <fieldset style={{ border: 0, padding: 0, margin: 0, display: "grid", gap: 4, gridTemplateColumns: "repeat(auto-fill, minmax(180px, 1fr))" }} aria-label={t("wizard.missionsOffered")}>
        <legend className="wf-kicker" style={{ marginBottom: 6 }}>{t("wizard.missionsOffered")}</legend>
        {missions.map((m) => (
          <label key={m.id} style={{ display: "flex", alignItems: "center", gap: 8, cursor: "pointer", minHeight: 36 }}>
            <input type="checkbox" checked={!sm.left.includes(m.id)} onChange={(e) => toggle(m.id, e.target.checked)} style={{ accentColor: "var(--wf-accent)", width: 18, height: 18 }} />
            {loc(m.name)}
          </label>
        ))}
      </fieldset>
      {error && <p style={{ margin: 0, color: "var(--wf-accent)" }}>{error}</p>}
    </div>
  );
}

export function StepMapKey({ s, set, errors }: StepProps) {
  const { t } = useTranslation();
  const err = useErr(errors);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <TextField label={t("wizard.mapKeyLabel")} mono value={s.mapKey} placeholder="MAP-XXXXX-XXXXX-XXXXX-XXXXX" onChange={(mapKey) => set({ mapKey })} hint={t("wizard.mapKeyHint")} error={err("mapKey")} />
      {keyParams(s.mapKey) && (
        <p className="wf-badge" role="status">
          {t("wizard.mapKeyLocked")}
        </p>
      )}
    </div>
  );
}

export function StepLabels({ s, set, mode }: StepProps) {
  const { t } = useTranslation();
  const loc = useLocalized();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <p className="wf-muted" style={{ margin: 0 }}>
        {t("wizard.labelsHint")}
      </p>
      <FieldGrid>
        {Object.entries(mode?.labels ?? {}).map(([key, def]) => (
          <TextField key={key} label={loc(def)} placeholder={loc(def)} maxLength={40} value={s.labels[key] ?? ""} onChange={(v) => set({ labels: { ...s.labels, [key]: v } })} />
        ))}
      </FieldGrid>
    </div>
  );
}

export function StepMap({ s, set, errors, mode }: StepProps) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const err = useErr(errors);
  const locked = keyParams(s.mapKey, mode);
  // The mode's own words (Starfall: planets, extra routes …), else the defaults.
  const word = (k: "hexCount" | "rivers" | "ruins" | "camps") => (mode?.mapgenLabels?.[k] ? loc(mode.mapgenLabels[k]) : t(`wizard.${k}`));
  const m = locked ? { ...s.map, ...locked, variant: locked.variant ?? 0, openPct: locked.openPct ?? s.map.openPct } : s.map;
  // 0.12.0: a map variant has no rivers, no ruins switch and no terrain mix, but a share of open land.
  const variant = m.variant > 0 ? mode?.mapVariants?.[m.variant - 1] : undefined;
  const shown = new Set((mode?.wizard ?? ["hexCount", "rivers", "ruins", "camps", "weights"]).filter((k) => !variant || k === "hexCount" || k === "camps"));
  const [min, max] = mode?.mapgenLimits.hexCount ?? [2, 1000];
  const setMap = (patch: Partial<WizardState["map"]>) => set({ map: { ...s.map, ...patch } });
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      {locked && (
        <p className="wf-badge" role="status">
          {t("wizard.mapKeyLocked")}
        </p>
      )}
      <FieldGrid>
        {shown.has("hexCount") && <NumberField label={word("hexCount")} value={m.hexCount} min={min} max={max} disabled={!!locked} onChange={(hexCount) => setMap({ hexCount })} error={err("hexCount")} hint={t("wizard.rangeError", { min, max })} />}
        {shown.has("rivers") && <NumberField label={word("rivers")} value={m.rivers} min={0} max={15} disabled={!!locked} onChange={(rivers) => setMap({ rivers })} error={err("rivers")} />}
      </FieldGrid>
      {variant && (
        <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <span className="wf-label" aria-hidden="true">{t("wizard.openShare", { open: loc(variant.open) })}</span>
          <span style={{ display: "grid", gridTemplateColumns: "1fr 48px", alignItems: "center", gap: 10 }}>
            <input type="range" aria-label={t("wizard.openShare", { open: loc(variant.open) })} min={0} max={100} step={5} value={m.openPct} disabled={!!locked} onChange={(e) => setMap({ openPct: Number(e.target.value) })} style={{ accentColor: "var(--wf-accent)" }} />
            <span className="wf-mono" style={{ textAlign: "right" }}>{m.openPct} %</span>
          </span>
          <span className="wf-muted" style={{ fontSize: 13 }}>{t("wizard.openShareHint", { open: loc(variant.open), clusters: loc(variant.clusters) })}</span>
        </div>
      )}
      <div>
        {shown.has("ruins") && <Toggle label={word("ruins")} checked={m.ruins} onChange={(ruins) => !locked && setMap({ ruins })} />}
        {shown.has("camps") && <Toggle label={word("camps")} checked={m.camps} onChange={(camps) => !locked && setMap({ camps })} />}
        {/* 0.12.0: neutral armies and bases are a world setting, not part of the map key. */}
        <Toggle label={t("wizard.neutrals")} hint={t("wizard.neutralsHint")} checked={s.neutrals.enabled} onChange={(enabled) => set({ neutrals: { ...s.neutrals, enabled } })} />
      </div>
      {s.neutrals.enabled && (
        <FieldGrid>
          <NumberField label={t("wizard.neutralChance")} value={s.neutrals.chancePct} min={0} max={100} onChange={(chancePct) => set({ neutrals: { ...s.neutrals, chancePct } })} error={err("neutralChance")} hint={t("wizard.neutralChanceHint")} />
        </FieldGrid>
      )}
      {shown.has("weights") && (
        <fieldset style={{ border: 0, padding: 0, margin: 0 }} disabled={!!locked}>
          <legend className="wf-label">{t("wizard.weights")}</legend>
          <p className="wf-muted" style={{ margin: "0 0 8px", fontSize: 13 }}>
            {t("wizard.weightHint")}
          </p>
          {weightKeysOf(mode).map((k) => (
            <label key={k} style={{ display: "grid", gridTemplateColumns: "120px 1fr 36px", alignItems: "center", gap: 10, minHeight: 40 }}>
              <span>{mode?.terrainNames?.[k] ? loc(mode.terrainNames[k]) : t(`terrain.${k}`)}</span>
              <input type="range" min={0} max={31} value={m.weights[k] ?? 0} onChange={(e) => setMap({ weights: { ...s.map.weights, [k]: Number(e.target.value) } })} style={{ accentColor: "var(--wf-accent)" }} />
              <span className="wf-mono" style={{ textAlign: "right" }}>
                {m.weights[k] ?? 0}
              </span>
            </label>
          ))}
        </fieldset>
      )}
    </div>
  );
}

export function StepPlayers({ s, set, errors, mode }: StepProps) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const err = useErr(errors);
  const factions = factionChoices(s, mode);
  // Created factions (0.12.0) replace the mode's: players keep a faction that is still on offer.
  const players = effectivePlayers(s, mode);
  const update = (i: number, patch: Partial<WizardState["players"][number]>) => set({ players: players.map((p, j) => (j === i ? { ...p, ...patch } : p)) });
  const add = () => {
    const usedColors = new Set(s.players.map((p) => p.color));
    const usedFactions = new Set(players.map((p) => p.factionId));
    set({
      players: [...players, { name: "", factionId: factions.find((f) => !usedFactions.has(f.id))?.id ?? factions[0]?.id ?? "", color: PLAYER_COLORS.find((c) => !usedColors.has(c)) ?? PLAYER_COLORS[0] }],
    });
  };
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <div role="radiogroup" aria-label={t("wizard.playStyle")} style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fit, minmax(200px, 1fr))" }}>
        {([false, true] as const).map((pp) => (
          <label key={String(pp)} className="wf-panel" style={{ display: "flex", gap: 8, cursor: "pointer", outline: s.passAndPlay === pp ? "2px solid var(--wf-accent)" : undefined }}>
            <input type="radio" name="play-style" aria-label={t(pp ? "wizard.passAndPlay" : "wizard.freeSwitch")} checked={s.passAndPlay === pp} onChange={() => set({ passAndPlay: pp })} style={{ accentColor: "var(--wf-accent)" }} />
            <span style={{ display: "flex", flexDirection: "column" }}>
              <strong>{t(pp ? "wizard.passAndPlay" : "wizard.freeSwitch")}</strong>
              <span className="wf-muted" style={{ fontSize: 13 }}>{t(pp ? "wizard.passAndPlayHint" : "wizard.freeSwitchHint")}</span>
            </span>
          </label>
        ))}
      </div>
      <p className="wf-muted" style={{ margin: 0 }}>
        {t("wizard.playersHint")}
      </p>
      {players.map((p, i) => (
        <div key={i} className="wf-panel" style={{ display: "grid", gap: 10 }}>
          <TextField label={`${t("wizard.playerName")} ${i + 1}`} value={p.name} placeholder={t("wizard.playerNameDefault", { n: i + 1 })} maxLength={32} onChange={(name) => update(i, { name })} />
          <SelectField label={t("wizard.faction")} value={p.factionId} onChange={(factionId) => update(i, { factionId })} options={factions.map((f) => ({ value: f.id, label: loc(f.name) }))} />
          <div role="radiogroup" aria-label={`${t("wizard.color")} ${i + 1}`} style={{ display: "flex", flexWrap: "wrap", gap: 8 }}>
            {PLAYER_COLORS.map((c) => (
              <label key={c} style={{ cursor: "pointer" }}>
                <input type="radio" name={`color-${i}`} aria-label={c} checked={p.color === c} onChange={() => update(i, { color: c })} style={{ position: "absolute", opacity: 0, width: 1, height: 1 }} />
                <span aria-hidden="true" style={{ display: "block", width: 30, height: 30, borderRadius: "50%", background: c, boxShadow: p.color === c ? "0 0 0 3px var(--wf-surface), 0 0 0 5px var(--wf-accent)" : "inset 0 0 0 1px rgba(0,0,0,.3)" }} />
              </label>
            ))}
          </div>
          {s.passAndPlay && (
            <TextField label={`${t("wizard.pin")} ${i + 1}`} hint={t("wizard.pinHint")} value={p.pin ?? ""} inputMode="numeric" maxLength={4} autoComplete="off" onChange={(pin) => update(i, { pin: pin.replace(/\D/g, "").slice(0, 4) })} />
          )}
          {s.players.length > 2 && (
            <Button variant="ghost" onClick={() => set({ players: s.players.filter((_, j) => j !== i) })}>
              {t("wizard.removePlayer")}
            </Button>
          )}
        </div>
      ))}
      {s.players.length < 8 && <Button onClick={add}>{t("wizard.addPlayer")}</Button>}
      {["names", "factions", "colors", "count", "pins"].map((k) => err(k) && <p key={k} className="wf-error">{err(k)}</p>)}
    </div>
  );
}
