/**
 * Counts events per key in a sliding window (in memory; a restart forgets them). Used for the
 * ideas & bugs button and invite lookups (0.10.0); logins keep their own failure counter.
 */
export function createRateLimit(max: number, windowMs: number, now: () => number = Date.now) {
  const hits = new Map<string, number[]>();
  return {
    /** Records one event for `key`; false (and nothing recorded) when it already had `max` in the window. */
    take(key: string): boolean {
      const t = now();
      if (hits.size > 10_000) for (const [k, list] of hits) if (list.every((x) => t - x >= windowMs)) hits.delete(k);
      const recent = (hits.get(key) ?? []).filter((x) => t - x < windowMs);
      if (recent.length >= max) {
        hits.set(key, recent);
        return false;
      }
      recent.push(t);
      hits.set(key, recent);
      return true;
    },
  };
}
