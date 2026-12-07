/** Mode-specific code hooks. State types are `unknown` here; the engine casts. */
export interface ModeLogic {
  onSeasonChange?(state: unknown, mode: unknown, from: string, to: string): void;
}

const registry = new Map<string, ModeLogic>();

export function registerModeLogic(id: string, logic: ModeLogic): void {
  registry.set(id, logic);
}

export function getModeLogic(id: string): ModeLogic {
  return registry.get(id) ?? {};
}
