import { useTranslation } from "react-i18next";
import { Button } from "../components/Button.js";

/** Main action: "Ready" for players, "Next round" for the host. */
export function ReadyButton({ mode, ready, busy, onReady, onNextRound }: { mode: "player" | "host"; ready: boolean; busy: boolean; onReady(ready: boolean): void; onNextRound(): void }) {
  const { t } = useTranslation();
  if (mode === "host")
    return (
      <Button variant="primary" disabled={busy} onClick={onNextRound}>
        {busy ? t("campaign.nextRoundBusy") : t("campaign.nextRound")}
      </Button>
    );
  return (
    <Button variant={ready ? "default" : "primary"} aria-pressed={ready} disabled={busy} onClick={() => onReady(!ready)}>
      {ready ? t("campaign.readyDone") : t("campaign.ready")}
    </Button>
  );
}
