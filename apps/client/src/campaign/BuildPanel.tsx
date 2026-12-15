import { useState } from "react";
import { useTranslation } from "react-i18next";
import { buildRounds, viewBuildBlocker, viewExtendBlocker, type Command, type FieldView, type PlayerView } from "@warforge/engine";
import type { BuildingDef, ExtensionDef, ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { Sheet } from "../components/Sheet.js";
import { useLocalized } from "../state/localized.js";
import { amountsText, effectLines, nodeName, partName, resourceName } from "./economy-text.js";
import { fieldLabel as fieldName } from "../map/field-label.js";

/** What the panel offers: new buildings on a field, or extensions of one building. */
export type BuildTarget = { fieldId: string; instanceId?: string } | null;

interface Props {
  target: BuildTarget;
  view: PlayerView;
  mode: ModeData;
  busy: boolean;
  onClose(): void;
  onCommand(cmd: Command): void;
}

interface Option {
  id: string;
  def: BuildingDef | ExtensionDef;
  blocker: string | null;
  command: Command;
}

/** Bottom sheet listing what can be built; unavailable options say why. */
export function BuildPanel({ target, view, mode, busy, onClose, onCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const field = target ? view.fields.find((f) => f.id === target.fieldId) : undefined;
  const inst = target?.instanceId ? field?.buildings?.find((b) => b.id === target.instanceId) : undefined;
  const title = !field ? "" : inst ? t("economy.extendTitle", { name: partName(mode, loc, inst.typeId, "self", inst.level) }) : t("economy.buildTitleAt", { where: fieldName(t, loc, mode, field) });
  return (
    <Sheet open={!!field} title={title} onClose={onClose}>
      {field && <BuildOptions view={view} mode={mode} field={field} instanceId={inst?.id} busy={busy} onCommand={onCommand} onDone={onClose} />}
    </Sheet>
  );
}

/** What can be built on a field (or added to one building there); unavailable options say why (0.12.0: also in the field window). */
export function BuildOptions({ view, mode, field, instanceId, busy, onCommand, onDone, hideUnavailable = false }: { view: PlayerView; mode: ModeData; field: FieldView; instanceId?: string; busy: boolean; onCommand(cmd: Command): void; onDone?(): void; hideUnavailable?: boolean }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [showAll, setShowAll] = useState(!hideUnavailable);
  const inst = instanceId ? field.buildings?.find((b) => b.id === instanceId) : undefined;
  const terrain = field.terrain !== "unknown" ? field.terrain : "";

  let options: Option[];
  if (inst?.id) {
    const parent = mode.buildings[inst.typeId];
    options = Object.entries(parent?.extensions ?? {}).map(([id, def]) => ({
      id,
      def,
      blocker: viewExtendBlocker(view, mode, field.id, inst.id!, id),
      command: { type: "extend", fieldId: field.id, instanceId: inst.id!, extensionId: id },
    }));
  } else {
    options = Object.entries(mode.buildings)
      .map(([id, def]) => ({ id, def, blocker: viewBuildBlocker(view, mode, field.id, id), command: { type: "build", fieldId: field.id, buildingId: id } as Command }))
      .filter((o) => o.blocker !== "UNKNOWN_BUILDING");
  }
  options.sort((a, b) => Number(a.blocker !== null) - Number(b.blocker !== null));
  const unavailable = options.filter((o) => o.blocker).length;
  const shown = showAll ? options : options.filter((o) => !o.blocker);
  const have = view.me?.resources ?? {};

  return (
    <>
      {options.length === 0 ? (
        <p className="wf-muted">{t("economy.nothingToBuild")}</p>
      ) : (
        <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
          {shown.map((o) => {
            const name = loc(o.def.name);
            const rounds = buildRounds(mode, terrain, o.def.buildTime ?? 0);
            const workers = Number(o.def.upkeep.population ?? 0);
            const upkeep = Object.fromEntries(Object.entries(o.def.upkeep).filter(([k]) => k !== "population").map(([k, v]) => [k === "foodPerRound" ? "food" : k, v]));
            return (
              <li key={o.id} aria-label={name} className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 4, opacity: o.blocker ? 0.72 : 1 }}>
                <div style={{ display: "flex", alignItems: "baseline", gap: 8, flexWrap: "wrap" }}>
                  <strong style={{ fontFamily: "var(--wf-font-display)", fontSize: 16 }}>{name}</strong>
                  <span className="wf-muted wf-mono" style={{ fontSize: 12, marginLeft: "auto" }}>
                    {rounds === 0 ? t("economy.timeNow") : t("economy.time", { count: rounds })}
                    {workers > 0 && ` · ${t("economy.workersNeeded", { count: workers })}`}
                  </span>
                </div>
                <div style={{ display: "flex", flexWrap: "wrap", gap: 6, fontSize: 13 }}>
                  {Object.keys(o.def.cost).length === 0 ? (
                    <span className="wf-muted">{t("economy.free")}</span>
                  ) : (
                    Object.entries(o.def.cost).map(([res, v]) => (
                      <span key={res} className="wf-mono" style={{ color: (have[res] ?? 0) < v ? "var(--wf-bad)" : "var(--wf-text-2)" }}>
                        {v} {resourceName(mode, loc, res)}
                      </span>
                    ))
                  )}
                </div>
                {effectLines(mode, loc, t, o.def.effect).map((line) => (
                  <span key={line} style={{ fontSize: 13 }}>
                    {line}
                  </span>
                ))}
                {Object.keys(upkeep).length > 0 && <span className="wf-muted" style={{ fontSize: 12 }}>{t("economy.upkeep", { list: amountsText(mode, loc, upkeep as Record<string, number>) })}</span>}
                <div style={{ display: "flex", alignItems: "center", gap: 8, marginTop: 2 }}>
                  {o.blocker ? (
                    <span style={{ fontSize: 13, color: "var(--wf-warn)" }}>
                      {t(`economy.why.${o.blocker}`)}
                      {o.blocker === "RESEARCH_REQUIRED" && o.def.requires ? ` · ${t("economy.needs", { name: nodeName(mode, loc, o.def.requires) })}` : ""}
                    </span>
                  ) : (
                    <Button
                      variant="primary"
                      disabled={busy}
                      aria-label={`${inst ? t("economy.extend") : t("economy.build")} ${name}`}
                      onClick={() => {
                        onCommand(o.command);
                        onDone?.();
                      }}
                    >
                      {inst ? t("economy.extend") : t("economy.build")}
                    </Button>
                  )}
                </div>
              </li>
            );
          })}
        </ul>
      )}
      {hideUnavailable && unavailable > 0 && (
        <Button variant="ghost" style={{ alignSelf: "flex-start", minHeight: 32, fontSize: 12 }} onClick={() => setShowAll((x) => !x)}>
          {showAll ? t("fieldBuild.hideUnavailable") : t("fieldBuild.showUnavailable", { count: unavailable })}
        </Button>
      )}
    </>
  );
}
