import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect } from "react";
import { useTranslation } from "react-i18next";
import { HashRouter, Route, Routes } from "react-router";
import { APP_NAME } from "@warforge/shared";
import { useActiveBackend } from "./backend/active.js";
import { loadBundledModes } from "./backend/bundled-modes.js";
import { createLocalBackend } from "./backend/local.js";
import { BackendProvider } from "./backend/context.js";
import { initI18n } from "./i18n/index.js";
import { useSettings } from "./state/settings.js";
import { Backdrop } from "./theme/Backdrop.js";
import { ThemeProvider, useTheme } from "./theme/ThemeProvider.js";

/** Offline Test mode backend; modes are parsed on first use only. */
const localFactory = () => createLocalBackend({ modes: loadBundledModes() });

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } } });

function Home() {
  const { t } = useTranslation();
  const { theme } = useTheme();
  const set = useSettings((s) => s.set);
  return (
    <main className="wf-page wf-enter" style={{ textAlign: "center" }}>
      <p className="wf-kicker">{theme === "fantasy" ? t("app.chronicleOf") : t("app.scifiSubtitle")}</p>
      <h1 className="wf-title wf-glitch">{APP_NAME}</h1>
      <p className="wf-muted">{t("app.subtitle")}</p>
      <button className="wf-btn wf-btn-primary" onClick={() => set({ theme: theme === "fantasy" ? "scifi" : "fantasy" })}>
        {theme === "fantasy" ? t("settings.scifi") : t("settings.fantasy")}
      </button>
    </main>
  );
}

function LanguageSync() {
  const language = useSettings((s) => s.language);
  useEffect(() => {
    initI18n(language);
    document.documentElement.lang = language;
  }, [language]);
  return null;
}

export function App() {
  const backend = useActiveBackend(localFactory);
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <LanguageSync />
        <BackendProvider backend={backend}>
          <div className="wf-app">
            <Backdrop />
            <HashRouter>
              <Routes>
                <Route path="*" element={<Home />} />
              </Routes>
            </HashRouter>
          </div>
        </BackendProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
