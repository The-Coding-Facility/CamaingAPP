import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Sheet } from "../components/Sheet.js";

export type TabId = "overview" | "atlas" | "armies" | "economy" | "research" | "market" | "edicts" | "diplomacy" | "messages" | "calendar" | "quests" | "events" | "logs" | "players" | "settings";

interface Props {
  tabs: TabId[];
  /** Tabs that sit behind "More" on phones (wide screens show them inline). */
  extra?: TabId[];
  current: TabId;
  onChange(t: TabId): void;
}

/** i18n key of a tab's label ("events" is taken by the overview card). */
const tabLabel = (id: TabId) => (id === "events" ? "campaign.events_tab" : `campaign.${id}`);

/** Bottom tab bar on phones (with a "More" sheet), top tabs on wide screens (CSS). */
export function TabBar({ tabs, extra = [], current, onChange }: Props) {
  const { t } = useTranslation();
  const [moreOpen, setMoreOpen] = useState(false);
  const hidden = tabs.filter((id) => extra.includes(id));
  return (
    <>
      <nav className="wf-tabs" role="tablist" aria-label={t("campaign.info")}>
        {tabs.map((id) => (
          <button key={id} type="button" role="tab" className={hidden.includes(id) ? "wf-tab wf-tab-extra" : "wf-tab"} aria-selected={current === id} onClick={() => onChange(id)}>
            <TabIcon id={id} />
            {t(tabLabel(id))}
          </button>
        ))}
        {hidden.length > 0 && (
          <button type="button" className="wf-tab wf-tab-more" aria-haspopup="dialog" aria-current={hidden.includes(current) ? "page" : undefined} style={hidden.includes(current) ? { color: "var(--wf-accent)" } : undefined} onClick={() => setMoreOpen(true)}>
            <TabIcon id="more" />
            {t("campaign.more")}
          </button>
        )}
      </nav>
      <Sheet open={moreOpen} title={t("campaign.moreTitle")} onClose={() => setMoreOpen(false)}>
        <div style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          {hidden.map((id) => (
            <button
              key={id}
              type="button"
              className="wf-btn wf-btn-block"
              aria-current={current === id ? "page" : undefined}
              style={{ justifyContent: "flex-start", gap: 12, borderColor: current === id ? "var(--wf-accent)" : undefined }}
              onClick={() => {
                setMoreOpen(false);
                onChange(id);
              }}
            >
              <TabIcon id={id} />
              {t(tabLabel(id))}
            </button>
          ))}
        </div>
      </Sheet>
    </>
  );
}

function TabIcon({ id }: { id: TabId | "more" }) {
  const p = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (id === "overview") return <svg {...p}><path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z" /></svg>;
  if (id === "atlas") return <svg {...p}><path d="m12 3 7.8 4.5v9L12 21l-7.8-4.5v-9z" /><path d="M12 12 4.2 7.5M12 12l7.8-4.5M12 12v9" /></svg>;
  if (id === "armies") return <svg {...p}><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" /><path d="M9 12l2 2 4-4" /></svg>;
  if (id === "economy") return <svg {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>;
  if (id === "research") return <svg {...p}><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3" /><path d="M7.5 15h9" /></svg>;
  if (id === "market") return <svg {...p}><path d="M3 9h18l-1.5-5h-15zM5 9v11h14V9M9 20v-6h6v6" /></svg>;
  if (id === "edicts") return <svg {...p}><path d="M6 3h10l3 3v15H6z" /><path d="M9 9h7M9 13h7M9 17h4" /></svg>;
  if (id === "diplomacy") return <svg {...p}><path d="M3 12l4-4 4 3 3-3 7 6-4 4-3-2-3 3z" /><path d="M7 8 4 5M17 8l3-3" /></svg>;
  if (id === "messages") return <svg {...p}><path d="M4 5h16v11H9l-5 4z" /></svg>;
  if (id === "calendar") return <svg {...p}><rect x="3" y="5" width="18" height="16" rx="1" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>;
  if (id === "quests") return <svg {...p}><path d="M5 21V4M5 4h12l-2 4 2 4H5" /></svg>;
  if (id === "events") return <svg {...p}><path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6zM10 19a2 2 0 0 0 4 0" /></svg>;
  if (id === "logs") return <svg {...p}><path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" /></svg>;
  if (id === "more") return <svg {...p}><circle cx="5" cy="12" r="1.6" /><circle cx="12" cy="12" r="1.6" /><circle cx="19" cy="12" r="1.6" /></svg>;
  if (id === "players") return <svg {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.8-3.5 3.2-5.5 6-5.5s5.2 2 6 5.5M16 11a3 3 0 1 0 0-6M18 20c-.3-1.8-1-3.3-2-4.3" /></svg>;
  return <svg {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></svg>;
}
