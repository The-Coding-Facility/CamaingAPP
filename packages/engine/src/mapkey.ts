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
  /** each 0–31 (relative weights) */
  weights: Record<TerrainWeightKey, number>;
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
  ["reserved", 2],
  ...TERRAIN_WEIGHT_KEYS.map((k): [string, number] => [`w_${k}`, 5]),
];

function checkRange(name: string, v: number, min: number, max: number) {
  if (!Number.isInteger(v) || v < min || v > max) throw new RuleError("INVALID_MAP_PARAMS", `${name} must be an integer ${min}–${max}`);
}

export function encodeMapKey(p: MapParams): string {
  checkRange("seed", p.seed, 0, 0xffffffff);
  checkRange("hexCount", p.hexCount, 2, 1000);
  checkRange("rivers", p.rivers, 0, 15);
  for (const k of TERRAIN_WEIGHT_KEYS) checkRange(`weights.${k}`, p.weights[k], 0, 31);
  const values: Record<string, bigint> = {
    version: VERSION,
    seed: BigInt(p.seed),
    hexCount: BigInt(p.hexCount),
    rivers: BigInt(p.rivers),
    ruins: p.ruins ? 1n : 0n,
    camps: p.camps ? 1n : 0n,
    reserved: 0n,
  };
  for (const k of TERRAIN_WEIGHT_KEYS) values[`w_${k}`] = BigInt(p.weights[k]);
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

export function decodeMapKey(key: string): MapParams {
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
    weights: Object.fromEntries(TERRAIN_WEIGHT_KEYS.map((t) => [t, out[`w_${t}`]!])) as Record<TerrainWeightKey, number>,
  };
  if (params.hexCount < 2 || params.hexCount > 1000) throw new RuleError("INVALID_MAP_KEY", "Map key holds an invalid hex count");
  return params;
}
