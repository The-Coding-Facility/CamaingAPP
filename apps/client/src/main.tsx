import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import "./fonts.js";
import { initI18n, loadLanguage } from "./i18n/index.js";
import { useSettings } from "./state/settings.js";
import "./theme/tokens.css";

const { language, theme } = useSettings.getState();
document.documentElement.dataset.theme = theme;
document.documentElement.lang = language;

// German texts are a separate download: fetch them before the first paint so nothing flickers in English.
void loadLanguage(language)
  .catch(() => undefined)
  .then(() => {
    initI18n(language);
    createRoot(document.getElementById("root")!).render(
      <StrictMode>
        <App />
      </StrictMode>,
    );
  });
