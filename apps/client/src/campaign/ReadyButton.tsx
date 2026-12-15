import { useTranslation } from "react-i18next";
import { Button } from "../components/Button.js";

/** Main action: "Ready" for players, "Next round" (or "Finish round" in the intermission) for the host. */
export function ReadyButton({ mode, ready, busy, label, disabled, hint, onReady, onNextRound }: { mode: "player" | "host"; ready: boolean; busy: boolean; label?: string; disabled?: boolean; hint?: string; onReady(ready: boolean): void; onNextRound(): void }) {
  const { t } = useTranslation();
  if (mode === "host")
    return (
      <Button variant="primary" disabled={busy || disabled} title={hint} onClick={onNextRound}>
        {busy ? t("campaign.nextRoundBusy") : (label ?? t("campaign.nextRound"))}
      </Button>
    );
  return (
    <Button variant={ready ? "default" : "primary"} aria-pressed={ready} disabled={busy || disabled} title={hint} onClick={() => onReady(!ready)}>
      {ready ? t("campaign.readyDone") : t("campaign.ready")}
    </Button>
  );
}
