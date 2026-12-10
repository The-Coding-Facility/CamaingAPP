import { useSettings } from "../state/settings.js";

export type SoundName = "tap" | "ready" | "round" | "battle" | "dice" | "notify" | "error";

/** One synthesized tone: frequency (Hz), start offset and length (s), wave and loudness; optional pitch slide. */
interface Tone {
  f: number;
  at: number;
  len: number;
  wave: OscillatorType;
  vol: number;
  to?: number;
}

type Theme = "fantasy" | "scifi";

/**
 * Every sound is built from a few oscillator tones: no audio files, nothing to download.
 * Fantasy leans on soft bells and horns, Sci-Fi on square-wave blips and sweeps.
 */
const RECIPES: Record<SoundName, (theme: Theme) => Tone[]> = {
  tap: (th) => [th === "fantasy" ? { f: 660, at: 0, len: 0.05, wave: "triangle", vol: 0.05 } : { f: 1400, at: 0, len: 0.03, wave: "square", vol: 0.025 }],
  ready: (th) =>
    th === "fantasy"
      ? [
          { f: 523, at: 0, len: 0.18, wave: "triangle", vol: 0.12 },
          { f: 784, at: 0.12, len: 0.3, wave: "triangle", vol: 0.12 },
        ]
      : [
          { f: 880, at: 0, len: 0.08, wave: "square", vol: 0.05 },
          { f: 1320, at: 0.09, len: 0.12, wave: "square", vol: 0.05 },
        ],
  round: (th) =>
    th === "fantasy"
      ? // A horn call: three rising notes and a held fifth.
        [
          { f: 196, at: 0, len: 0.35, wave: "sawtooth", vol: 0.07 },
          { f: 262, at: 0.3, len: 0.35, wave: "sawtooth", vol: 0.07 },
          { f: 330, at: 0.6, len: 0.35, wave: "sawtooth", vol: 0.07 },
          { f: 392, at: 0.9, len: 0.9, wave: "sawtooth", vol: 0.08 },
        ]
      : // A rising sweep with a confirmation blip.
        [
          { f: 220, at: 0, len: 0.6, wave: "sawtooth", vol: 0.05, to: 1760 },
          { f: 1760, at: 0.65, len: 0.12, wave: "square", vol: 0.05 },
        ],
  battle: (th) =>
    th === "fantasy"
      ? [
          { f: 110, at: 0, len: 0.25, wave: "sawtooth", vol: 0.09 },
          { f: 110, at: 0.3, len: 0.25, wave: "sawtooth", vol: 0.09 },
          { f: 147, at: 0.6, len: 0.6, wave: "sawtooth", vol: 0.1 },
        ]
      : [
          { f: 440, at: 0, len: 0.2, wave: "square", vol: 0.05, to: 220 },
          { f: 440, at: 0.25, len: 0.2, wave: "square", vol: 0.05, to: 220 },
          { f: 440, at: 0.5, len: 0.2, wave: "square", vol: 0.05, to: 220 },
        ],
  dice: () =>
    // A rattle: short random clicks, then the die settles.
    [0, 0.06, 0.13, 0.19, 0.27, 0.36].map((at, i) => ({ f: 300 + Math.random() * 900, at, len: 0.03, wave: "square" as const, vol: i === 5 ? 0.07 : 0.04 })),
  notify: (th) =>
    th === "fantasy"
      ? [
          { f: 988, at: 0, len: 0.4, wave: "sine", vol: 0.08 },
          { f: 1319, at: 0.1, len: 0.5, wave: "sine", vol: 0.06 },
        ]
      : [
          { f: 1046, at: 0, len: 0.06, wave: "square", vol: 0.04 },
          { f: 1046, at: 0.1, len: 0.06, wave: "square", vol: 0.04 },
        ],
  error: () => [
    { f: 220, at: 0, len: 0.15, wave: "square", vol: 0.05 },
    { f: 165, at: 0.16, len: 0.25, wave: "square", vol: 0.05 },
  ],
};

let ctx: AudioContext | null = null;
let unavailable = false;

function audio(): AudioContext | null {
  if (ctx || unavailable) return ctx;
  const AC = (globalThis as { AudioContext?: typeof AudioContext; webkitAudioContext?: typeof AudioContext }).AudioContext ?? (globalThis as { webkitAudioContext?: typeof AudioContext }).webkitAudioContext;
  if (typeof AC !== "function") return null;
  try {
    ctx = new AC();
  } catch {
    unavailable = true;
  }
  return ctx;
}

function currentTheme(): Theme {
  const html = typeof document !== "undefined" ? document.documentElement.dataset.theme : undefined;
  if (html === "fantasy" || html === "scifi") return html;
  return useSettings.getState().theme === "fantasy" ? "fantasy" : "scifi";
}

/** Plays a short synthesized sound; silent when sound is off or the device has no WebAudio. */
export function playSound(name: SoundName): void {
  if (!useSettings.getState().sound) return;
  const ac = audio();
  if (!ac) return;
  try {
    if (ac.state === "suspended") void ac.resume();
    const t0 = ac.currentTime + 0.01;
    for (const tone of RECIPES[name](currentTheme())) {
      const osc = ac.createOscillator();
      const gain = ac.createGain();
      osc.type = tone.wave;
      osc.frequency.setValueAtTime(tone.f, t0 + tone.at);
      if (tone.to) osc.frequency.exponentialRampToValueAtTime(tone.to, t0 + tone.at + tone.len);
      // Soft attack and release, so nothing clicks.
      gain.gain.setValueAtTime(0.0001, t0 + tone.at);
      gain.gain.exponentialRampToValueAtTime(tone.vol, t0 + tone.at + Math.min(0.02, tone.len / 3));
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + tone.at + tone.len);
      osc.connect(gain).connect(ac.destination);
      osc.start(t0 + tone.at);
      osc.stop(t0 + tone.at + tone.len + 0.05);
    }
  } catch {
    // Sound is decoration: never let it break the app.
  }
}

/** Tests replace the AudioContext between cases. */
export function resetSoundForTests(): void {
  ctx = null;
  unavailable = false;
}
