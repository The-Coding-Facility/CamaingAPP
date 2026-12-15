import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import type { Command, ForceView, HostCommand, PlayerView, Soldier } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { NumberField, SelectField, TextField } from "../components/Fields.js";
import { useLocalized } from "../state/localized.js";
import { forceName, injuryText, unitTypeName } from "./military-text.js";
import { RecruitPanel } from "./RecruitPanel.js";
import { SoldierEditor } from "./SoldierEditor.js";
import { fieldLabel as fieldName } from "../map/field-label.js";
import { modeHas } from "./mode-pages.js";
import { UpgradeSheet } from "./UpgradeSheet.js";
import { PriceListCard } from "./PriceListCard.js";

interface Props {
  view: PlayerView;
  mode: ModeData;
  canAct: boolean;
  busy: boolean;
  onCommand(cmd: Command): void;
  onHostCommand(cmd: HostCommand): void;
  /** Opens the recruit form preselected for a site (set from the map). */
  recruitAt?: { fieldId: string; siteId: string } | null;
  onRecruitShown?(): void;
}

/** Map shape of a force: circle (single), triangle (horde), square (army). */
export function ShapeMark({ shape, color }: { shape: ForceView["shape"]; color: string }) {
  const p = { fill: color, stroke: "var(--wf-text)", strokeWidth: 1.2 };
  return (
    <svg width="18" height="18" viewBox="-10 -10 20 20" aria-hidden="true" style={{ flex: "none" }}>
      {shape === "circle" && <circle r="7" {...p} />}
      {shape === "square" && <rect x="-7" y="-7" width="14" height="14" {...p} />}
      {shape === "triangle" && <polygon points="0,-8 8,6.5 -8,6.5" {...p} />}
    </svg>
  );
}

function Card({ title, right, label, children }: { title: ReactNode; right?: ReactNode; label?: string; children: ReactNode }) {
  return (
    <section className="wf-panel" aria-label={label} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <header style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <h3 className="wf-kicker" style={{ margin: 0, flex: 1 }}>
          {title}
        </h3>
        {right}
      </header>
      {children}
    </section>
  );
}

/** Armies (spec §8): army manager with merge, split, recruit and orders; the host sees and edits every realm's armies. */
export function ArmiesTab(props: Props) {
  return props.view.me ? <PlayerArmies {...props} /> : <HostArmies {...props} />;
}

function SoldierLine({ s, mode, select, edit, upgrade }: { s: Soldier; mode: ModeData; select?: { checked: boolean; disabled: boolean; onChange(v: boolean): void }; edit?: () => void; upgrade?: () => void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  return (
    <li style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", padding: "4px 0", borderTop: "1px solid var(--wf-line-soft)", opacity: s.unavailableRounds ? 0.6 : 1 }}>
      {select && <input type="checkbox" aria-label={t("army.selectSoldier", { name: s.name })} checked={select.checked} disabled={select.disabled} onChange={(e) => select.onChange(e.target.checked)} />}
      <span style={{ fontWeight: 600 }}>{s.name}</span>
      <span className="wf-muted" style={{ fontSize: 12 }}>
        {t(`army.kind_${s.kind}`)}
        {s.heroType ? ` · ${s.heroType}` : ""} · {unitTypeName(mode, loc, s.typeId)}
        {s.kind === "unit" ? ` · ${t("army.modelCount", { count: s.models })}` : ""}
      </span>
      <span className="wf-mono" style={{ fontSize: 12, marginLeft: "auto" }}>
        {t("army.points", { n: s.points })}
      </span>
      {(s.unavailableRounds || s.wounds.length > 0 || s.experience) && (
        <span style={{ flexBasis: "100%", display: "flex", gap: 8, flexWrap: "wrap", fontSize: 12 }}>
          {!!s.unavailableRounds && <span style={{ color: "var(--wf-warn)" }}>{t("army.unavailable", { count: s.unavailableRounds })}</span>}
          {s.wounds.map((w, i) => (
            <span key={i} style={{ color: "var(--wf-bad)" }} title={injuryText(mode, loc, w)}>
              ✚ {injuryText(mode, loc, w)}
              {w.roundsLeft != null ? ` (${w.roundsLeft})` : ""}
            </span>
          ))}
          {!!s.experience && <span style={{ color: "var(--wf-good)" }}>{t("army.experience", { n: s.experience })}</span>}
        </span>
      )}
      {(s.equipment.length > 0 || s.skills.length > 0) && (
        <span className="wf-muted" style={{ flexBasis: "100%", fontSize: 12 }}>
          {[...s.equipment, ...s.skills].map((g) => g.name).join(" · ")}
        </span>
      )}
      {edit && (
        <Button variant="ghost" style={{ minHeight: 28, fontSize: 12, padding: "0 8px" }} aria-label={t("army.edit", { name: s.name })} onClick={edit}>
          ✎
        </Button>
      )}
      {upgrade && (
        <Button variant="ghost" style={{ minHeight: 28, fontSize: 12, padding: "0 8px" }} aria-label={t("upgrade.title", { name: s.name })} onClick={upgrade}>
          +
        </Button>
      )}
    </li>
  );
}

function PlayerArmies({ view, mode, canAct, busy, onCommand, recruitAt, onRecruitShown }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const me = view.me!;
  const [sub, setSub] = useState<"forces" | "orders">("forces");
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const [newName, setNewName] = useState("");
  const [recruitOpen, setRecruitOpen] = useState(false);
  const [renaming, setRenaming] = useState<{ id: string; name: string } | null>(null);
  const [upgrading, setUpgrading] = useState<{ forceId: string; soldier: Soldier } | null>(null);
  const forces = view.forces.filter((f) => f.ownerId === me.id);
  const color = view.players.find((p) => p.id === me.id)?.color ?? "var(--wf-accent)";
  const fieldLabel = (id: string) => fieldName(t, loc, mode, view.fields.find((x) => x.id === id));

  const open = recruitOpen || !!recruitAt;
  const picked = forces.flatMap((f) => (f.soldiers ?? []).filter((s) => selected.has(s.id)).map((s) => ({ f, s })));
  const pickedForces = new Set(picked.map((x) => x.f.id));
  const pickedFields = new Set(picked.map((x) => x.f.fieldId));
  const one = picked[0]?.f;
  const canSplit = picked.length > 0 && pickedForces.size === 1 && !!one && picked.length < (one.soldiers?.length ?? 0) && (one.plannedPath?.length ?? 0) === 0 && !one.merging;
  const canMerge = picked.length > 0 && pickedForces.size >= 2 && pickedFields.size === 1 && picked.every((x) => (x.f.plannedPath?.length ?? 0) === 0 && !x.f.merging);
  const toggle = (id: string, on: boolean) => {
    const next = new Set(selected);
    if (on) next.add(id);
    else next.delete(id);
    setSelected(next);
  };
  const done = () => {
    setSelected(new Set());
    setNewName("");
  };
  const goods = Object.entries(mode.units.supply.goods);
  const need = mode.units.supply.streakForBonus;

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <section className="wf-panel" style={{ display: "flex", alignItems: "center", gap: 10, flexWrap: "wrap" }}>
        {modeHas(mode, "population") && <span className="wf-mono" style={{ fontSize: 13 }}>{t("army.armyPop", { n: me.economy.population.army })}</span>}
        <span className="wf-muted" style={{ fontSize: 12 }}>
          {t("army.limits")}:{" "}
          {Object.entries(me.unitLimits)
            .filter(([, l]) => l.limit > 0 || l.used > 0)
            .map(([type, l]) => `${unitTypeName(mode, loc, type)} ${l.used}/${l.limit}`)
            .join(" · ")}
        </span>
        {canAct && (
          <Button variant="primary" style={{ marginLeft: "auto" }} disabled={busy || me.recruitSites.length === 0} onClick={() => setRecruitOpen(true)}>
            {t("army.recruit")}
          </Button>
        )}
      </section>

      <div role="tablist" aria-label={t("campaign.armies")} style={{ display: "flex", gap: 6 }}>
        {(["forces", "orders"] as const).map((k) => (
          <button key={k} type="button" role="tab" aria-selected={sub === k} className={sub === k ? "wf-btn wf-btn-primary" : "wf-btn"} style={{ flex: 1, minHeight: 36 }} onClick={() => setSub(k)}>
            {t(`army.${k}`)}
          </button>
        ))}
      </div>

      {sub === "forces" && (
        <>
          {forces.length === 0 && <p className="wf-muted">{t("army.noForces")}</p>}
          {forces.map((f) => (
            <Card
              key={f.id}
              label={forceName(mode, loc, f)}
              title={
                <span style={{ display: "inline-flex", alignItems: "center", gap: 8 }}>
                  <ShapeMark shape={f.shape} color={color} />
                  {forceName(mode, loc, f)}
                </span>
              }
              right={
                <span className="wf-muted wf-mono" style={{ fontSize: 12 }}>
                  {fieldLabel(f.fieldId)} · {t("army.points", { n: f.points ?? 0 })}
                  {f.merging ? ` · ${t("army.merging")}` : ""}
                </span>
              }
            >
              {renaming?.id === f.id ? (
                <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
                  <div style={{ flex: 1 }}>
                    <TextField label={t("army.name")} value={renaming.name} maxLength={60} onChange={(v) => setRenaming({ id: f.id, name: v })} />
                  </div>
                  <Button
                    disabled={busy || !renaming.name.trim()}
                    onClick={() => {
                      onCommand({ type: "renameForce", forceId: f.id, name: renaming.name.trim() });
                      setRenaming(null);
                    }}
                  >
                    {t("army.save")}
                  </Button>
                </div>
              ) : (
                canAct && (
                  <Button variant="ghost" style={{ alignSelf: "flex-start", minHeight: 28, fontSize: 12 }} onClick={() => setRenaming({ id: f.id, name: f.name ?? "" })}>
                    {t("army.rename")}
                  </Button>
                )
              )}
              <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                {(f.soldiers ?? []).map((s) => (
                  <SoldierLine key={s.id} s={s} mode={mode} select={canAct ? { checked: selected.has(s.id), disabled: busy, onChange: (v) => toggle(s.id, v) } : undefined} upgrade={canAct && !busy ? () => setUpgrading({ forceId: f.id, soldier: s }) : undefined} />
                ))}
              </ul>
              {mode.units.foodShips && f.kind !== "wagon" && <ShipsLine f={f} forces={forces} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} />}
              {(f.soldiers?.length ?? 0) > 0 && (
              <div style={{ display: "flex", flexWrap: "wrap", gap: 6, alignItems: "center", fontSize: 12 }}>
                <span className="wf-kicker" style={{ fontSize: 10 }}>{t("army.supply")}</span>
                {goods.map(([good, def]) => {
                  const sup = f.supply?.[good];
                  const on = !!sup?.on;
                  const streak = sup?.streak ?? 0;
                  return (
                    <label key={good} title={streak >= need ? t("army.supplyBonus", { text: loc(def.bonus) }) : t("army.supplyCost", { n: f.supplyCost?.[good] ?? 0 })} style={{ display: "inline-flex", alignItems: "center", gap: 4, border: "1px solid var(--wf-line-soft)", padding: "2px 6px", borderColor: streak >= need ? "var(--wf-good)" : undefined }}>
                      <input type="checkbox" aria-label={t("army.supplyOf", { good: loc(def.name) })} checked={on} disabled={!canAct || busy} onChange={(e) => onCommand({ type: "setSupply", forceId: f.id, good, on: e.target.checked })} />
                      {loc(def.name)} <span className="wf-mono wf-muted">{f.supplyCost?.[good] ?? 0}</span>
                      {on && <span className="wf-mono" style={{ color: streak >= need ? "var(--wf-good)" : "var(--wf-text-3)" }}>{streak >= need ? "★" : t("army.supplyStreak", { n: streak, need })}</span>}
                    </label>
                  );
                })}
              </div>
              )}
            </Card>
          ))}
          {canAct && picked.length > 0 && (
            <section className="wf-panel" style={{ position: "sticky", bottom: 8, display: "flex", flexDirection: "column", gap: 8, borderColor: "var(--wf-accent)" }}>
              <strong style={{ fontSize: 13 }}>{t("army.selected", { count: picked.length })}</strong>
              <TextField label={t("army.newForceName")} value={newName} maxLength={60} onChange={setNewName} />
              <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
                <Button
                  disabled={busy || !canSplit || !newName.trim()}
                  title={t("army.splitHint")}
                  onClick={() => {
                    onCommand({ type: "split", forceId: one!.id, soldierIds: picked.map((x) => x.s.id), name: newName.trim() });
                    done();
                  }}
                >
                  {t("army.split")}
                </Button>
                <Button
                  disabled={busy || !canMerge || !newName.trim()}
                  title={t("army.mergeHint")}
                  onClick={() => {
                    onCommand({ type: "merge", fieldId: one!.fieldId, soldierIds: picked.map((x) => x.s.id), name: newName.trim() });
                    done();
                  }}
                >
                  {t("army.merge")}
                </Button>
                <Button variant="ghost" onClick={done}>
                  {t("army.clear")}
                </Button>
              </div>
              <span className="wf-muted" style={{ fontSize: 12 }}>
                {canSplit ? t("army.splitHint") : t("army.mergeHint")}
              </span>
            </section>
          )}
        </>
      )}

      {sub === "orders" && (
        <>
          <Card title={t("army.moves")}>
            {forces.filter((f) => (f.plannedPath?.length ?? 0) > 0).length === 0 && <p className="wf-muted" style={{ margin: 0 }}>{t("army.noMoves")}</p>}
            {forces
              .filter((f) => (f.plannedPath?.length ?? 0) > 0)
              .map((f) => (
                <div key={f.id} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                  <strong>{f.name}</strong>
                  <span className="wf-mono wf-muted" style={{ fontSize: 12 }}>
                    {[f.fieldId, ...(f.plannedPath ?? [])].map(fieldLabel).join(" → ")}
                  </span>
                  {canAct && (
                    <Button variant="ghost" style={{ marginLeft: "auto", minHeight: 30, fontSize: 12 }} disabled={busy} onClick={() => onCommand({ type: "cancelMove", forceId: f.id })}>
                      {t("army.undoStep")}
                    </Button>
                  )}
                </div>
              ))}
          </Card>
          <Card title={t("army.recruitments")}>
            {me.recruitments.length === 0 && <p className="wf-muted" style={{ margin: 0 }}>{t("army.noRecruitments")}</p>}
            {me.recruitments.map((r) => (
              <div key={r.id} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong>{r.soldier.name}</strong>
                <span className="wf-muted" style={{ fontSize: 12 }}>
                  {unitTypeName(mode, loc, r.soldier.typeId)} · {fieldLabel(r.fieldId)} · {t("army.readyIn", { count: r.roundsLeft })}
                </span>
                {canAct && (
                  <Button variant="ghost" style={{ marginLeft: "auto", minHeight: 30, fontSize: 12 }} disabled={busy} onClick={() => onCommand({ type: "cancelRecruit", recruitmentId: r.id })}>
                    {t("army.cancel")}
                  </Button>
                )}
              </div>
            ))}
          </Card>
          <Card title={t("army.merges")}>
            {me.merges.length === 0 && <p className="wf-muted" style={{ margin: 0 }}>{t("army.noMerges")}</p>}
            {me.merges.map((m) => (
              <div key={m.id} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap" }}>
                <strong>{m.name}</strong>
                <span className="wf-muted" style={{ fontSize: 12 }}>
                  {fieldLabel(m.fieldId)} · {t("army.selected", { count: m.soldierIds.length })}
                </span>
                {canAct && (
                  <Button variant="ghost" style={{ marginLeft: "auto", minHeight: 30, fontSize: 12 }} disabled={busy} onClick={() => onCommand({ type: "cancelMerge", mergeId: m.id })}>
                    {t("army.cancel")}
                  </Button>
                )}
              </div>
            ))}
          </Card>
        </>
      )}

      <RecruitPanel
        open={open}
        site={recruitAt ?? null}
        view={view}
        mode={mode}
        busy={busy}
        onClose={() => {
          setRecruitOpen(false);
          onRecruitShown?.();
        }}
        onCommand={onCommand}
      />
      <UpgradeSheet target={upgrading} view={view} mode={mode} busy={busy} onClose={() => setUpgrading(null)} onCommand={onCommand} />
      <PriceListCard view={view} mode={mode} />
    </div>
  );
}

function HostArmies({ view, mode, busy, onHostCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [editing, setEditing] = useState<{ forceId: string; soldier: Soldier } | null>(null);
  const fieldLabel = (id: string) => fieldName(t, loc, mode, view.fields.find((x) => x.id === id));
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <h3 className="wf-kicker" style={{ margin: 0 }}>
        {t("army.allRealms")}
      </h3>
      {view.players.map((p) => {
        const forces = view.forces.filter((f) => f.ownerId === p.id);
        return (
          <section key={p.id} className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <h4 style={{ margin: 0, display: "flex", alignItems: "center", gap: 8, fontFamily: "var(--wf-font-display)" }}>
              <span aria-hidden="true" style={{ width: 10, height: 10, borderRadius: "50%", background: p.color }} />
              {p.name}
            </h4>
            {forces.length === 0 && <p className="wf-muted" style={{ margin: 0 }}>{t("army.noForces")}</p>}
            {forces.map((f) => (
              <div key={f.id}>
                <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
                  <ShapeMark shape={f.shape} color={p.color} />
                  <strong>{f.name}</strong>
                  <span className="wf-muted wf-mono" style={{ fontSize: 12, marginLeft: "auto" }}>
                    {fieldLabel(f.fieldId)} · {t("army.points", { n: f.points ?? 0 })}
                  </span>
                </div>
                <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
                  {(f.soldiers ?? []).map((s) => (
                    <SoldierLine key={s.id} s={s} mode={mode} edit={busy ? undefined : () => setEditing({ forceId: f.id, soldier: s })} />
                  ))}
                </ul>
              </div>
            ))}
          </section>
        );
      })}
      <SoldierEditor target={editing} mode={mode} busy={busy} onClose={() => setEditing(null)} onHostCommand={onHostCommand} />
    </div>
  );
}

/**
 * Food ships of a force (0.10.0): ships and food on board, whether the realm feeds it here, and moving ships to
 * another force on the same field or into a new group.
 */
function ShipsLine({ f, forces, mode, canAct, busy, onCommand }: { f: ForceView; forces: ForceView[]; mode: ModeData; canAct: boolean; busy: boolean; onCommand(cmd: Command): void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const ships = f.ships ?? 0;
  const [count, setCount] = useState(1);
  const [to, setTo] = useState("");
  const targets = forces.filter((x) => x.id !== f.id && x.fieldId === f.fieldId && x.kind !== "wagon");
  const hasSoldiers = (f.soldiers?.length ?? 0) > 0;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4, fontSize: 12 }}>
      <span className="wf-mono">{ships > 0 ? t("ships.onBoard", { count: ships, cargo: f.cargo ?? 0 }) : t("ships.none")}</span>
      {hasSoldiers && f.supplied === false && (
        <span style={{ color: (f.cargo ?? 0) > 0 ? "var(--wf-warn)" : "var(--wf-bad)" }}>{(f.cargo ?? 0) > 0 ? t("ships.outOfSupply", { n: f.foodNeed ?? 0 }) : t("ships.starving")}</span>
      )}
      {canAct && ships > 0 && (
        <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
          <div style={{ width: 110 }}>
            <NumberField label={t("ships.moveCount")} value={Math.min(count, ships)} min={1} max={ships} onChange={(v) => setCount(Math.max(1, Math.min(ships, Math.floor(v || 1))))} />
          </div>
          <SelectField label={t("ships.moveTo")} value={to} onChange={setTo} options={[{ value: "", label: t("ships.newGroup") }, ...targets.map((x) => ({ value: x.id, label: forceName(mode, loc, x) }))]} />
          <Button
            disabled={busy || (f.plannedPath?.length ?? 0) > 0}
            onClick={() => onCommand(to ? { type: "transferShips", fromForceId: f.id, toForceId: to, count: Math.min(count, ships) } : { type: "transferShips", fromForceId: f.id, count: Math.min(count, ships) })}
          >
            {t("ships.move")}
          </Button>
        </div>
      )}
    </div>
  );
}
