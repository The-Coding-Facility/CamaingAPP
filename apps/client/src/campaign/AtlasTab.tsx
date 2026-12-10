import { useTranslation } from "react-i18next";
import { useCallback, useState } from "react";
import type { Command, ForceView, PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import type { AtlasView } from "../map/colors.js";
import { FieldSheet } from "../map/FieldSheet.js";
import { HexMap } from "../map/HexMap.js";
import { BuildPanel } from "./BuildPanel.js";

interface Props {
  view: PlayerView;
  mode: ModeData;
  canAct: boolean;
  busy: boolean;
  error: string | null;
  onCommand(cmd: Command): void;
  onRecruitAt?(site: { fieldId: string; siteId: string }): void;
}

export function AtlasTab({ view, mode, canAct, busy, error, onCommand, onRecruitAt }: Props) {
  const { t } = useTranslation();
  const [atlasView, setAtlasView] = useState<AtlasView>("normal");
  const [selected, setSelected] = useState<string | null>(null);
  const me = view.me?.id ?? null;
  const myForces = view.forces.filter((f) => f.ownerId === me);
  const [activeId, setActiveId] = useState<string | null>(null);
  const activeForce: ForceView | null = myForces.find((f) => f.id === activeId) ?? myForces[0] ?? null;
  const field = view.fields.find((f) => f.id === selected) ?? null;
  const [buildOn, setBuildOn] = useState<string | null>(null);

  // Stable, so the memoised map does not redraw when the tab re-renders for other reasons.
  const select = useCallback(
    (id: string) => {
      setSelected(id);
      const own = view.forces.find((f) => f.ownerId === me && f.fieldId === id);
      if (own) setActiveId(own.id);
    },
    [view.forces, me],
  );

  return (
    <div>
      <div role="tablist" aria-label={t("campaign.atlas")} style={{ display: "flex", gap: 4, padding: 3, border: "1px solid var(--wf-line-soft)", marginBottom: 8 }}>
        {(["normal", "diplomatic", "economic"] as const).map((v) => (
          <button
            key={v}
            type="button"
            role="tab"
            aria-selected={atlasView === v}
            onClick={() => setAtlasView(v)}
            className="wf-seg"
          >
            {t(`campaign.view${v[0]!.toUpperCase()}${v.slice(1)}`)}
          </button>
        ))}
      </div>
      {myForces.length > 1 && (
        <div style={{ display: "flex", gap: 6, overflowX: "auto", marginBottom: 8 }}>
          {myForces.map((f) => (
            <button key={f.id} type="button" className="wf-btn" aria-pressed={activeForce?.id === f.id} onClick={() => setActiveId(f.id)} style={{ minHeight: 34, fontSize: 12, borderColor: activeForce?.id === f.id ? "var(--wf-accent)" : undefined }}>
              {f.name ?? t("campaign.army")}
            </button>
          ))}
        </div>
      )}
      <HexMap view={view} mode={mode} atlasView={atlasView} me={me} selected={selected} onSelect={select} />
      {field ? (
        <FieldSheet field={field} view={view} mode={mode} activeForce={activeForce} canAct={canAct} busy={busy} error={error} onCommand={onCommand} onBuild={setBuildOn} onRecruitAt={onRecruitAt} />
      ) : (
        <p className="wf-muted" style={{ textAlign: "center", fontSize: 14 }}>
          {t("campaign.tapHint")}
        </p>
      )}
      <BuildPanel target={buildOn ? { fieldId: buildOn } : null} view={view} mode={mode} busy={busy} onClose={() => setBuildOn(null)} onCommand={onCommand} />
    </div>
  );
}
