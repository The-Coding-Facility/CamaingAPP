import { useTranslation } from "react-i18next";
/** Small line icons, drawn for this app (no third-party symbols). */
const base = { width: 22, height: 22, viewBox: "0 0 24 24", fill: "none", stroke: "currentColor", strokeWidth: 1.8, strokeLinecap: "round" as const, strokeLinejoin: "round" as const, "aria-hidden": true };

export const CrownIcon = () => (
  <svg {...base}>
    <path d="M3 18h18M4 18l-1-10 5 4 4-7 4 7 5-4-1 10" />
  </svg>
);
export const SwordsIcon = () => (
  <svg {...base}>
    <path d="M14.5 17.5 3 6V3h3l11.5 11.5M13 19l6-6M16 16l4 4M19 21l2-2M9.5 17.5 21 6V3h-3L6.5 14.5M11 19l-6-6M8 16l-4 4M5 21l-2-2" />
  </svg>
);
export const BookIcon = () => (
  <svg {...base}>
    <path d="M4 19.5V5a2 2 0 0 1 2-2h14v16H6.5A2.5 2.5 0 0 0 4 21.5v-2M8 7h8M8 11h6" />
  </svg>
);
export const ShieldIcon = () => (
  <svg {...base}>
    <path d="M12 3 5 6v6c0 4.5 3 7.5 7 9 4-1.5 7-4.5 7-9V6l-7-3z" />
  </svg>
);
export const GearIcon = () => (
  <svg {...base}>
    <circle cx="12" cy="12" r="3" />
    <path d="M12 2v3M12 19v3M2 12h3M19 12h3M4.9 4.9 7 7M17 17l2.1 2.1M4.9 19.1 7 17M17 7l2.1-2.1" />
  </svg>
);
export const ChevronIcon = () => (
  <svg {...base} width={18} height={18}>
    <path d="m9 6 6 6-6 6" />
  </svg>
);

/** War-Forge crest: shield with crossed strokes. */
export function Crest({ size = 58, stroke = "currentColor", inner = "#a87b2a", cross = "#8e1b1b" }: { size?: number; stroke?: string; inner?: string; cross?: string }) {
  const { t } = useTranslation();
  return (
    <svg width={size} height={size} viewBox="0 0 64 64" fill="none" stroke={stroke} strokeWidth={1.6} strokeLinecap="round" strokeLinejoin="round" role="img" aria-label={t("app.crest")}>
      <path d="M32 5 L53 13 V30 C53 44 44 53 32 59 C20 53 11 44 11 30 V13 Z" />
      <path d="M32 10 L48 16 V30 C48 41 41 48 32 53 C23 48 16 41 16 30 V16 Z" stroke={inner} strokeWidth={1} />
      <path d="M23 21 L41 43 M41 21 L23 43" stroke={cross} strokeWidth={2.2} />
    </svg>
  );
}
