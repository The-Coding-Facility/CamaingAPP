import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { HostCommand, PlayerView, PublicPlayer } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { ConfirmDialog } from "../components/ConfirmDialog.js";
import { useLocalized } from "../state/localized.js";
import { resourceName } from "./economy-text.js";

interface Props {
  view: PlayerView;
  mode: ModeData;
  busy: boolean;
  onHostCommand(cmd: HostCommand): void;
}

/** Host actions (spec §8 Players tab): resources, announcements, catastrophes, removing a player, ending the campaign. */
export function HostTools({ view, mode, busy, onHostCommand }: Props) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const alive = view.players.filter((p) => !p.eliminated);
  const [text, setText] = useState("");
  const [to, setTo] = useState("all");
  const [catastrophe, setCatastrophe] = useState(Object.keys(mode.events.catastrophes)[0] ?? "");
  const [fieldsText, setFieldsText] = useState("");
  const [winner, setWinner] = useState(alive[0]?.id ?? "");
  const [confirmEnd, setConfirmEnd] = useState(false);
  const fieldIds = fieldsText
    .split(/[;\s]+/)
    .map((x) => x.trim())
    .filter(Boolean)
    .map((qr) => {
      const [q, r] = qr.split(",").map(Number);
      return view.fields.find((f) => f.q === q && f.r === r)?.id;
    });
  const badFields = fieldIds.some((x) => !x);
  const ended = view.phase === "ended";
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      {view.players.map((p) => (
        <RealmTools key={p.id} p={p} mode={mode} busy={busy || ended} onHostCommand={onHostCommand} />
      ))}
      <section className="wf-panel" aria-label={t("realm.host.announceTitle")} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h3 className="wf-kicker" style={{ margin: 0 }}>{t("realm.host.announceTitle")}</h3>
        <select className="wf-input" value={to} aria-label={t("realm.host.announceTo")} onChange={(e) => setTo(e.target.value)}>
          <option value="all">{t("realm.host.everyone")}</option>
          {alive.map((p) => (
            <option key={p.id} value={p.id}>{p.name}</option>
          ))}
        </select>
        <textarea className="wf-input" rows={2} maxLength={1000} aria-label={t("realm.host.announcement")} value={text} onChange={(e) => setText(e.target.value)} />
        <Button
          variant="primary"
          disabled={busy || !text.trim()}
          onClick={() => {
            onHostCommand({ type: "announce", to: to === "all" ? "all" : [to], text: text.trim() });
            setText("");
          }}
        >
          {t("realm.host.announce")}
        </Button>
      </section>
      <section className="wf-panel" aria-label={t("realm.host.catastrophes")} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <h3 className="wf-kicker" style={{ margin: 0 }}>{t("realm.host.catastrophes")}</h3>
        <select className="wf-input" value={catastrophe} aria-label={t("realm.host.catastrophe")} onChange={(e) => setCatastrophe(e.target.value)}>
          {Object.entries(mode.events.catastrophes).map(([id, c]) => (
            <option key={id} value={id}>{loc(c.name)}</option>
          ))}
        </select>
        <span className="wf-muted" style={{ fontSize: 14 }}>{loc(mode.events.catastrophes[catastrophe]?.text)}</span>
        <input className="wf-input" aria-label={t("realm.host.catastropheFields")} placeholder="3,-1; 4,0" value={fieldsText} onChange={(e) => setFieldsText(e.target.value)} />
        {badFields && <span style={{ color: "var(--wf-accent)", fontSize: 14 }}>{t("realm.host.badFields")}</span>}
        <Button
          variant="primary"
          disabled={busy || ended || !catastrophe || badFields}
          onClick={() => onHostCommand({ type: "triggerCatastrophe", catastropheId: catastrophe, ...(fieldIds.length > 0 ? { fieldIds: fieldIds as string[] } : {}) })}
        >
          {t("realm.host.trigger")}
        </Button>
      </section>
      {!ended && (
        <section className="wf-panel" aria-label={t("realm.host.endTitle")} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
          <h3 className="wf-kicker" style={{ margin: 0 }}>{t("realm.host.endTitle")}</h3>
          <select className="wf-input" value={winner} aria-label={t("realm.host.winner")} onChange={(e) => setWinner(e.target.value)}>
            {alive.map((p) => (
              <option key={p.id} value={p.id}>{p.name}</option>
            ))}
            <option value="">{t("realm.host.noWinner")}</option>
          </select>
          <Button disabled={busy} onClick={() => setConfirmEnd(true)}>{t("realm.host.end")}</Button>
          <ConfirmDialog
            open={confirmEnd}
            title={t("realm.host.end")}
            text={t("realm.host.endConfirm")}
            confirmLabel={t("realm.host.end")}
            onConfirm={() => {
              setConfirmEnd(false);
              onHostCommand({ type: "endCampaign", winners: winner ? [winner] : [] });
            }}
            onCancel={() => setConfirmEnd(false)}
          />
        </section>
      )}
    </div>
  );
}

function RealmTools({ p, mode, busy, onHostCommand }: { p: PublicPlayer; mode: ModeData; busy: boolean; onHostCommand(cmd: HostCommand): void }) {
  const { t } = useTranslation();
  const loc = useLocalized();
  const resources = p.resources ?? {};
  const keys = Object.keys(resources).filter((r) => mode.resources[r]);
  const [values, setValues] = useState<Record<string, string>>({});
  const [confirm, setConfirm] = useState(false);
  const value = (r: string) => values[r] ?? String(resources[r] ?? 0);
  const save = () => onHostCommand({ type: "setResources", playerId: p.id, resources: Object.fromEntries(keys.map((r) => [r, Math.max(0, Math.floor(Number(value(r)) || 0))])) });
  return (
    <section className="wf-panel" aria-label={p.name} style={{ display: "flex", flexDirection: "column", gap: 8, opacity: p.eliminated ? 0.6 : 1 }}>
      <div style={{ display: "flex", alignItems: "center", gap: 8 }}>
        <span aria-hidden="true" style={{ width: 12, height: 12, borderRadius: "50%", background: p.color }} />
        <strong>{p.name}</strong>
        {p.eliminated && <span className="wf-muted">{t("campaign.eliminated")}</span>}
      </div>
      {!p.eliminated && (
        <>
          <details>
            <summary>{t("realm.host.resources")}</summary>
            <div style={{ display: "grid", gridTemplateColumns: "repeat(auto-fill, minmax(150px, 1fr))", gap: 6, marginTop: 6 }}>
              {keys.map((r) => (
                <label key={r} style={{ display: "flex", flexDirection: "column", fontSize: 13 }}>
                  {resourceName(mode, loc, r)}
                  <input className="wf-input" type="number" min={0} value={value(r)} onChange={(e) => setValues({ ...values, [r]: e.target.value })} />
                </label>
              ))}
            </div>
            <Button style={{ marginTop: 6 }} disabled={busy} onClick={save}>{t("realm.host.saveResources")}</Button>
          </details>
          <Button variant="ghost" style={{ alignSelf: "flex-start", color: "var(--wf-accent)" }} disabled={busy} onClick={() => setConfirm(true)}>
            {t("realm.host.remove")}
          </Button>
          <ConfirmDialog
            open={confirm}
            title={t("realm.host.remove")}
            text={t("realm.host.removeConfirm", { name: p.name })}
            confirmLabel={t("realm.host.remove")}
            onConfirm={() => {
              setConfirm(false);
              onHostCommand({ type: "removePlayer", playerId: p.id });
            }}
            onCancel={() => setConfirm(false)}
          />
        </>
      )}
    </section>
  );
}
