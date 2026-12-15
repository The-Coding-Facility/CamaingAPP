import { useState } from "react";
import { useTranslation } from "react-i18next";
import { TUTORIAL_PAGES, type ContentKind } from "@warforge/shared";
import type { AdminApi } from "../../backend/types.js";
import { useText2 } from "../../state/text2.js";
import { AdminError, ConfirmButton, Loading, useAdminData } from "./shared.js";

type FieldType = "id" | "text" | "pair" | "pairLong" | "number" | "tags" | "select" | "checkbox" | "date";
interface FieldSpec {
  key: string;
  type: FieldType;
  options?: readonly string[];
  /** May stay empty (0.10.0: a roadmap item without a target version). */
  optional?: boolean;
}

/** The editable fields of each kind of content (both languages for texts). */
const FIELDS: Record<ContentKind, FieldSpec[]> = {
  handbook: [{ key: "id", type: "id" }, { key: "question", type: "pair" }, { key: "answer", type: "pairLong" }, { key: "tags", type: "tags" }, { key: "order", type: "number" }],
  roadmap: [{ key: "id", type: "id" }, { key: "title", type: "pair" }, { key: "text", type: "pairLong" }, { key: "status", type: "select", options: ["idea", "planned", "progress", "done"] }, { key: "target", type: "text", optional: true }, { key: "order", type: "number" }],
  notes: [{ key: "id", type: "id" }, { key: "version", type: "text" }, { key: "date", type: "date" }, { key: "text", type: "pairLong" }],
  tutorials: [{ key: "id", type: "select", options: TUTORIAL_PAGES }, { key: "title", type: "pair" }, { key: "text", type: "pairLong" }],
  announcements: [{ key: "id", type: "id" }, { key: "text", type: "pairLong" }, { key: "audience", type: "select", options: ["all", "admins"] }, { key: "active", type: "checkbox" }],
};

const KINDS: ContentKind[] = ["handbook", "roadmap", "notes", "tutorials", "announcements"];
type Draft = Record<string, unknown> & { id: string };

function blank(kind: ContentKind, nextOrder: number): Draft {
  const d: Draft = { id: "" };
  for (const f of FIELDS[kind]) {
    if (f.type === "pair" || f.type === "pairLong") d[f.key] = { en: "", de: "" };
    else if (f.type === "number") d[f.key] = nextOrder;
    else if (f.type === "tags") d[f.key] = [];
    else if (f.type === "select") d[f.key] = f.options![0];
    else if (f.type === "checkbox") d[f.key] = true;
    else if (f.type === "date") d[f.key] = new Date().toISOString().slice(0, 10);
    else if (f.key !== "id") d[f.key] = "";
  }
  if (kind === "announcements") d.createdAt = new Date().toISOString();
  return d;
}

/** Command → Field Manual: handbook, roadmap, update notes, tutorials and announcements. */
export function ManualEditor({ api }: { api: AdminApi }) {
  const { t } = useTranslation();
  const tx = useText2();
  const [kind, setKind] = useState<ContentKind>("handbook");
  const { data, loading, run, busy, error } = useAdminData(["admin", "content", kind], () => api.listContent(kind) as Promise<Draft[]>);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [isNew, setIsNew] = useState(false);
  const items = data ?? [];
  const nextOrder = Math.max(0, ...items.map((i) => Number(i.order ?? 0))) + 1;
  const titleOf = (i: Draft) => tx((i.question ?? i.title ?? i.text) as { en: string; de: string }) || String(i.version ?? i.id);
  const save = () => {
    const item = { ...draft! };
    run(() => api.saveContent(kind, item as never));
    setDraft(null);
  };
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 10 }}>
      <AdminError error={error} />
      <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
        {KINDS.map((k) => (
          <button key={k} type="button" className={`wf-btn${kind === k ? " wf-btn-primary" : ""}`} aria-pressed={kind === k} onClick={() => { setKind(k); setDraft(null); }}>
            {t(`command.kind_${k}`)}
          </button>
        ))}
      </div>
      <button type="button" className="wf-btn" style={{ alignSelf: "flex-start" }} onClick={() => { setDraft(blank(kind, nextOrder)); setIsNew(true); }}>
        {t("command.newEntry")}
      </button>
      {draft && <Editor kind={kind} draft={draft} isNew={isNew} busy={busy} onChange={setDraft} onSave={save} onCancel={() => setDraft(null)} />}
      {loading && <Loading />}
      <ul aria-label={t(`command.kind_${kind}`)} style={{ listStyle: "none", margin: 0, padding: 0, display: "flex", flexDirection: "column", gap: 6 }}>
        {items.map((i) => (
          <li key={i.id} className="wf-panel" style={{ display: "flex", gap: 8, alignItems: "center", flexWrap: "wrap" }}>
            <span style={{ flex: 1, minWidth: 160 }}>
              <span className="wf-mono wf-muted" style={{ fontSize: 12 }}>{i.id}</span>
              <br />
              {titleOf(i)}
              {kind === "announcements" && !i.active && <span className="wf-muted"> · {t("command.inactive")}</span>}
            </span>
            <button type="button" className="wf-btn wf-btn-ghost" onClick={() => { setDraft(structuredClone(i)); setIsNew(false); }}>
              {t("command.edit")}
            </button>
            <ConfirmButton label={t("command.delete")} text={t("command.deleteEntryConfirm", { id: i.id })} danger disabled={busy} onConfirm={() => run(() => api.deleteContent(kind, i.id))} />
          </li>
        ))}
      </ul>
    </section>
  );
}

function Editor({ kind, draft, isNew, busy, onChange, onSave, onCancel }: { kind: ContentKind; draft: Draft; isNew: boolean; busy: boolean; onChange(d: Draft): void; onSave(): void; onCancel(): void }) {
  const { t } = useTranslation();
  const set = (key: string, value: unknown) => onChange({ ...draft, [key]: value });
  const label = (key: string) => t(`command.field_${key}`);
  const complete = FIELDS[kind].every((f) => {
    const v = draft[f.key];
    if (f.type === "pair" || f.type === "pairLong") return !!(v as { en: string }).en.trim() && !!(v as { de: string }).de.trim();
    if (f.type === "id" || f.type === "text") return typeof v === "string" && (f.optional || v.trim().length > 0);
    return true;
  });
  return (
    <div className="wf-panel" role="group" aria-label={t("command.editor")} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
      {FIELDS[kind].map((f) => {
        const v = draft[f.key];
        if (f.type === "pair" || f.type === "pairLong") {
          const pair = v as { en: string; de: string };
          const Input = f.type === "pairLong" ? "textarea" : "input";
          return (
            <div key={f.key} style={{ display: "grid", gap: 6 }}>
              {(["en", "de"] as const).map((lang) => (
                <label key={lang} style={{ display: "flex", flexDirection: "column", gap: 2, fontSize: 14 }}>
                  {t(`command.inLang_${lang}`, { field: label(f.key) })}
                  <Input className="wf-input" {...(f.type === "pairLong" ? { rows: 3 } : {})} value={pair[lang]} onChange={(e: { target: { value: string } }) => set(f.key, { ...pair, [lang]: e.target.value })} />
                </label>
              ))}
            </div>
          );
        }
        return (
          <label key={f.key} style={{ display: "flex", flexDirection: f.type === "checkbox" ? "row" : "column", gap: f.type === "checkbox" ? 8 : 2, fontSize: 14, alignItems: f.type === "checkbox" ? "center" : undefined }}>
            {f.type !== "checkbox" && label(f.key)}
            {f.type === "select" ? (
              <select className="wf-input" value={String(v)} disabled={f.key === "id" && !isNew} onChange={(e) => set(f.key, e.target.value)}>
                {f.options!.map((o) => (
                  <option key={o} value={o}>{f.key === "id" ? t(`campaign.${o}`, { defaultValue: o }) : t(`command.opt_${o}`)}</option>
                ))}
              </select>
            ) : f.type === "checkbox" ? (
              <input type="checkbox" checked={!!v} onChange={(e) => set(f.key, e.target.checked)} />
            ) : f.type === "number" ? (
              <input className="wf-input" type="number" value={Number(v)} onChange={(e) => set(f.key, Math.floor(Number(e.target.value) || 0))} />
            ) : f.type === "tags" ? (
              <input className="wf-input" value={(v as string[]).join(", ")} onChange={(e) => set(f.key, e.target.value.split(",").map((x) => x.trim()).filter(Boolean))} />
            ) : (
              <input className="wf-input" type={f.type === "date" ? "date" : "text"} value={String(v ?? "")} disabled={f.type === "id" && !isNew} onChange={(e) => set(f.key, f.type === "id" ? e.target.value.toLowerCase().replace(/[^a-z0-9_-]/g, "-") : e.target.value)} />
            )}
            {f.type === "checkbox" && label(f.key)}
          </label>
        );
      })}
      <div style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
        <button type="button" className="wf-btn wf-btn-ghost" onClick={onCancel}>{t("common.cancel")}</button>
        <button type="button" className="wf-btn wf-btn-primary" disabled={busy || !complete} onClick={onSave}>{t("command.saveEntry")}</button>
      </div>
    </div>
  );
}
