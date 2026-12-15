import { useState } from "react";
import { useTranslation } from "react-i18next";
import { viewFoundBlocker, viewOperationBlocker, viewShipsBlocker, type Command, type FieldView, type ForceView, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { NumberField } from "../components/Fields.js";
import { useLocalized } from "../state/localized.js";
import { forceName } from "./military-text.js";
import { blockerText, costText } from "./realm-text.js";

interface Base {
  field: FieldView;
  view: PlayerView;
  mode: ModeData;
  canAct: boolean;
  busy: boolean;
  onCommand(cmd: Command): void;
}

/** The viewer's wagon on this field (0.10.0): found the capital here, and when it founds itself. */
export function WagonBox({ field, view, mode, canAct, busy, onCommand, wagon }: Base & { wagon: ForceView }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const settle = mode.rules.start.wagon?.settleRounds ?? 0;
  const left = Math.max(1, settle - view.round + 1);
  const blocker = viewFoundBlocker(view, mode, field.id);
  return (
    <div role="group" aria-label={forceName(mode, loc, wagon)} style={{ display: "flex", flexDirection: "column", gap: 4, border: "1px solid var(--wf-accent)", padding: "6px 8px" }}>
      <strong style={{ fontSize: 14 }}>{forceName(mode, loc, wagon)}</strong>
      {settle > 0 && <span className="wf-muted" style={{ fontSize: 13 }}>{t("wagon.foundsIn", { count: left })}</span>}
      {canAct && (
        <>
          <Button variant="primary" style={{ alignSelf: "flex-start" }} disabled={busy || blocker !== null || (wagon.plannedPath?.length ?? 0) > 0} onClick={() => onCommand({ type: "foundCapital", forceId: wagon.id })}>
            {t("wagon.found")}
          </Button>
          {blocker && <span style={{ fontSize: 12, color: "var(--wf-warn)" }}>{t("wagon.cannot")}</span>}
        </>
      )}
    </div>
  );
}

/** Operations on one of the viewer's own fields (0.10.0): what each costs, takes and gives, and what runs here. */
export function OperationsPanel({ field, view, mode, canAct, busy, onCommand }: Base) {
  const { t } = useTranslation();
  const loc = useLocalized();
  // The list is long on a phone: it opens on demand; a running operation shows either way.
  const [open, setOpen] = useState(false);
  const ops = Object.entries(mode.operations);
  const me = view.me;
  if (ops.length === 0 || !me || field.ownerId !== me.id) return null;
  const running = me.operations.find((o) => o.fieldId === field.id);
  return (
    <section aria-label={t("ops.title")} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <button type="button" className="wf-btn wf-btn-ghost" aria-expanded={open} onClick={() => setOpen(!open)} style={{ alignSelf: "stretch", justifyContent: "space-between", minHeight: 36, display: "flex", alignItems: "center" }}>
        <span className="wf-kicker" style={{ fontSize: 11 }}>{t("ops.toggle", { count: ops.length })}</span>
        <span aria-hidden="true">{open ? "▴" : "▾"}</span>
      </button>
      {running && (
        <p style={{ margin: 0, fontSize: 13, color: "var(--wf-accent)" }}>
          {t("ops.running", { name: loc(mode.operations[running.operationId]?.name) || running.operationId, count: running.roundsLeft })}
        </p>
      )}
      {open && ops.map(([id, op]) => {
        const blocker = viewOperationBlocker(view, mode, field.id, id);
        const why = blocker && blocker !== "BUSY" ? blockerText(mode, loc, t, view, blocker) : null;
        const extras = [t("ops.rounds", { count: op.rounds }), op.chance ? t("ops.chance", { pct: op.chance.pct }) : "", op.oncePerField ? t("ops.once") : ""].filter(Boolean);
        return (
          <div key={id} role="group" aria-label={loc(op.name)} style={{ display: "flex", gap: 8, alignItems: "center", borderTop: "1px solid var(--wf-line-soft)", paddingTop: 6 }}>
            <div style={{ flex: 1, minWidth: 0, display: "flex", flexDirection: "column", gap: 1 }}>
              <strong style={{ fontSize: 13 }}>{loc(op.name)}</strong>
              <span className="wf-muted" style={{ fontSize: 12 }}>{loc(op.text)}</span>
              <span className="wf-mono" style={{ fontSize: 12 }}>
                {costText(mode, loc, t, view, op.cost)} · {extras.join(" · ")}
              </span>
              {why && <span style={{ fontSize: 12, color: "var(--wf-warn)" }}>{why}</span>}
            </div>
            {canAct && (
              <Button disabled={busy || blocker !== null} onClick={() => onCommand({ type: "startOperation", fieldId: field.id, operationId: id })}>
                {t("ops.start")}
              </Button>
            )}
          </div>
        );
      })}
    </section>
  );
}

/** Building food ships at a spaceport of the viewer (0.10.0). */
export function ShipyardPanel({ field, view, mode, canAct, busy, onCommand }: Base) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [count, setCount] = useState(1);
  const yard = view.me?.shipyards.find((y) => y.fieldId === field.id);
  const ships = mode.units.foodShips;
  if (!yard || !ships || !canAct) return null;
  const cost = Object.fromEntries(Object.entries(yard.cost).map(([res, v]) => [res, v * count]));
  const blocker = viewShipsBlocker(view, mode, field.id, count);
  return (
    <section aria-label={t("ships.title")} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
      <h4 className="wf-kicker" style={{ margin: 0, fontSize: 11 }}>
        {t("ships.title")}
      </h4>
      <span className="wf-muted" style={{ fontSize: 12 }}>{t("ships.capacity", { n: view.me!.shipCapacity ?? ships.capacity })}</span>
      <div style={{ display: "flex", gap: 8, alignItems: "flex-end", flexWrap: "wrap" }}>
        <div style={{ width: 90 }}>
          <NumberField label={t("ships.count")} value={count} min={1} max={20} onChange={(v) => setCount(Math.max(1, Math.min(20, Math.floor(v || 1))))} />
        </div>
        <span className="wf-mono" style={{ fontSize: 12, paddingBottom: 8 }}>{t("ships.cost", { cost: costText(mode, loc, t, view, cost) })}</span>
        <Button disabled={busy || blocker !== null} onClick={() => onCommand({ type: "buildShips", fieldId: field.id, count })}>
          {t("ships.build")}
        </Button>
      </div>
      {blocker && <span style={{ fontSize: 12, color: "var(--wf-warn)" }}>{blockerText(mode, loc, t, view, blocker)}</span>}
    </section>
  );
}
