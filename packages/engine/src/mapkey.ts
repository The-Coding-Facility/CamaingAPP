import { RuleError } from "./errors.js";

export const TERRAIN_WEIGHT_KEYS = ["plains", "forest", "jungle", "swamp", "desert", "quicksand", "mountains", "high_mountains", "ruins"] as const;
export type TerrainWeightKey = (typeof TERRAIN_WEIGHT_KEYS)[number];

export interface MapParams {
  seed: number;
  /** 2–1000 */
  hexCount: number;
  /** 0–15 */
  rivers: number;
  ruins: boolean;
  camps: boolean;
  /**
   * Relative terrain weights 0–31, at most nine. The key stores them by position: slot i holds the mode's i-th
   * weight key (`mapgen.defaults.weights` order; Crowns and Blades: TERRAIN_WEIGHT_KEYS).
   */
  weights: Record<string, number>;
  /** 0.12.0: 0 = the standard map, 1–3 = the mode's map variants in `mapgen.variants` order. */
  variant?: number;
  /** 0.12.0: map variants only — share of open land in % (steps of 5; kept in the first weight slot). */
  openPct?: number;
}

const ALPHABET = "0123456789ABCDEFGHJKMNPQRSTVWXYZ"; // Crockford base32
export const MAP_KEY_PATTERN = /^MAP-[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){3}$/;
const VERSION = 1n;
const TOTAL_BITS = 100;

// Field layout, most significant first: [name, bits]
const LAYOUT: [string, number][] = [
  ["version", 4],
  ["seed", 32],
  ["hexCount", 10],
  ["rivers", 4],
  ["ruins", 1],
  ["camps", 1],
  ["variant", 2],
  ...TERRAIN_WEIGHT_KEYS.map((k): [string, number] => [`w_${k}`, 5]),
];

function checkRange(name: string, v: number, min: number, max: number) {
  if (!Number.isInteger(v) || v < min || v > max) throw new RuleError("INVALID_MAP_PARAMS", `${name} must be an integer ${min}–${max}`);
}

export function encodeMapKey(p: MapParams, keys: readonly string[] = TERRAIN_WEIGHT_KEYS): string {
  checkRange("seed", p.seed, 0, 0xffffffff);
  checkRange("hexCount", p.hexCount, 2, 1000);
  checkRange("rivers", p.rivers, 0, 15);
  const variant = p.variant ?? 0;
  checkRange("variant", variant, 0, 3);
  let slots = TERRAIN_WEIGHT_KEYS.map((_, i) => (keys[i] !== undefined ? (p.weights[keys[i]!] ?? 0) : 0));
  if (variant > 0) {
    // A map variant keeps its open-land share (in steps of 5 %) in the first weight slot; the other slots stay empty.
    checkRange("openPct", p.openPct ?? 0, 0, 100);
    slots = TERRAIN_WEIGHT_KEYS.map((_, i) => (i === 0 ? Math.round((p.openPct ?? 0) / 5) : 0));
  } else keys.slice(0, slots.length).forEach((k, i) => checkRange(`weights.${k}`, slots[i]!, 0, 31));
  const values: Record<string, bigint> = {
    version: VERSION,
    seed: BigInt(p.seed),
    hexCount: BigInt(p.hexCount),
    rivers: BigInt(p.rivers),
    ruins: p.ruins ? 1n : 0n,
    camps: p.camps ? 1n : 0n,
    variant: BigInt(variant),
  };
  TERRAIN_WEIGHT_KEYS.forEach((k, i) => (values[`w_${k}`] = BigInt(slots[i]!)));
  let acc = 0n;
  let used = 0;
  for (const [name, bits] of LAYOUT) {
    acc = (acc << BigInt(bits)) | values[name]!;
    used += bits;
  }
  acc <<= BigInt(TOTAL_BITS - used);
  let chars = "";
  for (let i = TOTAL_BITS / 5 - 1; i >= 0; i--) chars += ALPHABET[Number((acc >> BigInt(i * 5)) & 31n)];
  return `MAP-${chars.slice(0, 5)}-${chars.slice(5, 10)}-${chars.slice(10, 15)}-${chars.slice(15, 20)}`;
}

export function decodeMapKey(key: string, keys: readonly string[] = TERRAIN_WEIGHT_KEYS): MapParams {
  const k = key.trim().toUpperCase();
  if (!MAP_KEY_PATTERN.test(k)) throw new RuleError("INVALID_MAP_KEY", "Map key has the wrong format");
  let acc = 0n;
  for (const ch of k.slice(4).replaceAll("-", "")) acc = (acc << 5n) | BigInt(ALPHABET.indexOf(ch));
  const used = LAYOUT.reduce((s, [, b]) => s + b, 0);
  acc >>= BigInt(TOTAL_BITS - used);
  const out: Record<string, number> = {};
  for (let i = LAYOUT.length - 1; i >= 0; i--) {
    const [name, bits] = LAYOUT[i]!;
    out[name] = Number(acc & ((1n << BigInt(bits)) - 1n));
    acc >>= BigInt(bits);
  }
  if (BigInt(out.version!) !== VERSION) throw new RuleError("INVALID_MAP_KEY", "Unknown map key version");
  const params: MapParams = {
    seed: out.seed!,
    hexCount: out.hexCount!,
    rivers: out.rivers!,
    ruins: out.ruins === 1,
    camps: out.camps === 1,
    weights: Object.fromEntries(keys.slice(0, TERRAIN_WEIGHT_KEYS.length).map((k, i) => [k, out[`w_${TERRAIN_WEIGHT_KEYS[i]}`]!])),
    // Standard maps carry no variant (their params look as before 0.12.0).
    ...(out.variant ? { variant: out.variant, openPct: Math.min(100, out[`w_${TERRAIN_WEIGHT_KEYS[0]}`]! * 5) } : {}),
  };
  if (params.hexCount < 2 || params.hexCount > 1000) throw new RuleError("INVALID_MAP_KEY", "Map key holds an invalid hex count");
  return params;
}

/** The order in which a mode's terrain weights sit in the map key. */
export function weightKeys(mode: { mapgen: { defaults: { weights: Record<string, number> } } }): string[] {
  return Object.keys(mode.mapgen.defaults.weights);
}
