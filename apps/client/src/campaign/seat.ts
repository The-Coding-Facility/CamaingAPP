import type { PlayerView } from "@warforge/engine";

/**
 * Pass & Play: whose turn it is on the shared device, from the host's view.
 * The first player (in seat order) who is still in the game and not ready; when all are ready, the host.
 * An ended campaign belongs to the host (everyone sees everything then).
 */
export function seatOf(hostView: PlayerView): string {
  if (hostView.phase === "ended") return "host";
  return hostView.players.find((p) => !p.eliminated && !p.ready)?.id ?? "host";
}
