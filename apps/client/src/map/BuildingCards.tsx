import { useId, useState } from "react";
import { useTranslation } from "react-i18next";
import type { BuildingView, FieldView, PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { effectLines, partName } from "../campaign/economy-text.js";
import { useLocalized } from "../state/localized.js";
import { useTheme } from "../theme/ThemeProvider.js";
import { BuildingSign, Glyph } from "./glyphs.js";

type State = "normal" | "inactive" | "building";

/** Pointy-top hexagon on a 60 × 60 box. */
const HEX = "30,2 54.2,16 54.2,44 30,58 5.8,44 5.8,16";

/** A hexagon with the sign of a building or extension; red when inactive, a hammer and the rounds left while built. */
function HexSlot({ mode, typeId, extensionId, state, rounds, size, slot }: { mode: ModeData; typeId: string; extensionId?: string; state: State | "free"; rounds?: number; size: number; slot?: string }) {
  return (
    <span className="wf-hexslot" data-slot={slot} data-state={state} style={{ width: size, height: size }}>
      <svg aria-hidden="true" viewBox="0 0 60 60" width={size} height={size}>
        <polygon points={HEX} className="wf-hexslot-shape" />
      </svg>
      {state !== "free" && (
        <span className="wf-hexslot-sign">
          <BuildingSign mode={mode} typeId={typeId} extensionId={extensionId} size={Math.round(size * 0.44)} />
        </span>
      )}
      {state === "building" && rounds != null && (
        <span className="wf-hexslot-build">
          <Glyph name="hammer" size={Math.max(10, Math.round(size * 0.2))} />
          <span data-testid="card-construction">{rounds}</span>
        </span>
      )}
    </span>
  );
}

interface Props {
  field: FieldView;
  view: PlayerView;
  mode: ModeData;
}

/**
 * The buildings of a field as cards (0.9.0): the front shows the building's sign in a hexagon, red when it is
 * switched off or not staffed, with a hammer and the rounds left while it is built. Tapping a card turns it to its
 * extensions (one hexagon per extension slot) and what they do; one card is turned at a time.
 */
export function BuildingCards({ field, view, mode }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const { reduceMotion } = useTheme();
  const [open, setOpen] = useState<number | null>(null);
  const baseId = useId();
  const buildings = field.buildings ?? [];
  if (buildings.length === 0) return null;
  const me = view.me;
  const own = !!me && field.ownerId === me.id;
  const units = own ? me.economy.units.filter((u) => u.fieldId === field.id) : [];
  const unitState = (b: BuildingView, key: string): State => {
    if (!own || !b.id) return "normal";
    const u = units.find((x) => x.instanceId === b.id && x.key === key);
    return u && !u.active ? "inactive" : "normal";
  };
  const max = mode.rules.economy.maxExtensions;

  return (
    <ul className="wf-bcards" aria-label={t("buildingCards.title")}>
      {buildings.map((b, i) => {
        const def = mode.buildings[b.typeId];
        const name = partName(mode, loc, b.typeId, "self", b.level);
        const state: State = (b.roundsLeft ?? 0) > 0 ? "building" : unitState(b, "self");
        const label = state === "inactive" ? `${name}, ${t("buildingCards.inactive")}` : state === "building" ? `${name}, ${t("buildingCards.building", { count: b.roundsLeft })}` : name;
        const pending = b.pendingExtensions ?? [];
        const hasExtensions = Object.keys(def?.extensions ?? {}).length > 0;
        const free = hasExtensions ? Math.max(0, max - b.extensions.length - pending.length) : 0;
        const what = (key: string) => effectLines(mode, loc, t, def?.extensions[key]?.effect ?? {}).join(", ");
        const line = (title: string, key: string) => (what(key) ? `${title}: ${what(key)}` : title);
        const isOpen = open === i;
        const backId = `${baseId}-back-${i}`;
        return (
          <li key={b.id ?? `${b.typeId}-${i}`}>
            <button
              type="button"
              className={`wf-bcard${reduceMotion ? " wf-card-instant" : ""}`}
              data-state={state}
              aria-pressed={isOpen}
              aria-label={label}
              aria-describedby={isOpen ? backId : undefined}
              onClick={() => setOpen(isOpen ? null : i)}
            >
              <span className="wf-bcard-inner">
                <span className="wf-bcard-face wf-bcard-front" aria-hidden={isOpen}>
                  <HexSlot mode={mode} typeId={b.typeId} state={state} rounds={b.roundsLeft} size={64} />
                  <span className="wf-bcard-name">{name}</span>
                  {state === "inactive" && <span className="wf-bcard-note wf-bcard-off">{t("buildingCards.inactive")}</span>}
                  {state === "building" && <span className="wf-bcard-note">{t("buildingCards.building", { count: b.roundsLeft })}</span>}
                </span>
                <span className="wf-bcard-face wf-bcard-back" data-testid="card-back" id={backId} aria-hidden={!isOpen}>
                  {hasExtensions ? (
                    <>
                      <span className="wf-bcard-slots">
                        {b.extensions.map((x) => (
                          <HexSlot key={x} slot={x} mode={mode} typeId={b.typeId} extensionId={x} state={unitState(b, x)} size={36} />
                        ))}
                        {pending.map((x) => (
                          <HexSlot key={x.id} slot={x.id} mode={mode} typeId={b.typeId} extensionId={x.id} state="building" rounds={x.roundsLeft} size={36} />
                        ))}
                        {Array.from({ length: free }, (_, n) => (
                          <HexSlot key={`free-${n}`} slot="free" mode={mode} typeId={b.typeId} state="free" size={36} />
                        ))}
                      </span>
                      <span className="wf-bcard-lines">
                        {b.extensions.map((x) => (
                          <span key={x}>{line(partName(mode, loc, b.typeId, x), x)}</span>
                        ))}
                        {pending.map((x) => (
                          <span key={x.id}>{line(`${partName(mode, loc, b.typeId, x.id)} (${t("buildingCards.rounds", { count: x.roundsLeft })})`, x.id)}</span>
                        ))}
                        {free > 0 && <span className="wf-muted">{t("buildingCards.freeSlots", { count: free })}</span>}
                      </span>
                    </>
                  ) : (
                    <span className="wf-bcard-lines">
                      <span className="wf-muted">{t("buildingCards.noExtensions")}</span>
                      {effectLines(mode, loc, t, def?.effect ?? {}).map((l) => (
                        <span key={l}>{l}</span>
                      ))}
                    </span>
                  )}
                </span>
              </span>
            </button>
          </li>
        );
      })}
    </ul>
  );
}
