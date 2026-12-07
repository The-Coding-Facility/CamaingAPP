import { useTranslation } from "react-i18next";

export interface ViewAsOption {
  id: string;
  label: string;
  color?: string;
}

/** Host view ↔ a player's view (Test mode / pass-and-play, or the host's own seat). */
export function ViewAsSwitcher({ options, value, onChange }: { options: ViewAsOption[]; value: string; onChange(id: string): void }) {
  const { t } = useTranslation();
  if (options.length < 2) return null;
  return (
    <label style={{ display: "flex", alignItems: "center", gap: 8 }}>
      <span className="wf-label" style={{ margin: 0 }}>
        {t("campaign.viewAs")}
      </span>
      <select className="wf-input" style={{ minHeight: 40, width: "auto", padding: "4px 8px" }} value={value} onChange={(e) => onChange(e.target.value)}>
        {options.map((o) => (
          <option key={o.id} value={o.id}>
            {o.label}
          </option>
        ))}
      </select>
    </label>
  );
}
