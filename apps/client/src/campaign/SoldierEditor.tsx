import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import type { Gear, HostCommand, Soldier, Wound } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { FieldGrid, NumberField, SelectField, TextField } from "../components/Fields.js";
import { Sheet } from "../components/Sheet.js";
import { useLocalized } from "../state/localized.js";
import { GearPicker } from "./RecruitPanel.js";
import { injuryText } from "./military-text.js";
import { goldWord } from "./economy-text.js";

interface Props {
  target: { forceId: string; soldier: Soldier } | null;
  mode: ModeData;
  busy: boolean;
  onClose(): void;
  onHostCommand(cmd: HostCommand): void;
}

/** Host editor for one soldier (spec §8: edit armies → player notified). */
export function SoldierEditor({ target, mode, busy, onClose, onHostCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const s = target?.soldier;
  const [name, setName] = useState("");
  const [heroType, setHeroType] = useState("");
  const [typeId, setTypeId] = useState("infantry");
  const [models, setModels] = useState(1);
  const [points, setPoints] = useState(0);
  const [notes, setNotes] = useState("");
  const [out, setOut] = useState(0);
  const [equipment, setEquipment] = useState<Gear[]>([]);
  const [skills, setSkills] = useState<Gear[]>([]);
  const [wounds, setWounds] = useState<Wound[]>([]);
  const [confirm, setConfirm] = useState(false);

  useEffect(() => {
    if (!s) return;
    setName(s.name);
    setHeroType(s.heroType ?? "");
    setTypeId(s.typeId);
    setModels(s.models);
    setPoints(s.points);
    setNotes(s.notes ?? "");
    setOut(s.unavailableRounds ?? 0);
    setEquipment(s.equipment);
    setSkills(s.skills);
    setWounds(s.wounds);
  }, [s]);

  if (!target || !s) return <Sheet open={false} title="" onClose={onClose}>{null}</Sheet>;
  const types = Object.entries(mode.units.types).filter(([id]) => id !== "character");
  return (
    <>
      <Sheet open title={t("army.editTitle", { name: s.name })} onClose={onClose}>
        <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
          <FieldGrid>
            <TextField label={t("army.name")} value={name} maxLength={60} onChange={setName} />
            {s.kind === "character" && <TextField label={t("army.heroType")} value={heroType} maxLength={60} onChange={setHeroType} />}
            <SelectField label={t("army.type")} value={typeId} options={types.map(([id, def]) => ({ value: id, label: loc(def.name) }))} onChange={setTypeId} />
            {s.kind === "unit" && <NumberField label={t("army.models")} value={models} min={1} max={1000} onChange={setModels} />}
            <NumberField label={goldWord(mode, loc) ? t("army.priceIn", { res: goldWord(mode, loc) }) : t("army.price")} value={points} min={0} max={100000} onChange={setPoints} />
            <NumberField label={t("army.unavailableRounds")} value={out} min={0} max={99} onChange={setOut} />
          </FieldGrid>
          <TextField label={t("army.notes")} value={notes} maxLength={1000} onChange={setNotes} />
          <GearPicker title={t("army.equipment")} nameLabel={t("army.equipmentName")} descriptionLabel={t("army.equipmentDescription")} addLabel={t("army.addEquipment")} value={equipment} suggestions={[]} onChange={setEquipment} />
          <GearPicker title={t("army.skills")} nameLabel={t("army.skillName")} descriptionLabel={t("army.skillDescription")} addLabel={t("army.addSkill")} value={skills} suggestions={[]} onChange={setSkills} />
          {wounds.length > 0 && (
            <div>
              <div className="wf-kicker" style={{ fontSize: 10 }}>{t("army.woundsList")}</div>
              {wounds.map((w, i) => (
                <div key={i} style={{ display: "flex", gap: 8, alignItems: "center", fontSize: 13 }}>
                  <span style={{ flex: 1 }}>{injuryText(mode, loc, w)}</span>
                  <button type="button" className="wf-btn wf-btn-ghost" style={{ minHeight: 28, padding: "0 8px" }} aria-label={t("army.remove", { name: injuryText(mode, loc, w) })} onClick={() => setWounds(wounds.filter((x) => x !== w))}>
                    ✕
                  </button>
                </div>
              ))}
            </div>
          )}
          <div style={{ display: "flex", gap: 8, flexWrap: "wrap" }}>
            <Button
              variant="primary"
              disabled={busy || !name.trim() || !Number.isFinite(points) || !Number.isFinite(models)}
              onClick={() => {
                onHostCommand({
                  type: "editSoldier",
                  forceId: target.forceId,
                  soldierId: s.id,
                  patch: { name: name.trim(), ...(s.kind === "character" ? { heroType: heroType.trim() } : {}), typeId, models: s.kind === "character" ? 1 : models, points, notes, unavailableRounds: Number.isFinite(out) ? out : 0, equipment, skills, wounds },
                });
                onClose();
              }}
            >
              {t("army.save")}
            </Button>
            <Button variant="ghost" disabled={busy} onClick={() => setConfirm(true)}>
              {t("army.removeSoldier")}
            </Button>
          </div>
        </div>
      </Sheet>
      <ConfirmDialog
        open={confirm}
        title={t("army.removeTitle", { name: s.name })}
        text={t("army.removeText")}
        confirmLabel={t("army.removeSoldier")}
        danger
        onCancel={() => setConfirm(false)}
        onConfirm={() => {
          setConfirm(false);
          onHostCommand({ type: "removeSoldier", forceId: target.forceId, soldierId: s.id });
          onClose();
        }}
      />
    </>
  );
}
