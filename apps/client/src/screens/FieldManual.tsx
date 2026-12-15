import { useQuery } from "@tanstack/react-query";
import { useMemo, useState } from "react";
import { useTranslation } from "react-i18next";
import type { ContentDto, RoadmapItem } from "@warforge/shared";
import { useBackend } from "../backend/context.js";
import { ScreenHeader } from "../components/ScreenHeader.js";
import { useText2 } from "../state/text2.js";
import { TutorialCard, TutorialHelp } from "../components/Tutorial.js";
import { useTutorial } from "../state/tutorials.js";

type Part = "handbook" | "roadmap" | "notes";
const STATUSES: RoadmapItem["status"][] = ["idea", "planned", "progress", "done"];

/** Field Manual (spec §7): searchable handbook, roadmap pin board with timeline, update notes. */
export function FieldManual() {
  const { t } = useTranslation();
  const backend = useBackend();
  const q = useQuery({ queryKey: ["content", backend.kind], queryFn: () => backend.getContent() });
  const [part, setPart] = useState<Part>("handbook");
  const tip = useTutorial("manual");
  return (
    <main className="wf-page">
      <ScreenHeader title={t("manual.title")} kicker={t("manual.kicker")} right={<TutorialHelp tip={tip} />} />
      <TutorialCard tip={tip} />
      <div role="tablist" aria-label={t("manual.title")} style={{ display: "flex", gap: 6, marginBottom: 12, flexWrap: "wrap" }}>
        {(["handbook", "roadmap", "notes"] as const).map((p) => (
          <button key={p} type="button" role="tab" aria-selected={part === p} className={`wf-btn${part === p ? " wf-btn-primary" : ""}`} onClick={() => setPart(p)}>
            {t(`manual.${p}`)}
          </button>
        ))}
      </div>
      {q.isLoading && <p className="wf-kicker wf-blink">{t("common.loading")}</p>}
      {q.data && part === "handbook" && <Handbook content={q.data} />}
      {q.data && part === "roadmap" && <Roadmap content={q.data} />}
      {q.data && part === "notes" && <Notes content={q.data} />}
    </main>
  );
}

function Handbook({ content }: { content: ContentDto }) {
  const { t } = useTranslation();
  const tx = useText2();
  const [query, setQuery] = useState("");
  const [open, setOpen] = useState<string | null>(null);
  const words = query.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const hits = content.handbook.filter((e) => {
    const hay = `${tx(e.question)} ${tx(e.answer)} ${e.tags.join(" ")}`.toLowerCase();
    return words.every((w) => hay.includes(w));
  });
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <input type="search" className="wf-input" aria-label={t("manual.search")} placeholder={t("manual.search")} value={query} onChange={(e) => setQuery(e.target.value)} />
      {hits.length === 0 && <p className="wf-muted">{t("manual.noHits")}</p>}
      <ul aria-label={t("manual.handbook")} style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 8 }}>
        {hits.map((e) => (
          <li key={e.id} className="wf-panel" style={{ padding: 0 }}>
            <button type="button" aria-expanded={open === e.id} onClick={() => setOpen(open === e.id ? null : e.id)} style={{ all: "unset", cursor: "pointer", display: "block", width: "100%", padding: "12px 14px", boxSizing: "border-box", fontWeight: 600 }}>
              {tx(e.question)}
            </button>
            {open === e.id && <p style={{ margin: 0, padding: "0 14px 14px", lineHeight: 1.5 }}>{tx(e.answer)}</p>}
          </li>
        ))}
      </ul>
    </section>
  );
}

function Roadmap({ content }: { content: ContentDto }) {
  const { t } = useTranslation();
  const tx = useText2();
  // Items without a target version (0.10.0) stay on the pin board only.
  const targets = useMemo(() => [...new Set(content.roadmap.map((r) => r.target).filter((x) => x.trim() !== ""))], [content.roadmap]);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <div className="wf-pinboard" style={{ display: "grid", gridTemplateColumns: "repeat(auto-fit, minmax(160px, 1fr))", gap: 10 }}>
        {STATUSES.map((st) => (
          <section key={st} aria-label={t(`manual.status_${st}`)} className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
            <h2 className="wf-kicker" style={{ margin: 0 }}>{t(`manual.status_${st}`)}</h2>
            {content.roadmap
              .filter((r) => r.status === st)
              .map((r) => (
                <article key={r.id} className={`wf-pin wf-pin-${st}`} aria-label={tx(r.title)}>
                  <strong>{tx(r.title)}</strong>
                  <p style={{ margin: "4px 0 0", fontSize: 14 }}>{tx(r.text)}</p>
                </article>
              ))}
          </section>
        ))}
      </div>
      <section aria-label={t("manual.timeline")} className="wf-panel">
        <h2 className="wf-kicker" style={{ margin: "0 0 8px" }}>{t("manual.timeline")}</h2>
        <ol className="wf-timeline" style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {targets.map((target) => (
            <li key={target} style={{ display: "flex", gap: 12, padding: "6px 0" }}>
              <span className="wf-mono" style={{ minWidth: 56, color: "var(--wf-accent)" }}>{target}</span>
              <span>
                {content.roadmap
                  .filter((r) => r.target === target)
                  .map((r) => tx(r.title))
                  .join(" · ")}
              </span>
            </li>
          ))}
        </ol>
      </section>
    </div>
  );
}

function Notes({ content }: { content: ContentDto }) {
  const { i18n } = useTranslation();
  const tx = useText2();
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      {content.notes.map((n) => (
        <article key={n.id} className="wf-panel">
          <div style={{ display: "flex", gap: 10, alignItems: "baseline" }}>
            <strong className="wf-mono">{n.version}</strong>
            <span className="wf-muted" style={{ fontSize: 13 }}>{new Date(`${n.date}T12:00:00`).toLocaleDateString(i18n.language, { dateStyle: "medium" })}</span>
          </div>
          <p style={{ margin: "6px 0 0", lineHeight: 1.5 }}>{tx(n.text)}</p>
        </article>
      ))}
    </div>
  );
}
