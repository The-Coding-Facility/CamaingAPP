/** Seeded RNG state; plain data so it can live inside the stored game state. */
export interface RngState {
  seed: number;
  n: number;
}

export function createRng(seed: number): RngState {
  return { seed: seed >>> 0, n: 0 };
}

/** mulberry32 evaluated at position n; mutates `rng.n`. Returns a float in [0, 1). */
export function nextFloat(rng: RngState): number {
  rng.n += 1;
  let t = (rng.seed + Math.imul(rng.n, 0x6d2b79f5)) | 0;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function nextInt(rng: RngState, min: number, maxIncl: number): number {
  return min + Math.floor(nextFloat(rng) * (maxIncl - min + 1));
}

export function pickWeighted<T>(rng: RngState, items: { value: T; weight: number }[]): T {
  const total = items.reduce((s, i) => s + Math.max(0, i.weight), 0);
  if (total <= 0) throw new Error("pickWeighted needs a positive total weight");
  let roll = nextFloat(rng) * total;
  for (const item of items) {
    if (item.weight <= 0) continue;
    roll -= item.weight;
    if (roll < 0) return item.value;
  }
  return items.filter((i) => i.weight > 0).at(-1)!.value;
}

export function rollDie(rng: RngState, sides: number): number {
  return nextInt(rng, 1, sides);
}
