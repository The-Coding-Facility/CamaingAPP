import { useTranslation } from "react-i18next";
import { viewSlots, viewBuildBlocker, type Command, type FieldView, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { BuildOptions } from "../campaign/BuildPanel.js";
import { CapitalUpgrades } from "../campaign/CapitalUpgrades.js";
import { partName } from "../campaign/economy-text.js";
import { useLocalized } from "../state/localized.js";

interface Props {
  field: FieldView;
  view: PlayerView;
  mode: ModeData;
  busy: boolean;
  onCommand(cmd: Command): void;
}

const heading = { margin: 0, fontSize: 12, letterSpacing: ".06em", textTransform: "uppercase" } as const;

/**
 * 0.12.0: building right in the field window of a field of yours — the capital's next level, extensions of the
 * buildings here, and new buildings while there is room. Unavailable buildings hide behind a button.
 */
export function FieldBuild({ field, view, mode, busy, onCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const capital = field.buildings?.find((b) => b.typeId === "capital");
  const upgrading = !!view.me?.capitalUpgrade;
  const nextLevels = Object.values(mode.buildings.capital?.levels ?? {}).filter((l) => l.after === capital?.level);
  const extendable = (field.buildings ?? []).filter((b) => b.id && b.typeId !== "capital" && Object.keys(mode.buildings[b.typeId]?.extensions ?? {}).length > 0);
  return (
    <>
      {capital && (upgrading || nextLevels.length > 0) && (
        <section aria-label={t("fieldBuild.upgrade")} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <h4 className="wf-kicker" style={heading}>{t("fieldBuild.upgrade")}</h4>
          <CapitalUpgrades view={view} mode={mode} level={capital.level} canAct busy={busy} onCommand={onCommand} />
        </section>
      )}
      {extendable.map((b) => {
        const label = t("fieldBuild.extensions", { name: partName(mode, loc, b.typeId, "self", b.level) });
        return (
          <section key={b.id} aria-label={label} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
            <h4 className="wf-kicker" style={heading}>{label}</h4>
            <BuildOptions view={view} mode={mode} field={field} instanceId={b.id} busy={busy} onCommand={onCommand} hideUnavailable />
          </section>
        );
      })}
      {roomForBuilding(view, mode, field) && (
        <section aria-label={t("economy.buildHere")} style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          <h4 className="wf-kicker" style={heading}>{t("economy.buildHere")}</h4>
          <BuildOptions view={view} mode={mode} field={field} busy={busy} onCommand={onCommand} hideUnavailable />
        </section>
      )}
    </>
  );
}

/** A free slot, or a building that needs no slot (Burning Worlds: a territory with its building is full). */
function roomForBuilding(view: PlayerView, mode: ModeData, field: FieldView): boolean {
  const slots = viewSlots(view, mode, field.id);
  if (slots.used < slots.total) return true;
  return Object.entries(mode.buildings).some(([id, def]) => !def.slot && viewBuildBlocker(view, mode, field.id, id) !== "UNKNOWN_BUILDING");
}
