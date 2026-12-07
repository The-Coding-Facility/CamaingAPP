import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useBackend } from "../backend/context.js";
import { Button } from "../components/Button.js";
import { ErrorBanner } from "../components/ErrorBanner.js";
import { errorText, useSetMe } from "../state/session.js";
import { AuthLayout, Field } from "./AuthLayout.js";

export function LoginScreen() {
  const { t } = useTranslation();
  const backend = useBackend();
  const setMe = useSetMe();
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      setMe(await backend.login(email.trim(), password));
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={t("auth.login")}>
      <form className="wf-panel wf-enter" onSubmit={submit} style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Field id="login-email" label={t("auth.email")} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
        <Field id="login-password" label={t("auth.password")} type="password" autoComplete="current-password" value={password} onChange={(e) => setPassword(e.target.value)} required />
        <ErrorBanner message={error} />
        <Button type="submit" variant="primary" block disabled={busy || !email || !password}>
          {t("auth.login")}
        </Button>
        <Link to="/reset" style={{ alignSelf: "center" }}>
          {t("auth.forgot")}
        </Link>
      </form>
      <p style={{ textAlign: "center", margin: 0 }}>
        <span className="wf-muted">{t("auth.noAccount")}</span> <Link to="/register">{t("auth.register")}</Link>
      </p>
    </AuthLayout>
  );
}
