import deGame from "../src/i18n/de-game.json" with { type: "json" };
import de from "../src/i18n/de.json" with { type: "json" };
import enGame from "../src/i18n/en-game.json" with { type: "json" };
import { configure } from "@testing-library/react";
import { registerTexts } from "../src/i18n/index.js";

// The app fetches these on demand; tests get every text right away.
registerTexts("en", "game", enGame);
registerTexts("de", "core", de);
registerTexts("de", "game", deGame);

// Screens and sheets load on demand; the first import of one in a test run can take a moment.
configure({ asyncUtilTimeout: 4000 });
