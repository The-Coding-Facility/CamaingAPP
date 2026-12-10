/**
 * Once the first screen is up, the game screens and texts are fetched in the background: opening a campaign
 * is instant later, and Test mode keeps working when the connection drops after the start.
 * A failed download is ignored (the screen loads again when it is opened).
 */
export function warmUp(loaders: (() => Promise<unknown>)[]): void {
  const run = () => {
    for (const load of loaders) void load().catch(() => undefined);
  };
  const idle = (globalThis as { requestIdleCallback?: (cb: () => void, opts?: { timeout: number }) => number }).requestIdleCallback;
  if (typeof idle === "function") idle(run, { timeout: 4000 });
  else setTimeout(run, 2000);
}
