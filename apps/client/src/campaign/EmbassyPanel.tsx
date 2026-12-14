import { useState } from "react";
import { useTranslation } from "react-i18next";
import { embassyIn, embassyReady, type Command, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { Sheet } from "../components/Sheet.js";
import { useLocalized } from "../state/localized.js";
import { amountsText, nodeName } from "./economy-text.js";
import { fieldLabel as fieldName } from "../map/field-label.js";

interface Props {
  /** The other realm. */
  id: string;
  name: string;
  view: PlayerView;
  mode: ModeData;
  can: boolean;
  onCommand(cmd: Command): void;
}

/**
 * Embassies with one other realm (0.7.0, advanced diplomacy): negotiations, my embassy there with its extensions,
 * and that realm's embassy in mine.
 */
export function EmbassyPanel({ id, name, view, mode, can, onCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const me = view.me!;
  const [picking, setPicking] = useState(false);
  const [expelling, setExpelling] = useState(false);
  const def = mode.buildings.embassy;
  if (!def) return null;
  const d = view.diplomacy;
  const talks = d.negotiations.find((n) => n.parties.includes(me.id) && n.parties.includes(id));
  const offered = d.offers.some((o) => o.kind === "negotiations" && ((o.from === me.id && o.to === id) || (o.from === id && o.to === me.id)));
  const mine = embassyIn(d.embassies, me.id, id);
  const theirs = embassyIn(d.embassies, id, me.id);
  const researched = !def.requires || me.research.done.includes(def.requires);
  const fields = view.fields.filter((f) => f.ownerId === id && f.visibility === "visible");
  const fieldLabel = (fieldId: string) => {
    const f = view.fields.find((x) => x.id === fieldId);
    return f ? `${fieldName(t, loc, mode, f)} · ${loc(mode.terrain[f.terrain]?.name) || f.terrain}` : fieldId;
  };

  return (
    <section aria-label={t("realm.embassy.title")} style={{ display: "flex", flexDirection: "column", gap: 6, borderTop: "1px solid var(--wf-line)", paddingTop: 8 }}>
      <strong style={{ fontSize: 14 }}>{t("realm.embassy.title")}</strong>

      {talks ? (
        <span className="wf-muted" style={{ fontSize: 14 }}>{t("realm.embassy.talking", { round: talks.since })}</span>
      ) : offered ? (
        <span className="wf-muted" style={{ fontSize: 14 }}>{t("realm.embassy.offered")}</span>
      ) : (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span className="wf-muted" style={{ fontSize: 14 }}>{t("realm.embassy.none")}</span>
          <Button style={{ marginLeft: "auto" }} disabled={!can} onClick={() => onCommand({ type: "openNegotiations", to: id })}>
            {t("realm.embassy.open")}
          </Button>
        </div>
      )}

      {mine ? (
        embassyReady(mine, view.round) ? (
          <>
            <span style={{ fontSize: 14 }}>{t("realm.embassy.mine", { field: fieldLabel(mine.fieldId) })}</span>
            <ul style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
              {Object.entries(def.extensions).map(([extId, ext]) => {
                const built = mine.extensions.includes(extId);
                const missing = !built && ext.requires && !me.research.done.includes(ext.requires) ? ext.requires : null;
                return (
                  <li key={extId} aria-label={loc(ext.name)} style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap", fontSize: 14 }}>
                    <span>{loc(ext.name)}</span>
                    <span className="wf-muted">{amountsText(mode, loc, ext.cost)}</span>
                    {built ? (
                      <span className="wf-badge" style={{ marginLeft: "auto" }}>
                        {t("realm.embassy.built")}
                      </span>
                    ) : missing ? (
                      <span className="wf-muted" style={{ marginLeft: "auto" }}>
                        {t("economy.needs", { name: nodeName(mode, loc, missing) })}
                      </span>
                    ) : (
                      <Button style={{ marginLeft: "auto", minHeight: 32 }} disabled={!can} aria-label={t("realm.embassy.buildExt", { name: loc(ext.name) })} onClick={() => onCommand({ type: "buildEmbassyExtension", embassyId: mine.id, extensionId: extId })}>
                        {t("realm.embassy.build")}
                      </Button>
                    )}
                  </li>
                );
              })}
            </ul>
          </>
        ) : (
          <span style={{ fontSize: 14 }}>{t("realm.embassy.building", { round: mine.readyRound })}</span>
        )
      ) : (
        talks && (
          <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            {!researched && def.requires && <span className="wf-muted" style={{ fontSize: 14 }}>{t("economy.needs", { name: nodeName(mode, loc, def.requires) })}</span>}
            <Button variant="primary" style={{ marginLeft: "auto" }} disabled={!can || !researched} onClick={() => setPicking(true)}>
              {t("realm.embassy.buildEmbassy")}
            </Button>
          </div>
        )
      )}

      {theirs && (
        <div style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
          <span style={{ fontSize: 14 }}>{t("realm.embassy.theirs", { name, field: fieldLabel(theirs.fieldId) })}</span>
          <Button style={{ marginLeft: "auto" }} disabled={!can} onClick={() => setExpelling(true)}>
            {t("realm.embassy.expel")}
          </Button>
        </div>
      )}

      <Sheet open={picking} title={t("realm.embassy.pickTitle", { name })} onClose={() => setPicking(false)}>
        <p className="wf-muted" style={{ marginTop: 0 }}>
          {t("realm.embassy.pickText", { cost: amountsText(mode, loc, def.cost), staff: Number(def.upkeep.population ?? 0) })}
        </p>
        {fields.length === 0 && <p>{t("realm.embassy.noFields")}</p>}
        <div style={{ display: "flex", flexDirection: "column", gap: 6 }}>
          {fields.map((f) => (
            <Button
              key={f.id}
              disabled={!can}
              onClick={() => {
                setPicking(false);
                onCommand({ type: "buildEmbassy", hostId: id, fieldId: f.id });
              }}
            >
              {fieldLabel(f.id)}
            </Button>
          ))}
        </div>
      </Sheet>
      <ConfirmDialog
        open={expelling}
        title={t("realm.embassy.expelTitle", { name })}
        text={t("realm.embassy.expelText")}
        confirmLabel={t("realm.embassy.expel")}
        onCancel={() => setExpelling(false)}
        onConfirm={() => {
          setExpelling(false);
          if (theirs) onCommand({ type: "expelEmbassy", embassyId: theirs.id });
        }}
      />
    </section>
  );
}
