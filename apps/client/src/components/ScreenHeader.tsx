import type { ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate } from "react-router";

/** Title bar of sub-screens with a back button. */
export function ScreenHeader({ title, kicker, back = "/", right }: { title: string; kicker?: string; back?: string | number; right?: ReactNode }) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  return (
    // The buttons on the right move below the title when the title would get too narrow to read (phones).
    <header style={{ display: "flex", alignItems: "center", gap: 10, marginBottom: 16, flexWrap: "wrap" }}>
      <button type="button" className="wf-btn wf-btn-ghost" aria-label={t("common.back")} onClick={() => (typeof back === "number" ? navigate(back) : navigate(back))} style={{ minHeight: 44, padding: "0 8px" }}>
        <svg width="22" height="22" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" strokeLinecap="round" aria-hidden="true">
          <path d="m15 6-6 6 6 6" />
        </svg>
      </button>
      <div style={{ flex: "1 1 150px", minWidth: 0 }}>
        {kicker && (
          <p className="wf-kicker" style={{ margin: 0, whiteSpace: "nowrap", overflow: "hidden", textOverflow: "ellipsis" }}>
            {kicker}
          </p>
        )}
        <h1 className="wf-title" style={{ fontSize: title.length > 22 ? 18 : title.length > 14 ? 20 : 24, overflow: "hidden", display: "-webkit-box", WebkitLineClamp: 2, WebkitBoxOrient: "vertical", overflowWrap: "break-word" }}>
          {title}
        </h1>
      </div>
      {right && <div style={{ marginLeft: "auto" }}>{right}</div>}
    </header>
  );
}
