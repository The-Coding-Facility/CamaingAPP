import { useEffect, useRef } from "react";
import { useTranslation } from "react-i18next";
import { useTheme } from "../theme/ThemeProvider.js";

export type TabId = "overview" | "atlas" | "armies" | "economy" | "research" | "abilities" | "market" | "edicts" | "diplomacy" | "messages" | "calendar" | "quests" | "events" | "logs" | "players" | "settings";
export type GroupId = "situation" | "map" | "army" | "realm" | "court" | "campaign";

/** The campaign menu: five groups and the campaign (⚙) button, each with its pages. */
export const TAB_GROUPS: { id: GroupId; tabs: TabId[] }[] = [
  { id: "situation", tabs: ["overview", "events", "logs"] },
  { id: "map", tabs: ["atlas"] },
  { id: "army", tabs: ["armies"] },
  { id: "realm", tabs: ["economy", "research", "abilities", "market", "edicts"] },
  { id: "court", tabs: ["diplomacy", "messages", "calendar", "quests"] },
  { id: "campaign", tabs: ["players", "settings"] },
];

export const groupOf = (tab: TabId): GroupId => TAB_GROUPS.find((g) => g.tabs.includes(tab))!.id;

interface Props {
  /** Pages this viewer has (in any order). */
  tabs: TabId[];
  current: TabId;
  onChange(t: TabId): void;
}

/** i18n key of a tab's label ("events" is taken by the overview card). */
const tabLabel = (id: TabId) => (id === "events" ? "campaign.events_tab" : `campaign.${id}`);

/**
 * Groups on top, the chosen group's pages below (owner's choice, 0.6.0). Each group remembers the page
 * last open in it. Before the campaign starts there are only a few pages: a plain row without groups.
 */
export function TabBar({ tabs, current, onChange }: Props) {
  const { t } = useTranslation();
  const { theme } = useTheme();
  // Fantasy calls the map group "Atlas" (owner, 0.8.0).
  const groupLabel = (id: GroupId) => (id === "map" && theme === "fantasy" ? t("campaign.group_map_fantasy") : t(`campaign.group_${id}`));
  const last = useRef<Partial<Record<GroupId, TabId>>>({});
  const groups = TAB_GROUPS.map((g) => ({ ...g, tabs: g.tabs.filter((x) => tabs.includes(x)) })).filter((g) => g.tabs.length > 0);
  const active = groupOf(current);
  useEffect(() => {
    last.current[groupOf(current)] = current;
  }, [current]);

  if (tabs.length <= 3) {
    return (
      <nav className="wf-menu">
        <div className="wf-subtabs" role="tablist" aria-label={t("campaign.info")}>
          {tabs.map((id) => (
            <SubTab key={id} id={id} current={current} onChange={onChange} label={t(tabLabel(id))} />
          ))}
        </div>
      </nav>
    );
  }
  const open = groups.find((g) => g.id === active);
  return (
    <nav className="wf-menu">
      <div className="wf-groups" role="tablist" aria-label={t("campaign.sections")}>
        {groups.map((g) => {
          const label = groupLabel(g.id);
          const icon = g.id === "campaign";
          return (
            <button
              key={g.id}
              type="button"
              role="tab"
              className={icon ? "wf-group wf-group-icon" : "wf-group"}
              aria-selected={g.id === active}
              aria-label={icon ? label : undefined}
              title={icon ? label : undefined}
              onClick={() => {
                const remembered = last.current[g.id];
                onChange(remembered && g.tabs.includes(remembered) ? remembered : g.tabs[0]!);
              }}
            >
              <GroupIcon id={g.id} />
              {!icon && <span>{label}</span>}
            </button>
          );
        })}
      </div>
      {open && open.tabs.length > 1 && (
        // One row per group (keyed): a new group's row starts at its first page, not scrolled to where the last row was.
        <div key={open.id} className="wf-subtabs" role="tablist" aria-label={groupLabel(open.id)}>
          {open.tabs.map((id) => (
            <SubTab key={id} id={id} current={current} onChange={onChange} label={t(tabLabel(id))} />
          ))}
        </div>
      )}
    </nav>
  );
}

function SubTab({ id, current, onChange, label }: { id: TabId; current: TabId; onChange(t: TabId): void; label: string }) {
  const ref = useRef<HTMLButtonElement>(null);
  const active = current === id;
  // The page shown is always in sight in a row wider than the phone.
  useEffect(() => {
    if (active) ref.current?.scrollIntoView?.({ block: "nearest", inline: "nearest" });
  }, [active]);
  return (
    <button ref={ref} type="button" role="tab" className="wf-subtab" aria-selected={active} onClick={() => onChange(id)}>
      <TabIcon id={id} />
      {label}
    </button>
  );
}

const GROUP_ICON: Record<GroupId, TabId | "crown"> = { situation: "overview", map: "atlas", army: "armies", realm: "crown", court: "diplomacy", campaign: "settings" };

function GroupIcon({ id }: { id: GroupId }) {
  const which = GROUP_ICON[id];
  if (which === "crown") {
    return (
      <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth={1.7} strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
        <path d="M3 8l4.5 4L12 5l4.5 7L21 8l-2 11H5z" />
        <path d="M5 19h14" />
      </svg>
    );
  }
  return <TabIcon id={which} />;
}

function TabIcon({ id }: { id: TabId }) {
  const p = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.7, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };
  if (id === "overview") return <svg {...p}><path d="M4 4h7v7H4zM13 4h7v4h-7zM13 10h7v10h-7zM4 13h7v7H4z" /></svg>;
  if (id === "atlas") return <svg {...p}><path d="m12 3 7.8 4.5v9L12 21l-7.8-4.5v-9z" /><path d="M12 12 4.2 7.5M12 12l7.8-4.5M12 12v9" /></svg>;
  if (id === "armies") return <svg {...p}><path d="M12 3l7 3v6c0 4.5-3 7.5-7 9-4-1.5-7-4.5-7-9V6z" /><path d="M9 12l2 2 4-4" /></svg>;
  if (id === "economy") return <svg {...p}><path d="M4 20V10M10 20V4M16 20v-7M22 20H2" /></svg>;
  if (id === "abilities") return <svg {...p}><path d="M13 2 4 14h7l-1 8 9-12h-7z" /></svg>;
  if (id === "research") return <svg {...p}><path d="M9 3h6M10 3v6l-5 9a2 2 0 0 0 1.7 3h10.6a2 2 0 0 0 1.7-3l-5-9V3" /><path d="M7.5 15h9" /></svg>;
  if (id === "market") return <svg {...p}><path d="M3 9h18l-1.5-5h-15zM5 9v11h14V9M9 20v-6h6v6" /></svg>;
  if (id === "edicts") return <svg {...p}><path d="M6 3h10l3 3v15H6z" /><path d="M9 9h7M9 13h7M9 17h4" /></svg>;
  if (id === "diplomacy") return <svg {...p}><path d="M3 12l4-4 4 3 3-3 7 6-4 4-3-2-3 3z" /><path d="M7 8 4 5M17 8l3-3" /></svg>;
  if (id === "messages") return <svg {...p}><path d="M4 5h16v11H9l-5 4z" /></svg>;
  if (id === "calendar") return <svg {...p}><rect x="3" y="5" width="18" height="16" rx="1" /><path d="M3 10h18M8 3v4M16 3v4" /></svg>;
  if (id === "quests") return <svg {...p}><path d="M5 21V4M5 4h12l-2 4 2 4H5" /></svg>;
  if (id === "events") return <svg {...p}><path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6zM10 19a2 2 0 0 0 4 0" /></svg>;
  if (id === "logs") return <svg {...p}><path d="M5 4h14v16H5zM8 8h8M8 12h8M8 16h5" /></svg>;
  if (id === "players") return <svg {...p}><circle cx="9" cy="8" r="3.2" /><path d="M3 20c.8-3.5 3.2-5.5 6-5.5s5.2 2 6 5.5M16 11a3 3 0 1 0 0-6M18 20c-.3-1.8-1-3.3-2-4.3" /></svg>;
  return <svg {...p}><circle cx="12" cy="12" r="3" /><path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" /></svg>;
}
