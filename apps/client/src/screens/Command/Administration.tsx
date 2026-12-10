import { useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { AdminApi } from "../../backend/types.js";
import { Toggle } from "../../components/Toggle.js";
import { useText2 } from "../../state/text2.js";
import { AdminError, Loading, useAdminData } from "./shared.js";

/** Command → Administration: version text, welcome message, mode WIP flags and mode file errors. */
export function Administration({ api }: { api: AdminApi }) {
  const { t } = useTranslation();
  const tx = useText2();
  const settings = useAdminData(["admin", "settings"], () => api.settings());
  const modes = useAdminData(["admin", "modes"], () => api.modes());
  const [version, setVersion] = useState("");
  const [welcome, setWelcome] = useState({ en: "", de: "" });
  const filled = useRef(false);
  useEffect(() => {
    // Fill the form once from the server; later refreshes must not overwrite what the admin types.
    if (!settings.data || filled.current) return;
    filled.current = true;
    setVersion(settings.data.versionText ?? "");
    setWelcome(settings.data.welcome ?? { en: "", de: "" });
  }, [settings.data]);
  const busy = settings.busy || modes.busy;
  return (
    <section style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <AdminError error={settings.error ?? modes.error} />
      {settings.loading && <Loading />}
      <div className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        <label style={{ display: "flex", flexDirection: "column", gap: 2 }}>
          {t("command.versionText")}
          <input className="wf-input" maxLength={60} value={version} onChange={(e) => setVersion(e.target.value)} />
        </label>
        <span className="wf-muted" style={{ fontSize: 13 }}>{t("command.versionTextHint")}</span>
        <button type="button" className="wf-btn" style={{ alignSelf: "flex-end" }} disabled={busy} onClick={() => settings.run(() => api.saveSettings({ versionText: version.trim() || null }))}>
          {t("command.saveVersionText")}
        </button>
      </div>
      <div className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 6 }}>
        {(["en", "de"] as const).map((lang) => (
          <label key={lang} style={{ display: "flex", flexDirection: "column", gap: 2 }}>
            {t(`command.inLang_${lang}`, { field: t("command.welcome") })}
            <textarea className="wf-input" rows={3} maxLength={2000} value={welcome[lang]} onChange={(e) => setWelcome({ ...welcome, [lang]: e.target.value })} />
          </label>
        ))}
        <span style={{ display: "flex", gap: 6, justifyContent: "flex-end" }}>
          <button type="button" className="wf-btn wf-btn-ghost" disabled={busy} onClick={() => settings.run(() => api.saveSettings({ welcome: null }))}>
            {t("command.removeWelcome")}
          </button>
          <button type="button" className="wf-btn" disabled={busy || !welcome.en.trim() || !welcome.de.trim()} onClick={() => settings.run(() => api.saveSettings({ welcome: { en: welcome.en.trim(), de: welcome.de.trim() } }))}>
            {t("command.saveWelcome")}
          </button>
        </span>
      </div>
      <div className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h2 className="wf-kicker" style={{ margin: 0 }}>{t("command.modes")}</h2>
        {modes.loading && <Loading />}
        {modes.data?.map((m) => (
          <div key={m.id} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            {m.name ? (
              <Toggle label={`${tx(m.name)} — ${t("command.wip")}`} checked={m.wip} onChange={(wip) => settings.run(async () => { await api.saveSettings({ modeWip: { ...(settings.data?.modeWip ?? {}), [m.id]: wip } }); await modes.run(async () => undefined); })} />
            ) : (
              <strong>{m.id}</strong>
            )}
            {m.errors.length === 0 ? (
              <span className="wf-muted" style={{ fontSize: 13 }}>{t("command.modeValid")}</span>
            ) : (
              <ul style={{ margin: 0, paddingLeft: 18, color: "var(--wf-accent)", fontSize: 14 }}>
                {m.errors.map((e, i) => (
                  <li key={i}>
                    <span className="wf-mono">{e.file}{e.line ? `:${e.line}` : ""}</span> — {e.message}
                  </li>
                ))}
              </ul>
            )}
          </div>
        ))}
      </div>
    </section>
  );
}
