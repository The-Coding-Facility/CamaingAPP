import { useEffect } from "react";

interface Sentinel {
  release(): Promise<void>;
  released?: boolean;
}
interface WakeLockApi {
  request(type: "screen"): Promise<Sentinel>;
}

/**
 * Battle mode: keeps the screen on while `on` and the page is visible.
 * Browsers drop the lock when the page is hidden, so it is asked for again when the page comes back.
 */
export function useWakeLock(on: boolean): void {
  useEffect(() => {
    const api = (navigator as Navigator & { wakeLock?: WakeLockApi }).wakeLock;
    if (!on || !api) return;
    let sentinel: Sentinel | null = null;
    let active = true;
    const request = async () => {
      try {
        const s = await api.request("screen");
        if (active) sentinel = s;
        else void s.release();
      } catch {
        // Refused (battery saver, not allowed here): the screen simply may turn off.
      }
    };
    const onVisible = () => {
      if (document.visibilityState !== "visible") return;
      // The old lock is usually gone already (released by the browser); ask for a fresh one.
      const old = sentinel;
      sentinel = null;
      if (old && !old.released) void old.release().catch(() => undefined);
      void request();
    };
    void request();
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      active = false;
      document.removeEventListener("visibilitychange", onVisible);
      void sentinel?.release().catch(() => undefined);
    };
  }, [on]);
}
