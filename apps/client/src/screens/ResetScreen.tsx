import { useState, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link, useSearchParams } from "react-router";
import { useBackend } from "../backend/context.js";
import { Button } from "../components/Button.js";
import { ErrorBanner } from "../components/ErrorBanner.js";
import { errorText } from "../state/session.js";
import { AuthLayout, Field } from "./AuthLayout.js";

/** Without ?token: ask for a reset e-mail. With ?token (link from the e-mail): choose a new password. */
export function ResetScreen() {
  const { t } = useTranslation();
  const backend = useBackend();
  const [params] = useSearchParams();
  const token = params.get("token");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [done, setDone] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (token && password.length < 8) {
      setError(t("auth.passwordTooShort"));
      return;
    }
    setBusy(true);
    setError(null);
    try {
      if (token) await backend.confirmReset(token, password);
      else await backend.requestReset(email.trim());
      setDone(true);
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  };

  return (
    <AuthLayout title={t("auth.resetTitle")}>
      <form className="wf-panel wf-enter" onSubmit={submit} noValidate style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        {done ? (
          <p role="status" style={{ margin: 0 }}>
            {token ? t("auth.resetDone") : t("auth.resetSent")}
          </p>
        ) : token ? (
          <Field id="reset-password" label={t("auth.resetNewPassword")} type="password" autoComplete="new-password" value={password} onChange={(e) => setPassword(e.target.value)} />
        ) : (
          <Field id="reset-email" label={t("auth.email")} type="email" autoComplete="email" value={email} onChange={(e) => setEmail(e.target.value)} />
        )}
        <ErrorBanner message={error} />
        {!done && (
          <Button type="submit" variant="primary" block disabled={busy || (!token && !email)}>
            {token ? t("common.save") : t("auth.resetSend")}
          </Button>
        )}
        <Link to="/" style={{ alignSelf: "center" }}>
          {t("auth.login")}
        </Link>
      </form>
    </AuthLayout>
  );
}
