import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { viewCapitalUpgradeBlocker, viewSlots, type BuildingView, type Command, type FieldView, type PlayerView, type UnitStatus } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { useLocalized } from "../state/localized.js";
import { BuildPanel, type BuildTarget } from "./BuildPanel.js";
import { amountsText, fmt, goldWord, partName, resourceName, signed, sourceName } from "./economy-text.js";
import { fieldLabel as fieldName, modeHasRoads } from "../map/field-label.js";
import { modeHas } from "./mode-pages.js";

interface Props {
  view: PlayerView;
  mode: ModeData;
  canAct: boolean;
  busy: boolean;
  onCommand(cmd: Command): void;
  /** Test mode: open another seat's view from the host table. */
  onOpenPlayer?(playerId: string): void;
}

function Card({ title, children, right }: { title: string; children: ReactNode; right?: ReactNode }) {
  return (
    <section className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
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

const Net = ({ n }: { n: number }) => (
  <span className="wf-mono" data-sign={n > 0 ? "positive" : n < 0 ? "negative" : "zero"} style={n > 0 ? { color: "var(--wf-good)" } : n < 0 ? { color: "var(--wf-bad)" } : { color: "var(--wf-text-3)" }}>
    {signed(n)}
  </span>
);

/** Economy (spec §8): the realm's stocks and flows, the player's fields with their buildings; the host sees every realm. */
export function EconomyTab(props: Props) {
  return props.view.me ? <PlayerEconomy {...props} /> : <HostEconomy {...props} />;
}

function PlayerEconomy({ view, mode, canAct, busy, onCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const me = view.me!;
  const eco = me.economy;
  const [open, setOpen] = useState<string | null>(null);
  const [showEmpty, setShowEmpty] = useState(false);
  const [target, setTarget] = useState<BuildTarget>(null);
  const [demolish, setDemolish] = useState<{ fieldId: string; instanceId: string; extensionId?: string; name: string } | null>(null);
  const harvestSeason = mode.seasons.find((s) => s.id === mode.rules.economy.harvestSeason);

  const rows = Object.keys(mode.resources)
    .filter((id) => id !== "population")
    .map((id) => ({ id, stock: me.resources[id] ?? 0, net: eco.perRound[id]?.net ?? 0, harvest: eco.harvest[id] ?? 0 }))
    .filter((r) => showEmpty || r.stock !== 0 || r.net !== 0 || r.harvest !== 0);
  const myFields = view.fields
    .filter((f) => f.ownerId === me.id)
    .sort((a, b) => Number(!!b.buildings?.some((x) => x.typeId === "capital")) - Number(!!a.buildings?.some((x) => x.typeId === "capital")));

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <Card title={t("economy.realm")}>
        {modeHas(mode, "population") && (
          <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
            <strong>{t("economy.population")}</strong>
            <span className="wf-mono">{t("economy.popOf", { total: eco.population.total, cap: eco.population.cap })}</span>
            <span className="wf-muted" style={{ fontSize: 13, marginLeft: "auto" }}>
              {t("economy.workers", { busy: eco.population.workers, needed: eco.population.workersNeeded, idle: eco.population.idle })}
              {eco.population.envoys > 0 && (
                <>
                  {" · "}
                  <span>{t("economy.envoys", { n: eco.population.envoys })}</span>
                </>
              )}
            </span>
          </div>
        )}
        {eco.goldMax !== null && (
          <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>
            {goldWord(mode, loc) ? t("economy.goldMaxIn", { n: eco.goldMax, res: goldWord(mode, loc) }) : t("economy.goldMax", { n: eco.goldMax })}
          </p>
        )}
        <div role="list">
          {rows.map((r) => {
            const flow = eco.perRound[r.id];
            const max = r.id === "gold" ? eco.goldMax : mode.resources[r.id]?.max ?? null;
            return (
              <div key={r.id} role="listitem">
                <button type="button" className="wf-res-row" aria-expanded={open === r.id} onClick={() => setOpen(open === r.id ? null : r.id)}>
                  <span>
                    {resourceName(mode, loc, r.id)}
                    {r.harvest > 0 && (
                      <span className="wf-muted" style={{ fontSize: 12, marginLeft: 6 }}>
                        {t("economy.atHarvest", { n: fmt(r.harvest), season: loc(harvestSeason?.name) })}
                      </span>
                    )}
                  </span>
                  <span className="wf-mono" style={{ color: r.stock < 0 ? "var(--wf-bad)" : undefined }}>
                    {fmt(r.stock)}
                    {max !== null && max !== undefined && <span className="wf-muted">/{max}</span>}
                  </span>
                  <Net n={r.net} />
                </button>
                {open === r.id && (
                  <div style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 10, padding: "4px 2px 10px", fontSize: 13, borderBottom: "1px solid var(--wf-line-soft)" }}>
                    {!flow || (flow.in.length === 0 && flow.out.length === 0) ? (
                      <span className="wf-muted" style={{ gridColumn: "1 / -1" }}>{t("economy.nothingFlows")}</span>
                    ) : (
                      (["in", "out"] as const).map((dir) => (
                        <div key={dir}>
                          <div className="wf-kicker" style={{ fontSize: 10 }}>{dir === "in" ? t("economy.income") : t("economy.spending")}</div>
                          {flow[dir].length === 0 && <span className="wf-muted">–</span>}
                          {flow[dir].map((s, i) => (
                            <div key={i} style={{ display: "flex", gap: 6 }}>
                              <span style={{ flex: 1 }}>{sourceName(mode, loc, t, s.label)}</span>
                              <Net n={dir === "in" ? s.amount : -s.amount} />
                            </div>
                          ))}
                        </div>
                      ))
                    )}
                  </div>
                )}
              </div>
            );
          })}
        </div>
        <Button variant="ghost" style={{ alignSelf: "flex-start", fontSize: 13 }} onClick={() => setShowEmpty(!showEmpty)}>
          {showEmpty ? t("economy.hideEmpty") : t("economy.showEmpty")}
        </Button>
      </Card>

      <Card title={t("economy.local")}>
        {myFields.length === 0 && <p className="wf-muted" style={{ margin: 0 }}>{t("economy.noFields")}</p>}
        {myFields.map((f) => (
          <FieldCard key={f.id} field={f} view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} onBuild={(tg) => setTarget(tg)} onDemolish={setDemolish} />
        ))}
      </Card>

      <BuildPanel target={target} view={view} mode={mode} busy={busy} onClose={() => setTarget(null)} onCommand={onCommand} />
      <ConfirmDialog
        open={!!demolish}
        title={demolish ? t("economy.demolishTitle", { name: demolish.name }) : ""}
        text={t("economy.demolishText")}
        confirmLabel={t("economy.demolish")}
        danger
        onCancel={() => setDemolish(null)}
        onConfirm={() => {
          if (demolish) onCommand({ type: "demolish", fieldId: demolish.fieldId, instanceId: demolish.instanceId, ...(demolish.extensionId ? { extensionId: demolish.extensionId } : {}) });
          setDemolish(null);
        }}
      />
    </div>
  );
}

const FIXED = new Set(["capital", "settlement"]);

interface FieldCardProps {
  field: FieldView;
  view: PlayerView;
  mode: ModeData;
  canAct: boolean;
  busy: boolean;
  onCommand(cmd: Command): void;
  onBuild(target: BuildTarget): void;
  onDemolish(d: { fieldId: string; instanceId: string; extensionId?: string; name: string }): void;
}

function FieldCard({ field, view, mode, canAct, busy, onCommand, onBuild, onDemolish }: FieldCardProps) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const terrain = field.terrain === "unknown" ? null : mode.terrain[field.terrain];
  const slots = viewSlots(view, mode, field.id);
  const roadDef = mode.buildings.road;
  return (
    <article style={{ borderTop: "1px solid var(--wf-line-soft)", paddingTop: 8, display: "flex", flexDirection: "column", gap: 6 }}>
      <header style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
        <strong style={{ fontFamily: "var(--wf-font-display)" }}>{fieldName(t, loc, mode, field)}</strong>
        <span className="wf-muted" style={{ fontSize: 13 }}>
          {loc(terrain?.name)} · {t("economy.slots", slots)}
          {field.road && modeHasRoads(mode) ? ` · ${t("campaign.road")}` : ""}
        </span>
      </header>
      {(field.buildings ?? []).map((b) => (
        <BuildingRow key={b.id ?? b.typeId} field={field} b={b} view={view} mode={mode} canAct={canAct} busy={busy} onCommand={onCommand} onBuild={onBuild} onDemolish={onDemolish} />
      ))}
      {canAct && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          <Button disabled={busy} onClick={() => onBuild({ fieldId: field.id })}>
            {t("economy.build")}
          </Button>
          {roadDef && (
            <Button variant="ghost" disabled={busy} title={field.road ? undefined : amountsText(mode, loc, roadDef.cost)} onClick={() => onCommand({ type: "road", fieldId: field.id, build: !field.road })}>
              {field.road ? t("economy.roadRemove") : t("economy.roadBuild")}
            </Button>
          )}
        </div>
      )}
    </article>
  );
}

function BuildingRow({ field, b, view, mode, canAct, busy, onCommand, onBuild, onDemolish }: Omit<FieldCardProps, "field"> & { field: FieldView; b: BuildingView }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const eco = view.me!.economy;
  const name = partName(mode, loc, b.typeId, "self", b.level);
  const def = mode.buildings[b.typeId];
  const unitOf = (key: string) => eco.units.find((u) => u.instanceId === b.id && u.key === key);
  const outputOf = (key: string) => eco.parts.find((p) => p.instanceId === b.id && p.key === key);
  const canExtend = !!def && Object.keys(def.extensions).length > 0 && !b.roundsLeft;

  return (
    <div style={{ paddingLeft: 8, borderLeft: "2px solid var(--wf-line)", display: "flex", flexDirection: "column", gap: 4 }}>
      <PartLine
        name={name}
        building={b.roundsLeft ? t("economy.readyIn", { count: b.roundsLeft }) : null}
        unit={unitOf("self")}
        output={outputOf("self")}
        mode={mode}
        switchable={!FIXED.has(b.typeId) && Number(def?.upkeep.population ?? 0) > 0}
        canAct={canAct}
        busy={busy}
        onSwitch={(on) => onCommand({ type: "setStaffed", fieldId: field.id, instanceId: b.id!, key: "self", on })}
      />
      {b.extensions.map((e) => (
        <PartLine
          key={e}
          indent
          name={partName(mode, loc, b.typeId, e)}
          building={null}
          unit={unitOf(e)}
          output={outputOf(e)}
          mode={mode}
          switchable={Number(def?.extensions[e]?.upkeep.population ?? 0) > 0}
          canAct={canAct}
          busy={busy}
          onSwitch={(on) => onCommand({ type: "setStaffed", fieldId: field.id, instanceId: b.id!, key: e, on })}
          onRemove={canAct ? () => onDemolish({ fieldId: field.id, instanceId: b.id!, extensionId: e, name: partName(mode, loc, b.typeId, e) }) : undefined}
        />
      ))}
      {b.typeId === "capital" && <CapitalUpgrades view={view} mode={mode} level={b.level} canAct={canAct} busy={busy} onCommand={onCommand} />}
      {(b.pendingExtensions ?? []).map((p) => (
        <PartLine key={p.id} indent name={partName(mode, loc, b.typeId, p.id)} building={t("economy.readyIn", { count: p.roundsLeft })} mode={mode} switchable={false} canAct={false} busy={busy} onSwitch={() => undefined} />
      ))}
      {canAct && b.id && (canExtend || !FIXED.has(b.typeId)) && (
        <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
          {canExtend && (
            <Button style={{ minHeight: 34, fontSize: 12 }} disabled={busy} onClick={() => onBuild({ fieldId: field.id, instanceId: b.id })}>
              {t("economy.extend")}
            </Button>
          )}
          {!FIXED.has(b.typeId) && (
            <Button variant="ghost" style={{ minHeight: 34, fontSize: 12 }} disabled={busy} onClick={() => onDemolish({ fieldId: field.id, instanceId: b.id!, name })}>
              {t("economy.demolish")}
            </Button>
          )}
        </div>
      )}
    </div>
  );
}

function CapitalUpgrades({ view, mode, level, canAct, busy, onCommand }: { view: PlayerView; mode: ModeData; level?: string; canAct: boolean; busy: boolean; onCommand(cmd: Command): void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const upgrade = view.me!.capitalUpgrade;
  if (upgrade) {
    return (
      <span style={{ fontSize: 13, color: "var(--wf-info)" }}>
        {t("economy.upgrading", { name: partName(mode, loc, "capital", "self", upgrade.level), count: upgrade.roundsLeft })}
      </span>
    );
  }
  const next = Object.entries(mode.buildings.capital?.levels ?? {}).filter(([, l]) => l.after === level);
  if (!canAct || next.length === 0) return null;
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 4 }}>
      {next.map(([id, l]) => {
        const blocker = viewCapitalUpgradeBlocker(view, mode, id);
        const name = loc(l.name);
        return (
          <div key={id} style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", fontSize: 13 }}>
            {blocker ? (
              <span className="wf-muted">
                {t("economy.upgradeTo", { name })} · <span style={{ color: "var(--wf-warn)" }}>{t(`economy.why.${blocker}`)}</span>
              </span>
            ) : (
              <Button variant="primary" style={{ minHeight: 34, fontSize: 12 }} disabled={busy} onClick={() => onCommand({ type: "upgradeCapital", level: id })}>
                {t("economy.upgradeTo", { name })}
              </Button>
            )}
            <span className="wf-muted wf-mono" style={{ fontSize: 12 }}>{amountsText(mode, loc, l.cost)}</span>
          </div>
        );
      })}
    </div>
  );
}

interface PartLineProps {
  name: string;
  indent?: boolean;
  building: string | null;
  unit?: UnitStatus;
  output?: { produces: Record<string, number>; consumes: Record<string, number> };
  mode: ModeData;
  switchable: boolean;
  canAct: boolean;
  busy: boolean;
  onSwitch(on: boolean): void;
  onRemove?(): void;
}

function PartLine({ name, indent, building, unit, output, mode, switchable, canAct, busy, onSwitch, onRemove }: PartLineProps) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const status = building ?? (unit && !unit.on ? t("economy.switchedOff") : unit?.understaffed ? t("economy.understaffed") : null);
  const flow = [
    ...Object.entries(output?.produces ?? {}).map(([r, v]) => ({ text: `${signed(v)} ${resourceName(mode, loc, r)}`, pos: true })),
    ...Object.entries(output?.consumes ?? {}).map(([r, v]) => ({ text: `${signed(-v)} ${resourceName(mode, loc, r)}`, pos: false })),
  ];
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 8, flexWrap: "wrap", paddingLeft: indent ? 12 : 0, fontSize: indent ? 13 : 14 }}>
      <span style={{ fontWeight: indent ? 400 : 600 }}>{name}</span>
      {status && <span style={{ fontSize: 12, color: building ? "var(--wf-info)" : "var(--wf-warn)" }}>{status}</span>}
      {unit && unit.on && unit.workers > 0 && <span className="wf-muted wf-mono" style={{ fontSize: 12 }}>{t("economy.workersNeeded", { count: unit.workers })}</span>}
      {flow.map((f) => (
        <span key={f.text} className={`wf-mono ${f.pos ? "wf-num-pos" : "wf-num-neg"}`} style={{ fontSize: 12 }}>
          {f.text}
        </span>
      ))}
      <span style={{ marginLeft: "auto", display: "flex", gap: 6, alignItems: "center" }}>
        {switchable && unit && (
          <label style={{ display: "flex", alignItems: "center", gap: 4, fontSize: 12 }}>
            <input type="checkbox" checked={unit.on} disabled={!canAct || busy} onChange={(e) => onSwitch(e.target.checked)} />
            {t("economy.running")}
          </label>
        )}
        {onRemove && (
          <button type="button" className="wf-btn wf-btn-ghost" style={{ minHeight: 28, padding: "0 8px", fontSize: 12 }} aria-label={t("economy.removeExtension", { name })} disabled={busy} onClick={onRemove}>
            ✕
          </button>
        )}
      </span>
    </div>
  );
}

function HostEconomy({ view, mode, onOpenPlayer }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [open, setOpen] = useState<string | null>(null);
  const cols = ["gold", "food", "wood", "stone"].filter((id) => mode.resources[id]);
  return (
    <Card title={t("economy.realms")}>
      <div style={{ overflowX: "auto" }}>
        <table className="wf-table" aria-label={t("economy.realms")}>
          <thead>
            <tr>
              <th scope="col">{t("campaign.players")}</th>
              {modeHas(mode, "population") && <th scope="col">{t("economy.population")}</th>}
              {cols.map((c) => (
                <th key={c} scope="col">
                  {resourceName(mode, loc, c)}
                </th>
              ))}
              <th scope="col">{t("economy.researchDone")}</th>
            </tr>
          </thead>
          <tbody>
            {view.players.map((p) => (
              <HostRow key={p.id} p={p} cols={cols} mode={mode} open={open === p.id} onToggle={() => (onOpenPlayer ? onOpenPlayer(p.id) : setOpen(open === p.id ? null : p.id))} />
            ))}
          </tbody>
        </table>
      </div>
    </Card>
  );
}

function HostRow({ p, cols, mode, open, onToggle }: { p: PlayerView["players"][number]; cols: string[]; mode: ModeData; open: boolean; onToggle(): void }) {
  const loc = useLocalized();
  const rest = Object.entries(p.resources ?? {}).filter(([id, v]) => v !== 0 && id !== "population" && !cols.includes(id));
  return (
    <>
      <tr onClick={onToggle} style={{ cursor: "pointer", opacity: p.eliminated ? 0.5 : 1 }}>
        <td>
          <span aria-hidden="true" style={{ display: "inline-block", width: 10, height: 10, borderRadius: "50%", background: p.color, marginRight: 6 }} />
          {p.name}
        </td>
        {modeHas(mode, "population") && <td className="wf-mono">{p.population ? `${p.population.total}/${p.population.cap}` : "–"}</td>}
        {cols.map((c) => (
          <td key={c} className="wf-mono" style={{ color: (p.resources?.[c] ?? 0) < 0 ? "var(--wf-bad)" : undefined }}>
            {p.resources ? fmt(p.resources[c] ?? 0) : "–"}
          </td>
        ))}
        <td className="wf-mono">{p.researchDone ?? "–"}</td>
      </tr>
      {open && (
        <tr>
          <td colSpan={cols.length + (modeHas(mode, "population") ? 3 : 2)} style={{ textAlign: "left", fontSize: 13 }}>
            {rest.length === 0 ? "–" : rest.map(([id, v]) => `${resourceName(mode, loc, id)} ${fmt(v)}`).join(" · ")}
          </td>
        </tr>
      )}
    </>
  );
}
