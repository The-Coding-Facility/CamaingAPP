import type { InputHTMLAttributes, ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { APP_NAME } from "@warforge/shared";
import { Button } from "../components/Button.js";
import { useSettings } from "../state/settings.js";
import { LanguagePill } from "../components/LanguagePill.js";

export function AuthLayout({ title, children }: { title: string; children: ReactNode }) {
  const { t } = useTranslation();
  const set = useSettings((s) => s.set);
  const serverUrl = useSettings((s) => s.serverUrl);
  return (
    <main className="wf-page" style={{ display: "flex", flexDirection: "column", gap: 16 }}>
      <header className="wf-enter" style={{ textAlign: "center", paddingTop: 20 }}>
        <p className="wf-kicker" style={{ margin: 0 }}>
          {APP_NAME}
        </p>
        <h1 className="wf-title">{title}</h1>
        <p className="wf-muted wf-mono" style={{ margin: "4px 0 0", fontSize: 12, wordBreak: "break-all" }}>
          {serverUrl}
        </p>
      </header>
      {children}
      <footer style={{ display: "flex", justifyContent: "space-between", alignItems: "center", gap: 8, marginTop: "auto" }}>
        <Button variant="ghost" onClick={() => set({ backendKind: null, token: null })}>
          {t("start.changeServer")}
        </Button>
        <LanguagePill />
      </footer>
    </main>
  );
}

export function Field({ id, label, error, ...rest }: { id: string; label: string; error?: string | null } & InputHTMLAttributes<HTMLInputElement>) {
  return (
    <div>
      <label className="wf-label" htmlFor={id}>
        {label}
      </label>
      <input id={id} className="wf-input" aria-invalid={!!error} {...rest} />
      {error && <p className="wf-error">{error}</p>}
    </div>
  );
}
