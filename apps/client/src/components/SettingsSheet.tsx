import { useQueryClient } from "@tanstack/react-query";
import { useState, type ReactNode } from "react";
import { useTranslation } from "react-i18next";
import { APP_VERSION } from "@warforge/shared";
import { useBackendOrNull } from "../backend/context.js";
import { useMe } from "../state/session.js";
import { useSettings, type Tutorials } from "../state/settings.js";
import type { ThemeId } from "../theme/resolve.js";
import { Button } from "./Button.js";
import { Sheet } from "./Sheet.js";
import { SocialPanel } from "./SocialPanel.js";
import { Toggle } from "./Toggle.js";

function Section({ title, children }: { title: string; children: ReactNode }) {
  return (
    <section style={{ marginTop: 18 }}>
      <h3 className="wf-kicker" style={{ margin: "0 0 6px" }}>
        {title}
      </h3>
      {children}
    </section>
  );
}

function Choice<T extends string>({ name, value, options, onChange, columns = 2 }: { name: string; value: T; options: { value: T; label: string; hint?: string }[]; onChange(v: T): void; columns?: number }) {
  return (
    <div role="radiogroup" style={{ display: "grid", gap: 8, gridTemplateColumns: `repeat(${columns}, minmax(0, 1fr))` }}>
      {options.map((o) => (
        <label key={o.value} className="wf-panel" style={{ display: "flex", flexDirection: "column", gap: 2, cursor: "pointer", outline: value === o.value ? "2px solid var(--wf-accent)" : undefined }}>
          <span style={{ display: "flex", alignItems: "center", gap: 8 }}>
            <input type="radio" name={name} value={o.value} checked={value === o.value} onChange={() => onChange(o.value)} style={{ accentColor: "var(--wf-accent)" }} />
            <span style={{ fontWeight: 600 }}>{o.label}</span>
          </span>
          {o.hint && <span className="wf-muted" style={{ fontSize: 13 }}>{o.hint}</span>}
        </label>
      ))}
    </div>
  );
}

export function SettingsSheet({ open, onClose }: { open: boolean; onClose(): void }) {
  const { t } = useTranslation();
  const s = useSettings();
  const me = useMe().data;
  const backend = useBackendOrNull();
  const qc = useQueryClient();
  const [tab, setTab] = useState<"general" | "social">("general");
  const social = !!me && backend?.kind === "remote";

  const logout = async () => {
    await backend?.logout();
    qc.clear();
    onClose();
  };
  const changeServer = () => {
    s.set({ backendKind: null, token: null });
    qc.clear();
    onClose();
  };

  const general = (
    <>
      {me && backend?.kind === "remote" && (
        <Section title={t("settings.account")}>
          <p style={{ margin: "0 0 8px" }}>
            {t("settings.loggedInAs")} <strong>{me.displayName}</strong> <span className="wf-muted">({me.email})</span>
          </p>
          <Button onClick={logout}>{t("auth.logout")}</Button>
        </Section>
      )}
      <Section title={t("common.language")}>
        <Choice name="language" value={s.language} onChange={(language) => s.set({ language })} options={[{ value: "en", label: t("common.english") }, { value: "de", label: t("common.german") }]} />
      </Section>
      <Section title={t("settings.theme")}>
        <Choice<ThemeId>
          name="theme"
          value={s.theme}
          onChange={(theme) => s.set({ theme })}
          options={[
            { value: "fantasy", label: t("settings.fantasy"), hint: t("settings.fantasyHint") },
            { value: "scifi", label: t("settings.scifi"), hint: t("settings.scifiHint") },
          ]}
        />
      </Section>
      <Section title={t("settings.display")}>
        <Toggle label={t("settings.reduceMotion")} hint={t("settings.reduceMotionHint")} checked={s.reduceMotion} onChange={(reduceMotion) => s.set({ reduceMotion })} />
        <Toggle label={t("settings.battleMode")} hint={t("settings.battleModeHint")} checked={s.battleMode} onChange={(battleMode) => s.set({ battleMode })} />
        <Toggle label={t("settings.sound")} checked={s.sound} onChange={(sound) => s.set({ sound })} />
      </Section>
      <Section title={t("settings.tutorials")}>
        <Choice<Tutorials>
          name="tutorials"
          columns={1}
          value={s.tutorials}
          onChange={(tutorials) => s.set({ tutorials })}
          options={[
            { value: "normal", label: t("settings.tutorialsNormal") },
            { value: "always", label: t("settings.tutorialsAlways") },
            { value: "off", label: t("settings.tutorialsOff") },
          ]}
        />
      </Section>
      <Section title={t("settings.server")}>
        <p className="wf-muted" style={{ margin: "0 0 8px", wordBreak: "break-all" }}>
          {backend?.kind === "local" ? t("settings.testModeActive") : s.serverUrl}
        </p>
        <Button onClick={changeServer}>{t("settings.changeServer")}</Button>
      </Section>
      <Section title={t("settings.about")}>
        <p className="wf-muted wf-mono" style={{ margin: 0 }}>
          War-Forge · {t("settings.version")} {APP_VERSION}
        </p>
      </Section>
    </>
  );

  return (
    <Sheet open={open} title={t("settings.title")} onClose={onClose}>
      {social && (
        <div role="tablist" aria-label={t("settings.title")} style={{ display: "grid", gridTemplateColumns: "1fr 1fr", gap: 8 }}>
          {(["general", "social"] as const).map((k) => (
            <button key={k} type="button" role="tab" aria-selected={tab === k} className={`wf-btn${tab === k ? " wf-btn-primary" : ""}`} onClick={() => setTab(k)}>
              {t(`settings.tab_${k}`)}
            </button>
          ))}
        </div>
      )}
      {social && tab === "social" ? <SocialPanel /> : general}
    </Sheet>
  );
}
