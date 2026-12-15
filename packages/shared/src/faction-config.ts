import { z } from "zod";
import { parsePriceList, writePriceList, type PriceList } from "./price-list.js";

/** 0.12.0: a faction created in the wizard (Burning Worlds): its name and its faction type. */
export const CreatedFactionSchema = z.object({ name: z.string().trim().min(1).max(40), typeId: z.string().min(1).max(60) }).strict();
export type CreatedFaction = z.infer<typeof CreatedFactionSchema>;

/** The campaign's created factions; they replace the mode's factions (ids faction_1, faction_2 …). */
export const FactionConfigSchema = z
  .object({ factions: z.array(CreatedFactionSchema).min(1).max(12) })
  .strict()
  .refine((c) => new Set(c.factions.map((f) => f.name.trim().toLowerCase())).size === c.factions.length, { path: ["factions"], message: "Faction names must differ" });
export type FactionConfig = z.infer<typeof FactionConfigSchema>;

const FILE_KIND = "war-forge-factions";
const FileSchema = z
  .object({ kind: z.literal(FILE_KIND), version: z.literal(1), factions: z.array(CreatedFactionSchema).max(12), priceList: z.string().nullable().optional() })
  .strict();

/** "Save configuration": factions and price list in one file (JSON; the price list in its text form). */
export function writeFactionConfigFile(factions: CreatedFaction[], priceList: PriceList | null): string {
  return `${JSON.stringify({ kind: FILE_KIND, version: 1, factions, priceList: priceList ? writePriceList(priceList) : null }, null, 2)}\n`;
}

/** "Load configuration": reads a file written by `writeFactionConfigFile`. */
export function parseFactionConfigFile(text: string): { ok: true; factions: CreatedFaction[]; priceList: PriceList | null } | { ok: false; error: string } {
  let raw: unknown;
  try {
    raw = JSON.parse(text);
  } catch {
    return { ok: false, error: "This is not a faction configuration file." };
  }
  const res = FileSchema.safeParse(raw);
  if (!res.success) return { ok: false, error: res.error.issues.some((i) => i.path[0] === "kind") ? "This is not a faction configuration file." : "The faction configuration is damaged." };
  let priceList: PriceList | null = null;
  if (res.data.priceList) {
    const parsed = parsePriceList(res.data.priceList);
    if (!parsed.ok) return { ok: false, error: `The price list in the file has mistakes (line ${parsed.errors[0]!.line}).` };
    priceList = parsed.list;
  }
  return { ok: true, factions: res.data.factions, priceList };
}
