import { useState } from "react";
import { useTranslation } from "react-i18next";
import type { Command, HostCommand, Message, PlayerView } from "@warforge/engine";
import type { ModeData } from "@warforge/modes";
import { Button } from "../components/Button.js";
import { speakerName } from "./realm-text.js";

interface Props {
  view: PlayerView;
  /** 0.11.0: without diplomacy the note about the Diplomacy page is left out. */
  mode?: ModeData;
  busy: boolean;
  onCommand(cmd: Command): void;
  onHostCommand(cmd: HostCommand): void;
}

type Channel = Message["channel"];

/** Communication (spec §9.22): direct messages, proclamations to all, prayers to the host. */
export function MessagesTab({ view, mode, busy, onCommand, onHostCommand }: Props) {
  const { t } = useTranslation();
  const me = view.me?.id ?? "host";
  const isHost = !view.me;
  const others = view.players.filter((p) => p.id !== me);
  const [channel, setChannel] = useState<Channel>("direct");
  const [to, setTo] = useState(others[0]?.id ?? "");
  const [text, setText] = useState("");
  const channels: Channel[] = isHost ? ["direct", "proclamation"] : ["direct", "proclamation", "prayer"];
  const send = () => {
    const cmd = { type: "sendMessage" as const, channel, text, ...(channel === "direct" ? { to } : {}) };
    if (isHost) onHostCommand(cmd);
    else onCommand(cmd);
    setText("");
  };
  const reply = (m: Message) => {
    setChannel("direct");
    setTo(m.from);
  };
  const messages = [...view.messages].sort((a, b) => b.seq - a.seq);
  return (
    <div style={{ display: "flex", flexDirection: "column", gap: 12 }}>
      <section className="wf-panel" aria-label={t("realm.messages.write")} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        <div style={{ display: "flex", gap: 6, flexWrap: "wrap" }}>
          {channels.map((c) => (
            <button key={c} type="button" className={`wf-btn${channel === c ? " wf-btn-primary" : ""}`} aria-pressed={channel === c} onClick={() => setChannel(c)}>
              {t(`realm.messages.ch_${c}`)}
            </button>
          ))}
        </div>
        {channel === "direct" && (
          <select className="wf-input" value={to} aria-label={t("realm.messages.to")} onChange={(e) => setTo(e.target.value)}>
            {others.map((p) => (
              <option key={p.id} value={p.id}>
                {p.name}
              </option>
            ))}
          </select>
        )}
        <span className="wf-muted" style={{ fontSize: 14 }}>{t(`realm.messages.hint_${channel}`)}</span>
        <textarea className="wf-input" rows={3} maxLength={1000} value={text} aria-label={t("realm.messages.text")} onChange={(e) => setText(e.target.value)} />
        <Button variant="primary" disabled={busy || !text.trim() || (channel === "direct" && !to)} onClick={send}>
          {t("realm.messages.send")}
        </Button>
        {mode?.diplomacy.enabled !== false && <span className="wf-muted" style={{ fontSize: 13 }}>{t("realm.messages.diplomacyNote")}</span>}
      </section>
      <section aria-label={t("realm.messages.list")} style={{ display: "flex", flexDirection: "column", gap: 8 }}>
        {messages.length === 0 && <p className="wf-muted">{t("realm.messages.none")}</p>}
        {messages.map((m) => (
          <article key={m.id} className="wf-panel" aria-label={t("realm.messages.from", { name: speakerName(view, t, m.from) })} style={{ display: "flex", flexDirection: "column", gap: 4 }}>
            <div style={{ display: "flex", gap: 8, alignItems: "baseline", flexWrap: "wrap" }}>
              <strong>{speakerName(view, t, m.from)}</strong>
              <span className="wf-muted" style={{ fontSize: 13 }}>
                {m.channel === "direct" ? `→ ${speakerName(view, t, m.to)}` : t(`realm.messages.ch_${m.channel}`)} · {t("campaign.round", { n: m.round })}
              </span>
              {isHost && m.channel === "prayer" && (
                <Button variant="ghost" style={{ marginLeft: "auto" }} aria-label={t("realm.messages.replyTo", { name: speakerName(view, t, m.from) })} onClick={() => reply(m)}>
                  {t("realm.messages.reply")}
                </Button>
              )}
            </div>
            <p style={{ margin: 0, whiteSpace: "pre-wrap" }}>{m.notice ? t(`notices.${m.notice}`) : m.text}</p>
          </article>
        ))}
      </section>
    </div>
  );
}
