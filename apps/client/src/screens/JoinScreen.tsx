import { useQuery } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useNavigate, useSearchParams } from "react-router";
import type { InvitePreview } from "@warforge/shared";
import { useBackend } from "../backend/context.js";
import { Button } from "../components/Button.js";
import { ErrorBanner } from "../components/ErrorBanner.js";
import { ScreenHeader } from "../components/ScreenHeader.js";
import { PLAYER_COLORS } from "../state/colors.js";
import { useLocalized } from "../state/localized.js";
import { errorText } from "../state/session.js";
import { TutorialCard, TutorialHelp } from "../components/Tutorial.js";
import { useTutorial } from "../state/tutorials.js";

/** Formats typed text as an invite code "XXXX-XXXX" (Crockford letters; I/L → 1, O → 0). */
export function formatInviteCode(raw: string): string {
  const clean = raw
    .toUpperCase()
    .replace(/[IL]/g, "1")
    .replace(/O/g, "0")
    .replace(/[^0-9A-HJKMNP-TV-Z]/g, "")
    .slice(0, 8);
  return clean.length > 4 ? `${clean.slice(0, 4)}-${clean.slice(4)}` : clean;
}

export function JoinScreen() {
  const { t } = useTranslation();
  const backend = useBackend();
  const navigate = useNavigate();
  const loc = useLocalized();
  const modes = useQuery({ queryKey: ["modes", backend.kind], queryFn: () => backend.listModes() });
  const tip = useTutorial("join");
  const [params] = useSearchParams();
  // An invitation opens this screen with its code (…/join?code=ABCD-EFGH).
  const [code, setCode] = useState(() => formatInviteCode(params.get("code") ?? ""));
  const [preview, setPreview] = useState<InvitePreview | null>(null);
  const [factionId, setFactionId] = useState("");
  const [color, setColor] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const find = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const p = await backend.previewInvite(code);
      setPreview(p);
      setFactionId("");
      setColor(PLAYER_COLORS.find((c) => !p.takenColors.includes(c)) ?? "");
    } catch (err) {
      setPreview(null);
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  };

  const join = async () => {
    setBusy(true);
    setError(null);
    try {
      const c = await backend.joinCampaign({ inviteCode: code, factionId, color });
      navigate(`/c/${c.id}`, { replace: true });
    } catch (err) {
      setError(errorText(err, t));
      // Someone else may just have taken the faction or color: refresh the preview.
      try {
        setPreview(await backend.previewInvite(code));
      } catch {
        /* keep old preview */
      }
    } finally {
      setBusy(false);
    }
  };

  const mode = modes.data?.find((m) => m.id === preview?.modeId);
  const factionTaken = (id: string) => !!preview && !preview.allowDuplicateFactions && preview.takenFactions.includes(id);
  const colorTaken = (c: string) => !!preview && preview.takenColors.includes(c);

  return (
    <main className="wf-page">
      <ScreenHeader title={t("join.title")} right={<TutorialHelp tip={tip} />} />
      <TutorialCard tip={tip} />
      <form className="wf-panel" onSubmit={find} style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <label className="wf-label" htmlFor="invite-code">
          {t("join.code")}
        </label>
        <input id="invite-code" className="wf-input wf-mono" style={{ fontSize: 22, letterSpacing: ".2em", textAlign: "center" }} autoCapitalize="characters" autoCorrect="off" spellCheck={false} placeholder="XXXX-XXXX" value={code} onChange={(e) => setCode(formatInviteCode(e.target.value))} />
        <span className="wf-muted" style={{ fontSize: 13 }}>
          {t("join.codeHint")}
        </span>
        <Button type="submit" disabled={busy || code.length !== 9}>
          {t("join.find")}
        </Button>
      </form>
      <ErrorBanner message={error} />

      {preview && (
        <section className="wf-panel wf-enter" style={{ marginTop: 16, display: "flex", flexDirection: "column", gap: 14 }}>
          <header>
            <h2 className="wf-title" style={{ fontSize: 22 }}>
              {preview.name}
            </h2>
            <p className="wf-muted" style={{ margin: 0 }}>
              {loc(mode?.name)} · {t("list.players", { joined: preview.joinedCount, total: preview.playerCount })} · {t(`status.${preview.status}`)}
            </p>
          </header>
          <div role="radiogroup" aria-label={t("join.faction")} style={{ display: "grid", gap: 8, gridTemplateColumns: "repeat(auto-fill, minmax(140px, 1fr))" }}>
            {(preview.factions ?? mode?.factions ?? []).map((f) => {
              const taken = factionTaken(f.id);
              return (
                <label key={f.id} className="wf-panel" style={{ display: "flex", gap: 8, alignItems: "flex-start", padding: 10, cursor: taken ? "not-allowed" : "pointer", opacity: taken ? 0.45 : 1, outline: factionId === f.id ? "2px solid var(--wf-accent)" : undefined }}>
                  <input type="radio" name="faction" disabled={taken} checked={factionId === f.id} onChange={() => setFactionId(f.id)} style={{ accentColor: "var(--wf-accent)" }} />
                  <span style={{ display: "flex", flexDirection: "column" }}>
                    <strong>{loc(f.name)}</strong>
                    <span className="wf-muted" style={{ fontSize: 13 }}>
                      {taken ? t("join.taken") : loc(f.resource)}
                    </span>
                  </span>
                </label>
              );
            })}
          </div>
          {/* 0.13.0: what the chosen faction can do. */}
          {(() => {
            const chosen = (preview.factions ?? mode?.factions ?? []).find((f) => f.id === factionId);
            if (!chosen?.abilities?.length) return null;
            const name = t("join.abilitiesOf", { name: loc(chosen.name) });
            return (
              <section aria-label={name} className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 4, padding: 10 }}>
                <p className="wf-label" style={{ margin: 0 }}>{name}</p>
                <ul style={{ margin: 0, paddingLeft: 18, fontSize: 13 }}>
                  {chosen.abilities.map((a, i) => (
                    <li key={i}>{loc(a)}</li>
                  ))}
                </ul>
              </section>
            );
          })()}
          <div>
            <p className="wf-label">{t("join.color")}</p>
            <div role="radiogroup" aria-label={t("join.color")} style={{ display: "flex", flexWrap: "wrap", gap: 10 }}>
              {PLAYER_COLORS.map((c) => {
                const taken = colorTaken(c);
                return (
                  <label key={c} style={{ position: "relative", cursor: taken ? "not-allowed" : "pointer" }}>
                    <input type="radio" name="color" aria-label={c} disabled={taken} checked={color === c} onChange={() => setColor(c)} style={{ position: "absolute", opacity: 0, width: 1, height: 1 }} />
                    <span aria-hidden="true" style={{ display: "block", width: 36, height: 36, borderRadius: "50%", background: c, opacity: taken ? 0.25 : 1, boxShadow: color === c ? "0 0 0 3px var(--wf-surface), 0 0 0 5px var(--wf-accent)" : "inset 0 0 0 1px rgba(0,0,0,.3)" }} />
                    {taken && (
                      <span aria-hidden="true" style={{ position: "absolute", inset: 0, display: "grid", placeItems: "center", fontWeight: 700 }}>
                        ✕
                      </span>
                    )}
                  </label>
                );
              })}
            </div>
          </div>
          <Button variant="primary" disabled={busy || !factionId || !color || preview.status !== "setup"} onClick={join}>
            {t("join.join")}
          </Button>
        </section>
      )}
    </main>
  );
}
