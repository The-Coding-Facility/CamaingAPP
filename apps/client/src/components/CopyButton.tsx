import { useState } from "react";
import { useTranslation } from "react-i18next";
import { Button } from "./Button.js";

export function CopyButton({ text }: { text: string }) {
  const { t } = useTranslation();
  const [done, setDone] = useState(false);
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(text);
    } catch {
      // Older WebViews: fall back to a hidden text field.
      const ta = document.createElement("textarea");
      ta.value = text;
      document.body.appendChild(ta);
      ta.select();
      try {
        document.execCommand("copy");
      } catch {
        /* ignore */
      }
      ta.remove();
    }
    setDone(true);
    window.setTimeout(() => setDone(false), 1500);
  };
  return (
    <Button onClick={copy} style={{ minHeight: 36, fontSize: 12 }}>
      {done ? t("campaign.copied") : t("campaign.copy")}
    </Button>
  );
}
