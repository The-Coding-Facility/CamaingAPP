import { useEffect, useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import { soldierPopulation, viewRecruitBlocker, viewRecruitRounds, type Command, type Gear, type NewSoldier, type PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { FieldGrid, NumberField, SelectField, TextField } from "../components/Fields.js";
import { Sheet } from "../components/Sheet.js";
import { useLocalized } from "../state/localized.js";
import { fieldLabel as fieldName } from "../map/field-label.js";
import { goldWord } from "./economy-text.js";
import { modeHas } from "./mode-pages.js";
import { ItemPicker, myItems, picksCost, picksList, type Picks } from "./price-list-ui.js";

interface GearPickerProps {
  title: string;
  nameLabel: string;
  descriptionLabel: string;
  addLabel: string;
  value: Gear[];
  suggestions: Gear[];
  onChange(v: Gear[]): void;
}

/** Equipment or skills: chips of what is chosen, reusable picks, and a small form for a new entry. */
export function GearPicker({ title, nameLabel, descriptionLabel, addLabel, value, suggestions, onChange }: GearPickerProps) {
  const { t } = useTranslation();
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [editing, setEditing] = useState(false);
  const close = () => {
    setName("");
    setDescription("");
    setEditing(false);
  };
  const chosen = new Set(value.map((g) => g.name.toLowerCase()));
  const picks = suggestions.filter((g) => !chosen.has(g.name.toLowerCase()));
  const add = (g: Gear) => onChange([...value, { name: g.name.trim(), description: g.description.trim() }]);
  return (
    <fieldset style={{ border: "1px solid var(--wf-line-soft)", padding: "8px 10px", margin: 0, display: "flex", flexDirection: "column", gap: 6 }}>
      <legend className="wf-kicker" style={{ fontSize: 10, padding: "0 4px" }}>
        {title}
      </legend>
      {value.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {value.map((g) => (
            <span key={g.name} className="wf-mono" style={{ fontSize: 12, border: "1px solid var(--wf-line)", padding: "2px 6px", display: "inline-flex", gap: 6, alignItems: "center" }} title={g.description}>
              {g.name}
              <button type="button" aria-label={t("army.remove", { name: g.name })} style={{ background: "none", border: 0, color: "inherit", cursor: "pointer", padding: 0 }} onClick={() => onChange(value.filter((x) => x !== g))}>
                ✕
              </button>
            </span>
          ))}
        </div>
      )}
      {picks.length > 0 && (
        <div style={{ display: "flex", flexWrap: "wrap", gap: 6 }}>
          {picks.map((g) => (
            <button key={g.name} type="button" className="wf-btn wf-btn-ghost" style={{ minHeight: 30, padding: "0 8px", fontSize: 12 }} title={g.description} onClick={() => add(g)}>
              + {g.name}
            </button>
          ))}
        </div>
      )}
      {editing ? (
        <>
          <FieldGrid>
            <TextField label={nameLabel} value={name} maxLength={60} onChange={setName} />
            <TextField label={descriptionLabel} value={description} maxLength={500} onChange={setDescription} />
          </FieldGrid>
          <div style={{ display: "flex", gap: 8 }}>
            <Button
              style={{ minHeight: 32, fontSize: 12 }}
              disabled={!name.trim() || chosen.has(name.trim().toLowerCase())}
              onClick={() => {
                add({ name, description });
                close();
              }}
            >
              {t("army.addConfirm")}
            </Button>
            <Button variant="ghost" style={{ minHeight: 32, fontSize: 12 }} onClick={close}>
              {t("common.cancel")}
            </Button>
          </div>
        </>
      ) : (
        // 0.10.0: the form for a new entry opens on demand, so the recruit form stays short.
        <Button variant="ghost" style={{ alignSelf: "flex-start", minHeight: 32, fontSize: 12 }} aria-label={addLabel} onClick={() => setEditing(true)}>
          + {addLabel}
        </Button>
      )}
    </fieldset>
  );
}

interface Props {
  open: boolean;
  /** Preselected recruitment site (e.g. from the map). */
  site?: { fieldId: string; siteId: string } | null;
  view: PlayerView;
  mode: ModeData;
  busy: boolean;
  onClose(): void;
  onCommand(cmd: Command): void;
}

const uniqueByName = (list: Gear[]) => [...new Map(list.map((g) => [g.name.toLowerCase(), g])).values()];

/** Recruit form (spec §9.13): site, class, name, hero type, type, models, price, equipment, skills. */
export function RecruitPanel({ open, site, view, mode, busy, onClose, onCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const sites = view.me?.recruitSites ?? [];
  const firstFree = sites.find((x) => !x.busy) ?? sites[0];
  const [siteKey, setSiteKey] = useState("");
  const [kind, setKind] = useState<NewSoldier["kind"]>("unit");
  const [name, setName] = useState("");
  const [heroType, setHeroType] = useState("");
  const types = Object.entries(mode.units.types).filter(([id]) => id !== "character");
  const [typeId, setTypeId] = useState(types[0]?.[0] ?? "infantry");
  const [models, setModels] = useState(10);
  const [points, setPoints] = useState(100);
  const [equipment, setEquipment] = useState<Gear[]>([]);
  const [skills, setSkills] = useState<Gear[]>([]);
  const [picks, setPicks] = useState<Picks>({});
  const listItems = myItems(view, mode);
  const itemsCost = picksCost(listItems, picks);

  useEffect(() => {
    if (open) setSiteKey(site ? `${site.fieldId}|${site.siteId}` : firstFree ? `${firstFree.fieldId}|${firstFree.siteId}` : "");
  }, [open, site, firstFree]);

  const own = view.forces.filter((f) => f.ownerId === view.me?.id).flatMap((f) => f.soldiers ?? []);
  const usedEquipment = useMemo(() => uniqueByName([...(view.me?.items ?? []), ...own.flatMap((s) => s.equipment)]), [view, own]);
  const usedSkills = useMemo(() => uniqueByName(own.flatMap((s) => s.skills)), [own]);

  const [fieldId = "", siteId = ""] = siteKey.split("|");
  const soldier: NewSoldier = {
    kind,
    name: name.trim(),
    typeId,
    ...(kind === "character" && heroType.trim() ? { heroType: heroType.trim() } : {}),
    models: kind === "character" ? 1 : Number.isFinite(models) ? models : 0,
    points: Number.isFinite(points) ? points : -1,
    equipment,
    skills,
  };
  // 0.12.0: listed equipment adds its costs (the check uses the total).
  const total = (Number.isFinite(points) ? points : 0) + itemsCost;
  const blocker = view.me ? viewRecruitBlocker(view, mode, fieldId, siteId, { ...soldier, points: Number.isFinite(points) ? total : -1 }) : "NOT_A_SITE";
  const rounds = Number.isFinite(points) ? viewRecruitRounds(view, mode, soldier) : 0;
  const siteName = (x: (typeof sites)[number]) => {
    const f = view.fields.find((ff) => ff.id === x.fieldId);
    return `${loc(mode.buildings[x.typeId]?.name) || x.typeId} · ${fieldName(t, loc, mode, f)}${x.busy ? ` · ${t("army.siteBusy")}` : ""}`;
  };

  const reset = () => {
    setName("");
    setHeroType("");
    setEquipment([]);
    setSkills([]);
    setPicks({});
  };

  return (
    <Sheet open={open} title={t("army.recruitTitle")} onClose={onClose}>
      <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <SelectField label={t("army.site")} value={siteKey} options={sites.map((x) => ({ value: `${x.fieldId}|${x.siteId}`, label: siteName(x), disabled: x.busy }))} onChange={setSiteKey} />
        <div role="radiogroup" aria-label={t("army.class")} style={{ display: "flex", gap: 6 }}>
          {(["unit", "character"] as const).map((k) => (
            <button key={k} type="button" role="radio" aria-checked={kind === k} className={kind === k ? "wf-btn wf-btn-primary" : "wf-btn"} style={{ flex: 1 }} onClick={() => setKind(k)}>
              {t(`army.kind_${k}`)}
            </button>
          ))}
        </div>
        <FieldGrid>
          <TextField label={t("army.name")} value={name} maxLength={60} onChange={setName} />
          {kind === "character" && <TextField label={t("army.heroType")} value={heroType} maxLength={60} onChange={setHeroType} />}
          <SelectField label={t("army.type")} value={typeId} options={types.map(([id, def]) => ({ value: id, label: loc(def.name) }))} onChange={setTypeId} />
          {kind === "unit" && <NumberField label={t("army.models")} value={models} min={1} max={1000} onChange={setModels} />}
          <NumberField label={goldWord(mode, loc) ? t("army.priceIn", { res: goldWord(mode, loc) }) : t("army.price")} value={points} min={0} max={100000} onChange={setPoints} />
        </FieldGrid>
        <GearPicker
          title={t("army.equipment")}
          nameLabel={t("army.equipmentName")}
          descriptionLabel={t("army.equipmentDescription")}
          addLabel={t("army.addEquipment")}
          value={equipment}
          suggestions={usedEquipment}
          onChange={setEquipment}
        />
        <ItemPicker items={listItems} picks={picks} gold={goldWord(mode, loc) ?? t("approvals.gold")} onChange={setPicks} />
        <GearPicker title={t("army.skills")} nameLabel={t("army.skillName")} descriptionLabel={t("army.skillDescription")} addLabel={t("army.addSkill")} value={skills} suggestions={usedSkills} onChange={setSkills} />
        <p className="wf-muted" style={{ margin: 0, fontSize: 13 }}>
          {modeHas(mode, "population") ? t("army.preview", { count: rounds, pop: soldierPopulation(mode, soldier) }) : t("army.ready", { count: rounds })}
        </p>
        {blocker && <p style={{ margin: 0, fontSize: 13, color: "var(--wf-warn)" }}>{t(`army.why.${blocker}`)}</p>}
        <Button
          variant="primary"
          disabled={busy || !!blocker}
          onClick={() => {
            const items = picksList(picks);
            onCommand({ type: "recruit", fieldId, siteId, soldier, ...(items.length > 0 ? { items } : {}) });
            reset();
            onClose();
          }}
        >
          {goldWord(mode, loc) ? t("army.recruitForIn", { gold: total, res: goldWord(mode, loc) }) : t("army.recruitFor", { gold: total })}
        </Button>
      </div>
    </Sheet>
  );
}
