import { FantasyBackdrop } from "./FantasyBackdrop.js";
import { SciFiBackdrop } from "./SciFiBackdrop.js";
import { useTheme } from "./ThemeProvider.js";

export function Backdrop() {
  const { theme } = useTheme();
  return theme === "fantasy" ? <FantasyBackdrop /> : <SciFiBackdrop />;
}
