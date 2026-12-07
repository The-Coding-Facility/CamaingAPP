import type { ReactNode } from "react";
import { Link } from "react-router";
import { useTheme } from "../theme/ThemeProvider.js";

interface Props {
  index: number;
  title: string;
  sub: string;
  icon: ReactNode;
  to?: string;
  disabled?: boolean;
  badge?: string;
}

const ROMAN = ["I", "II", "III", "IV", "V", "VI", "VII", "VIII"];

/** A main-menu entry: a table-of-contents line in the Fantasy book, a HUD tile in Sci-Fi. */
export function Tile({ index, title, sub, icon, to, disabled, badge }: Props) {
  const { theme } = useTheme();
  const inner =
    theme === "fantasy" ? (
      <>
        <span style={{ flex: "none", width: 30, fontFamily: "var(--wf-font-display)", fontWeight: 700, fontSize: 16, color: "var(--wf-accent)" }}>{ROMAN[index] ?? index + 1}</span>
        <span style={{ display: "flex", flexDirection: "column", flex: "none", maxWidth: "62%" }}>
          <span style={{ fontSize: 20, fontWeight: 500, lineHeight: 1.15 }}>{title}</span>
          <span style={{ fontSize: 14, fontStyle: "italic", color: "var(--wf-text-3)" }}>{badge ?? sub}</span>
        </span>
        <span aria-hidden="true" style={{ flex: 1, borderBottom: "2px dotted rgba(91,67,48,.45)", transform: "translateY(-6px)", alignSelf: "flex-end" }} />
        <span aria-hidden="true" style={{ flex: "none", fontSize: 15, color: "var(--wf-text-2)" }}>{(index + 1) * 7}</span>
      </>
    ) : (
      <span style={{ display: "flex", flexDirection: "column", gap: 8, height: "100%" }}>
        <span style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <span style={{ display: "flex", width: 40, height: 40, alignItems: "center", justifyContent: "center", border: "1px solid rgba(255,59,71,.45)", color: "var(--wf-accent)", clipPath: "polygon(8px 0,100% 0,100% calc(100% - 8px),calc(100% - 8px) 100%,0 100%,0 8px)" }}>{icon}</span>
          <span className="wf-mono" style={{ fontSize: 10, color: "var(--wf-text-3)" }}>{String(index + 1).padStart(2, "0")}</span>
        </span>
        <span style={{ fontFamily: "var(--wf-font-display)", fontWeight: 700, fontSize: 16, letterSpacing: ".06em", textTransform: "uppercase", lineHeight: 1.2 }}>{title}</span>
        <span style={{ fontSize: 12, color: "var(--wf-text-2)", lineHeight: 1.35 }}>{sub}</span>
        {badge && (
          <span className="wf-badge" style={{ alignSelf: "flex-start", marginTop: "auto" }}>
            {badge}
          </span>
        )}
      </span>
    );

  const style =
    theme === "fantasy"
      ? { display: "flex", alignItems: "baseline", gap: 10, minHeight: 58, padding: "8px 6px", borderBottom: "1px solid rgba(91,67,48,.25)", color: "var(--wf-text)", opacity: disabled ? 0.5 : 1 }
      : {
          display: "block",
          position: "relative" as const,
          minHeight: 150,
          padding: 14,
          boxSizing: "border-box" as const,
          background: "linear-gradient(160deg, rgba(22,26,38,.95), rgba(12,14,20,.95))",
          border: "1px solid rgba(255,59,71,.35)",
          clipPath: "polygon(12px 0,100% 0,100% calc(100% - 12px),calc(100% - 12px) 100%,0 100%,0 12px)",
          color: "var(--wf-text)",
          opacity: disabled ? 0.5 : 1,
        };

  if (disabled || !to)
    return (
      <div aria-disabled="true" style={style}>
        {inner}
      </div>
    );
  return (
    <Link to={to} style={style} className={theme === "scifi" ? "wf-tile" : "wf-toc"}>
      {inner}
    </Link>
  );
}
