import { LazyMotion } from "motion/react";
import { createContext, useContext, useEffect, useMemo, useState, type ReactNode } from "react";
import { useSettings } from "../state/settings.js";
import { resolveTheme, type CampaignTheme, type ThemeId } from "./resolve.js";
import { playSound } from "../sound/sound.js";
import { useWakeLock } from "../state/wake-lock.js";

const loadMotionFeatures = () => import("./motion-features.js").then((m) => m.default);

interface ThemeCtx {
  theme: ThemeId;
  reduceMotion: boolean;
  setCampaignTheme(t: CampaignTheme | undefined): void;
}

const Ctx = createContext<ThemeCtx>({ theme: "scifi", reduceMotion: false, setCampaignTheme: () => undefined });

function usePrefersReducedMotion(): boolean {
  const query = "(prefers-reduced-motion: reduce)";
  const [reduced, setReduced] = useState(() => typeof matchMedia === "function" && matchMedia(query).matches);
  useEffect(() => {
    if (typeof matchMedia !== "function") return;
    const mq = matchMedia(query);
    const onChange = () => setReduced(mq.matches);
    mq.addEventListener?.("change", onChange);
    return () => mq.removeEventListener?.("change", onChange);
  }, []);
  return reduced;
}

/** Applies the active theme to <html> and adds press feedback (lock flash / ink blot) to buttons and links. */
export function ThemeProvider({ children }: { children: ReactNode }) {
  const userTheme = useSettings((s) => s.theme);
  const reduceSetting = useSettings((s) => s.reduceMotion);
  const battle = useSettings((s) => s.battleMode);
  const prefersReduced = usePrefersReducedMotion();
  const [campaignTheme, setCampaignTheme] = useState<CampaignTheme | undefined>();
  const theme = resolveTheme(userTheme, campaignTheme);
  const reduceMotion = reduceSetting || prefersReduced;

  useEffect(() => {
    const html = document.documentElement;
    html.dataset.theme = theme;
    html.dataset.motion = reduceMotion ? "reduced" : "full";
    html.dataset.battle = String(battle);
  }, [theme, reduceMotion, battle]);

  useWakeLock(battle);

  // A soft click for every button (when sound is on).
  useEffect(() => {
    const onDown = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.("button, a, [data-press]") as HTMLButtonElement | null;
      if (el && !el.disabled) playSound("tap");
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, []);

  useEffect(() => {
    if (reduceMotion) return;
    const onDown = (e: PointerEvent) => {
      const el = (e.target as Element | null)?.closest?.("button, a, [data-press]") as HTMLElement | null;
      if (!el || (el as HTMLButtonElement).disabled) return;
      if (getComputedStyle(el).position === "static") el.style.position = "relative";
      el.classList.remove("wf-lock");
      void el.offsetWidth; // restart the animation
      el.classList.add("wf-lock");
      window.setTimeout(() => el.classList.remove("wf-lock"), 600);
    };
    document.addEventListener("pointerdown", onDown);
    return () => document.removeEventListener("pointerdown", onDown);
  }, [reduceMotion]);

  const value = useMemo(() => ({ theme, reduceMotion, setCampaignTheme }), [theme, reduceMotion]);
  // The light animation set (no drag or layout animations), fetched after the first paint.
  return (
    <Ctx.Provider value={value}>
      <LazyMotion features={loadMotionFeatures} strict>
        {children}
      </LazyMotion>
    </Ctx.Provider>
  );
}

export function useTheme(): ThemeCtx {
  return useContext(Ctx);
}

/** Inside a campaign: applies the host's campaign theme while mounted. */
export function CampaignThemeScope({ theme, children }: { theme: CampaignTheme | undefined; children: ReactNode }) {
  const { setCampaignTheme } = useTheme();
  useEffect(() => {
    setCampaignTheme(theme);
    return () => setCampaignTheme(undefined);
  }, [theme, setCampaignTheme]);
  return <>{children}</>;
}
