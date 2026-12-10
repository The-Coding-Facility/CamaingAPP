import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { useBackend } from "../backend/context.js";
import { ApiError } from "../backend/types.js";
import { errorText } from "../state/session.js";
import { Button } from "./Button.js";
import { ErrorBanner } from "./ErrorBanner.js";

export const friendsKey = (kind: string) => ["friends", kind];

/** Settings → Social: the player's friends. Add by display name; by e-mail when the name is not unique. */
export function SocialPanel() {
  const { t } = useTranslation();
  const backend = useBackend();
  const qc = useQueryClient();
  const friends = useQuery({ queryKey: friendsKey(backend.kind), queryFn: () => backend.friends() });
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [needEmail, setNeedEmail] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const add = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      await backend.addFriend(needEmail ? { email: email.trim() } : { name: name.trim() });
      setName("");
      setEmail("");
      setNeedEmail(false);
      await qc.invalidateQueries({ queryKey: friendsKey(backend.kind) });
    } catch (err) {
      if (err instanceof ApiError && err.code === "AMBIGUOUS_NAME") setNeedEmail(true);
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  };
  const remove = async (id: string) => {
    setError(null);
    try {
      await backend.removeFriend(id);
      await qc.invalidateQueries({ queryKey: friendsKey(backend.kind) });
    } catch (err) {
      setError(errorText(err, t));
    }
  };

  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 14 }}>
      <p className="wf-muted" style={{ margin: 0, fontSize: 14 }}>{t("social.intro")}</p>
      <form onSubmit={add} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <label className="wf-label" htmlFor="friend-name">{t("social.name")}</label>
        <input id="friend-name" className="wf-input" maxLength={40} value={name} onChange={(e) => { setName(e.target.value); setNeedEmail(false); }} />
        {needEmail && (
          <>
            <label className="wf-label" htmlFor="friend-email">{t("social.email")}</label>
            <input id="friend-email" className="wf-input" type="email" maxLength={200} value={email} onChange={(e) => setEmail(e.target.value)} />
          </>
        )}
        <Button type="submit" disabled={busy || (needEmail ? !email.trim() : !name.trim())}>
          {t("social.add")}
        </Button>
      </form>
      <ErrorBanner message={error} />
      <section aria-label={t("social.friends")}>
        <h3 className="wf-kicker" style={{ margin: "0 0 6px" }}>{t("social.friends")}</h3>
        {friends.data?.length === 0 && <p className="wf-muted" style={{ margin: 0 }}>{t("social.none")}</p>}
        <ul style={{ listStyle: "none", margin: 0, padding: 0 }}>
          {friends.data?.map((f) => (
            <li key={f.id} className="wf-row" aria-label={f.displayName}>
              <strong style={{ flex: 1 }}>{f.displayName}</strong>
              <button type="button" className="wf-btn wf-btn-ghost" onClick={() => void remove(f.id)}>
                {t("social.remove")}
              </button>
            </li>
          ))}
        </ul>
      </section>
    </div>
  );
}
