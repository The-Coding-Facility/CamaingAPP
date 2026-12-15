import { useTranslation } from "react-i18next";
import { viewCapitalUpgradeBlocker, type Command, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { useLocalized } from "../state/localized.js";
import { amountsText, partName } from "./economy-text.js";

/** The next capital levels with their costs, or the upgrade under way (economy page and field window). */
export function CapitalUpgrades({ view, mode, level, canAct, busy, onCommand }: { view: PlayerView; mode: ModeData; level?: string; canAct: boolean; busy: boolean; onCommand(cmd: Command): void }) {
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
