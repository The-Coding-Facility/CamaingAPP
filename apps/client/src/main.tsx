import { StrictMode } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./App.js";
import "./fonts.js";
import { initI18n } from "./i18n/index.js";
import { useSettings } from "./state/settings.js";
import "./theme/tokens.css";

initI18n(useSettings.getState().language);
document.documentElement.dataset.theme = useSettings.getState().theme;
document.documentElement.lang = useSettings.getState().language;

createRoot(document.getElementById("root")!).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
