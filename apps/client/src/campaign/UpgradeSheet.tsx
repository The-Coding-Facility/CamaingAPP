import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Command, Gear, PlayerView, Soldier } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { NumberField } from "../components/Fields.js";
import { Sheet } from "../components/Sheet.js";
import { useLocalized } from "../state/localized.js";
import { goldWord } from "./economy-text.js";
import { ItemPicker, myItems, picksCost, picksList, type Picks } from "./price-list-ui.js";

interface Props {
  target: { forceId: string; soldier: Soldier } | null;
  view: PlayerView;
  mode: ModeData;
  busy: boolean;
  onClose(): void;
  onCommand(cmd: Command): void;
}

/**
 * 0.12.0: a player upgrades a soldier — extra points (new skills, wargear bought outside the list) and equipment.
 * Paid in gold at once; with purchase approval it waits for the host or the deputy.
 */
export function UpgradeSheet({ target, view, mode, busy, onClose, onCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const [points, setPoints] = useState(0);
  const [gear, setGear] = useState<Gear[]>([]);
  const [draft, setDraft] = useState("");
  const [picks, setPicks] = useState<Picks>({});
  const listItems = myItems(view, mode);
  const gold = goldWord(mode, loc) ?? t("approvals.gold");
  const have = view.me?.resources.gold ?? 0;
  const close = () => {
    setPoints(0);
    setGear([]);
    setDraft("");
    setPicks({});
    onClose();
  };
  const add = () => {
    const name = draft.trim();
    if (!name) return;
    setGear((g) => [...g, { name, description: "" }]);
    setDraft("");
  };
  const typed = Number.isFinite(points) && points > 0 ? points : 0;
  const cost = typed + picksCost(listItems, picks);
  return (
    <Sheet open={!!target} title={target ? t("upgrade.title", { name: target.soldier.name }) : ""} onClose={close}>
      {target && (
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <NumberField label={t("upgrade.points")} value={points} min={0} max={100000} onChange={setPoints} hint={t("upgrade.pointsHint")} />
          <div style={{ display: "flex", gap: 8, alignItems: "flex-end" }}>
            <label style={{ display: "flex", flexDirection: "column", gap: 4, flex: 1 }}>
              <span className="wf-label">{t("upgrade.equipment")}</span>
              <input className="wf-input" value={draft} maxLength={60} onChange={(e) => setDraft(e.target.value)} onKeyDown={(e) => e.key === "Enter" && add()} />
            </label>
            <Button disabled={!draft.trim()} onClick={add}>
              {t("upgrade.add")}
            </Button>
          </div>
          <ItemPicker items={listItems} picks={picks} gold={gold} onChange={setPicks} />
          {gear.length > 0 && <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>{gear.map((g) => g.name).join(" · ")}</p>}
          <Button
            variant="primary"
            disabled={busy || (cost === 0 && gear.length === 0) || cost > have}
            onClick={() => {
              const items = picksList(picks);
              onCommand({ type: "upgradeSoldier", forceId: target.forceId, soldierId: target.soldier.id, points: typed, equipment: gear, ...(items.length > 0 ? { items } : {}) });
              close();
            }}
          >
            {t("upgrade.buy", { n: cost, gold })}
          </Button>
        </div>
      )}
    </Sheet>
  );
}
