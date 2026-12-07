import { useTranslation } from "react-i18next";

export type TabId = "overview" | "atlas" | "players" | "settings";

/** Bottom tab bar on phones, top tabs on wide screens (CSS). */
export function TabBar({ tabs, current, onChange }: { tabs: TabId[]; current: TabId; onChange(t: TabId): void }) {
  const { t } = useTranslation();
  return (
    <nav className="wf-tabs" role="tablist" aria-label={t("campaign.info")}>
      {tabs.map((id) => (
        <button key={id} type="button" role="tab" className="wf-tab" aria-selected={current === id} onClick={() => onChange(id)}>
          <TabIcon id={id} />
          {t(`campaign.${id}`)}
        </button>
      ))}
    </nav>
  );
}

function TabIcon({ id }: { id: TabId }) {
  const p = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (id === "overview") return <svg {...p}><path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z" /></svg>;
  if (id === "atlas") return <svg {...p}><path d="m12 3 7.8 4.5v9L12 21l-7.8-4.5v-9z" /><path d="M12 12 4.2 7.5M12 12l7.8-4.5M12 12v9" /></svg>;
  if (id === "players") return <svg {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.8-3.5 3.2-5.5 6-5.5s5.2 2 6 5.5M16 11a3 3 0 1 0 0-6M18 20c-.3-1.8-1-3.3-2-4.3" /></svg>;
  return <svg {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></svg>;
}
