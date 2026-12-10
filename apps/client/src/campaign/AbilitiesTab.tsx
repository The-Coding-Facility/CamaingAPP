import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Command, PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { Sheet } from "../components/Sheet.js";
import { useLocalized } from "../state/localized.js";
import { amountsText } from "./economy-text.js";

interface Props {
  view: PlayerView;
  mode: ModeData;
  canAct: boolean;
  busy: boolean;
  onCommand(cmd: Command): void;
  onOpenResearch(): void;
}

/** Realm › Abilities (spec §9.12): what research unlocked; active abilities are used here. */
export function AbilitiesTab({ view, mode, canAct, busy, onCommand, onOpenResearch }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [using, setUsing] = useState<string | null>(null);
  const me = view.me;
  const nameOf = (pid: string) => view.players.find((p) => p.id === pid)?.name ?? pid;

  const bans = view.bans.map((b) => {
    const key = b.kind === "rumor" ? (b.target === me?.id ? "abilities.rumorOnYou" : "abilities.rumorBy") : b.target === me?.id ? "abilities.ceasefireOnYou" : "abilities.ceasefireBy";
    return { key: `${b.kind}-${b.by}-${b.target}`, text: t(key, { by: nameOf(b.by), target: nameOf(b.target), round: b.untilRound }) };
  });

  const abilities = me?.abilities ?? [];
  const def = using ? mode.abilities[using] : null;
  const armies = me ? view.forces.filter((f) => f.ownerId === me.id && f.shape === "square") : [];
  const realms = view.players.filter((p) => p.id !== me?.id && !p.eliminated);
  const use = (extra: { forceId?: string; targetId?: string }) => {
    if (!using) return;
    onCommand({ type: "useAbility", abilityId: using, ...extra });
    setUsing(null);
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {bans.length > 0 && (
        <section className="wf-panel" aria-label={t("abilities.inForce")} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
          <h3 className="wf-kicker" style={{ margin: 0 }}>{t("abilities.inForce")}</h3>
          {bans.map((b) => (
            <p key={b.key} style={{ margin: 0 }}>
              {b.text}
            </p>
          ))}
        </section>
      )}
      {me && abilities.length === 0 && (
        <section className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 8, alignItems: "flex-start" }}>
          <p style={{ margin: 0 }}>{t("abilities.none")}</p>
          <Button onClick={onOpenResearch}>{t("abilities.openResearch")}</Button>
        </section>
      )}
      {abilities.map((a) => {
        const d = mode.abilities[a.id];
        if (!d) return null;
        const name = loc(d.name);
        return (
          <article key={a.id} aria-label={name} className="wf-panel wf-ability" data-active={a.active || undefined} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <header style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
              <strong style={{ flex: 1, fontSize: 16 }}>{name}</strong>
              {a.active ? (
                <span className="wf-mono" style={{ fontSize: 12 }}>
                  {amountsText(mode, loc, d.cost ?? {})}
                  {d.cooldown ? ` · ${t("abilities.cooldown", { count: d.cooldown })}` : ""}
                </span>
              ) : (
                <span style={{ fontSize: 12, color: "var(--wf-good)" }}>{t("abilities.passive")}</span>
              )}
            </header>
            <p className="wf-muted" style={{ margin: 0, fontSize: 14 }}>{loc(d.text)}</p>
            {a.active && a.readyFromRound !== null && <span style={{ fontSize: 13, color: "var(--wf-warn)" }}>{t("abilities.readyIn", { round: a.readyFromRound })}</span>}
            {a.active && a.readyFromRound === null && canAct && (
              <Button variant="primary" style={{ alignSelf: "flex-start" }} disabled={busy} onClick={() => setUsing(a.id)}>
                {t("abilities.use", { name })}
              </Button>
            )}
          </article>
        );
      })}
      <Sheet open={!!using} title={def ? loc(def.name) : ""} onClose={() => setUsing(null)}>
        {using === "forced_march" ? (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p className="wf-muted" style={{ margin: 0 }}>{t("abilities.pickArmy")}</p>
            {armies.length === 0 && <p style={{ margin: 0 }}>{t("abilities.noArmy")}</p>}
            {armies.map((f) => (
              <Button key={f.id} block disabled={busy} onClick={() => use({ forceId: f.id })}>
                {f.name ?? f.id}
              </Button>
            ))}
          </div>
        ) : (
          <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <p className="wf-muted" style={{ margin: 0 }}>{t("abilities.pickRealm")}</p>
            {realms.map((p) => (
              <Button key={p.id} block disabled={busy} onClick={() => use({ targetId: p.id })}>
                <span aria-hidden="true" style={{ display: "inline-block", width: 10, height: 10, borderRadius: "50%", background: p.color, marginRight: 8 }} />
                {p.name}
              </Button>
            ))}
          </div>
        )}
      </Sheet>
    </div>
  );
}
