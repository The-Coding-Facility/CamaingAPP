import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { APP_NAME, APP_VERSION } from "@warforge/shared";
import { checkServer, normalizeServerUrl } from "../backend/remote.js";
import { Button } from "../components/Button.js";
import { ErrorBanner } from "../components/ErrorBanner.js";
import { Crest } from "../components/Icons.js";
import { useSettings } from "../state/settings.js";
import { useTheme } from "../theme/ThemeProvider.js";

const LAST_SERVER_KEY = "warforge.lastServer";
const lastServer = () => {
  try {
    return localStorage.getItem(LAST_SERVER_KEY) ?? "";
  } catch {
    return "";
  }
};

/** First screen of the apps: connect to a server or play offline in Test mode. */
export function StartScreen() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const set = useSettings((s) => s.set);
  const [url, setUrl] = useState(() => useSettings.getState().serverUrl ?? lastServer());
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const connect = async (e: FormEvent) => {
    e.preventDefault();
    setError(null);
    setBusy(true);
    const res = await checkServer(url);
    setBusy(false);
    if (!res.ok) {
      setError(t(res.reason === "invalid-url" ? "errors.invalidUrl" : res.reason === "unreachable" ? "errors.unreachable" : "errors.notWarforge"));
      return;
    }
    const base = normalizeServerUrl(url)!;
    try {
      localStorage.setItem(LAST_SERVER_KEY, base);
    } catch {
      /* ignore */
    }
    set({ serverUrl: base, backendKind: "remote", token: null });
  };

  return (
    <main className="wf-page" style={{ display: "flex", flexDirection: "column", gap: 18 }}>
      <header className="wf-enter" style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 6, textAlign: "center", paddingTop: 24 }}>
        <Crest size={64} stroke={theme === "fantasy" ? "#2b1b10" : "#ff3b47"} inner={theme === "fantasy" ? "#a87b2a" : "#7fe3ff"} cross={theme === "fantasy" ? "#8e1b1b" : "#e8ecf2"} />
        <h1 className="wf-title wf-glitch" style={{ fontSize: 34 }}>
          {APP_NAME}
        </h1>
        <p className="wf-muted" style={{ margin: 0 }}>
          {t("app.subtitle")}
        </p>
        <p className="wf-mono" style={{ margin: 0, fontSize: 11, color: "var(--wf-text-3)" }}>
          {t("app.build")} {APP_VERSION}
        </p>
      </header>

      <h2 className="wf-kicker" style={{ textAlign: "center", margin: "8px 0 0" }}>
        {t("start.title")}
      </h2>

      <form className="wf-panel wf-enter" onSubmit={connect} noValidate style={{ display: "flex", flexDirection: "column", gap: 10 }}>
        <strong style={{ fontFamily: "var(--wf-font-display)", fontSize: 18 }}>{t("start.server")}</strong>
        <span className="wf-muted" style={{ fontSize: 14 }}>
          {t("start.serverHint")}
        </span>
        <div>
          <label className="wf-label" htmlFor="server-url">
            {t("start.serverUrl")}
          </label>
          <input
            id="server-url"
            className="wf-input"
            inputMode="url"
            autoCapitalize="off"
            autoCorrect="off"
            spellCheck={false}
            placeholder={t("start.serverPlaceholder")}
            value={url}
            aria-invalid={!!error}
            onChange={(e) => setUrl(e.target.value)}
          />
          <ErrorBanner message={error} />
        </div>
        <Button type="submit" variant="primary" block disabled={busy || !url.trim()}>
          {busy ? t("start.checking") : t("start.connect")}
        </Button>
      </form>

      <p className="wf-muted" style={{ textAlign: "center", margin: 0 }}>
        — {t("start.or")} —
      </p>

      <div className="wf-panel wf-enter" style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <Button block onClick={() => set({ backendKind: "local" })}>
          {t("start.testMode")}
        </Button>
        <span className="wf-muted" style={{ fontSize: 14 }}>
          {t("start.testModeHint")}
        </span>
      </div>

      <div style={{ display: "flex", justifyContent: "center" }}>
        <LanguagePill />
      </div>
    </main>
  );
}

/** EN · DE switch shown on the start screen and the main menu. */
export function LanguagePill() {
  const { t } = useTranslation();
  const language = useSettings((s) => s.language);
  const set = useSettings((s) => s.set);
  const on = { color: "var(--wf-accent)", fontWeight: 700 };
  const off = { opacity: 0.55 };
  return (
    <button type="button" className="wf-btn" aria-label={t("menu.langToggle")} onClick={() => set({ language: language === "en" ? "de" : "en" })} style={{ minHeight: 44, padding: "0 12px", fontSize: 13 }}>
      <span style={language === "en" ? on : off}>EN</span>·<span style={language === "de" ? on : off}>DE</span>
    </button>
  );
}
