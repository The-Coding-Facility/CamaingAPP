import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Navigate } from "react-router";
import { useBackend } from "../../backend/context.js";
import { ScreenHeader } from "../../components/ScreenHeader.js";
import { useMe } from "../../state/session.js";
import { Administration } from "./Administration.js";
import { Campaigns } from "./Campaigns.js";
import { Feedback } from "./Feedback.js";
import { ManualEditor } from "./ManualEditor.js";
import { Users } from "./Users.js";

const PARTS = ["users", "campaigns", "feedback", "manual", "admin"] as const;
type Part = (typeof PARTS)[number];

/** Command (spec §7): the admin's screen. Everyone else is sent back to the menu. */
export function Command() {
  const { t } = useTranslation();
  const backend = useBackend();
  const me = useMe();
  const [part, setPart] = useState<Part>("users");
  if (me.isLoading) return null;
  if (me.data?.role !== "admin" || !backend.admin) return <Navigate to="/" replace />;
  const api = backend.admin;
  return (
    <main className="wf-page">
      <ScreenHeader title={t("command.title")} kicker={t("command.kicker")} />
      <div role="tablist" aria-label={t("command.title")} style={{ display: "flex", gap: 6, flexWrap: "wrap", marginBottom: 12 }}>
        {PARTS.map((p) => (
          <button key={p} type="button" role="tab" aria-selected={part === p} className={`wf-btn${part === p ? " wf-btn-primary" : ""}`} onClick={() => setPart(p)}>
            {t(`command.tab_${p}`)}
          </button>
        ))}
      </div>
      {part === "users" && <Users api={api} meId={me.data.id} />}
      {part === "campaigns" && <Campaigns api={api} />}
      {part === "feedback" && <Feedback api={api} />}
      {part === "manual" && <ManualEditor api={api} />}
      {part === "admin" && <Administration api={api} />}
    </main>
  );
}
