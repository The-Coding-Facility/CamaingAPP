import { useState, type ChangeEvent, type FormEvent } from "react";
import { useTranslation } from "react-i18next";
import { Link } from "react-router";
import { useBackend } from "../backend/context.js";
import { Button } from "../components/Button.js";
import { ErrorBanner } from "../components/ErrorBanner.js";
import { errorText, useSetMe } from "../state/session.js";
import { useWelcome } from "../state/welcome.js";
import { AuthLayout, Field } from "./AuthLayout.js";

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/;

export function RegisterScreen() {
  const { t } = useTranslation();
  const backend = useBackend();
  const setMe = useSetMe();
  const [f, setF] = useState({ displayName: "", email: "", password: "", repeat: "" });
  const [touched, setTouched] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  const errs = {
    displayName: f.displayName.trim().length < 2 ? t("auth.nameTooShort") : null,
    email: !EMAIL.test(f.email.trim()) ? t("auth.emailInvalid") : null,
    password: f.password.length < 8 ? t("auth.passwordTooShort") : null,
    repeat: f.repeat !== f.password ? t("auth.passwordMismatch") : null,
  };
  const valid = !Object.values(errs).some(Boolean);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setTouched(true);
    if (!valid) return;
    setBusy(true);
    setError(null);
    try {
      const { welcome, ...user } = await backend.register({ displayName: f.displayName.trim(), email: f.email.trim(), password: f.password });
      useWelcome.getState().show(welcome);
      setMe(user);
    } catch (err) {
      setError(errorText(err, t));
    } finally {
      setBusy(false);
    }
  };
  const show = (k: keyof typeof errs) => (touched ? errs[k] : null);
  const bind = (k: keyof typeof f) => ({ value: f[k], onChange: (e: ChangeEvent<HTMLInputElement>) => setF({ ...f, [k]: e.target.value }) });

  return (
    <AuthLayout title={t("auth.register")}>
      <form className="wf-panel wf-enter" onSubmit={submit} noValidate style={{ display: "flex", flexDirection: "column", gap: 12 }}>
        <Field id="reg-name" label={t("auth.displayName")} autoComplete="nickname" maxLength={32} error={show("displayName")} {...bind("displayName")} />
        <Field id="reg-email" label={t("auth.email")} type="email" autoComplete="email" error={show("email")} {...bind("email")} />
        <Field id="reg-password" label={t("auth.password")} type="password" autoComplete="new-password" error={show("password")} {...bind("password")} />
        <Field id="reg-repeat" label={t("auth.passwordRepeat")} type="password" autoComplete="new-password" error={show("repeat")} {...bind("repeat")} />
        <ErrorBanner message={error} />
        <Button type="submit" variant="primary" block disabled={busy}>
          {t("auth.register")}
        </Button>
      </form>
      <p style={{ textAlign: "center", margin: 0 }}>
        <span className="wf-muted">{t("auth.haveAccount")}</span> <Link to="/">{t("auth.login")}</Link>
      </p>
    </AuthLayout>
  );
}
