import { useCallback, useEffect, useRef, useState } from "react";
import { useTranslation } from "react-i18next";
import type { PlayerView } from "@warforge/engine";
import { playSound } from "../sound/sound.js";

interface Seen {
  log: number;
  seq: number;
}

const keyOf = (campaignId: string, viewer: string) => `warforge.seen.${campaignId}.${viewer}`;
function read(key: string): Seen | null {
  try {
    const v = JSON.parse(localStorage.getItem(key) ?? "null") as Seen | null;
    return v && typeof v.log === "number" && typeof v.seq === "number" ? v : null;
  } catch {
    return null;
  }
}
function write(key: string, v: Seen): void {
  try {
    localStorage.setItem(key, JSON.stringify(v));
  } catch {
    /* storage may be unavailable */
  }
}

/**
 * New chronicle entries and messages since the viewer last looked (spec §5.3 notifications).
 * The marker lives on this device; the first visit starts with nothing new.
 */
export function useNotifications(campaignId: string, view: PlayerView | undefined) {
  const viewer = view?.me?.id ?? "host";
  const key = keyOf(campaignId, viewer);
  const [seen, setSeen] = useState<Seen | null>(() => read(key));
  const logLen = view?.log.length ?? 0;
  const lastSeq = view?.messages.at(-1)?.seq ?? 0;
  const loaded = !!view;
  useEffect(() => {
    if (!loaded) return;
    const stored = read(key);
    if (stored) setSeen(stored);
    else {
      const v = { log: logLen, seq: lastSeq };
      write(key, v);
      setSeen(v);
    }
    // Only when the viewer changes or the view first arrives; later changes count as new.
  }, [key, loaded]);
  const newLog = seen ? Math.max(0, logLen - seen.log) : 0;
  const newMessages = seen && view ? view.messages.filter((m) => m.seq > seen.seq && m.from !== viewer).length : 0;
  const markLog = useCallback(() => {
    const v = { log: logLen, seq: seen?.seq ?? lastSeq };
    write(key, v);
    setSeen(v);
  }, [key, logLen, lastSeq, seen?.seq]);
  const markMessages = useCallback(() => {
    const v = { log: seen?.log ?? logLen, seq: lastSeq };
    write(key, v);
    setSeen(v);
  }, [key, logLen, lastSeq, seen?.log]);
  return { newLog, newMessages, markLog, markMessages };
}

/** The bell: how many new things; opens the events. */
export function NotificationBell({ count, onOpen }: { count: number; onOpen(): void }) {
  const last = useRef(count);
  useEffect(() => {
    if (count > last.current) playSound("notify");
    last.current = count;
  }, [count]);
  const { t } = useTranslation();
  if (count <= 0) return null;
  return (
    <button type="button" className="wf-btn wf-bell" aria-label={t("realm.bell", { count })} onClick={onOpen}>
      <svg width="18" height="18" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.8" aria-hidden="true">
        <path d="M12 3a6 6 0 0 0-6 6v4l-2 3h16l-2-3V9a6 6 0 0 0-6-6zM10 19a2 2 0 0 0 4 0" />
      </svg>
      <span className="wf-mono">{count}</span>
    </button>
  );
}
