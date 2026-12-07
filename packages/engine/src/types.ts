import type { Axial } from "./hex.js";

export type PlayerId = string;
export type FieldId = string;
export type ForceId = string;

export interface BuildingInstance {
  typeId: string;
  level?: string;
  extensions: string[];
}

export interface FieldState extends Axial {
  id: FieldId;
  /** Current terrain (may differ from baseTerrain while a season transform is active). */
  terrain: string;
  baseTerrain: string;
  ownerId: PlayerId | null;
  /** Control per player in % (0–100) on unclaimed fields. */
  controlBy: Record<PlayerId, number>;
  road: boolean;
  buildings: BuildingInstance[];
  camp: boolean;
}
