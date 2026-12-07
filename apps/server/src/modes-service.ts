import type { ModeData, ModeError } from "@warforge/modes";

export interface ModeSummaryInternal {
  id: string;
  data: ModeData;
}

/** Access to the loaded game modes. The real loader arrives in task 11. */
export interface ModesService {
  list(): ModeSummaryInternal[];
  get(id: string): ModeData | undefined;
  errors(): Record<string, ModeError[]>;
  close(): void;
}

export function createStubModesService(modes: Record<string, ModeData> = {}): ModesService {
  return {
    list: () => Object.entries(modes).map(([id, data]) => ({ id, data })),
    get: (id) => modes[id],
    errors: () => ({}),
    close: () => undefined,
  };
}
