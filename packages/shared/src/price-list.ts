import { z } from "zod";

/**
 * 0.12.0: the campaign's price list — a text file the host downloads as a template, fills in and uploads.
 *
 *   Materials:
 *   Fraction, Name, SR, LR, Str, AP, L, Costs, Traits/Keywords      ← header: any columns, separated by commas
 *   -, Sword, -, -, S, -, 1, 10, Melee                              ← one item per line ("-" = every faction)
 *   keywords,
 *   keywords, Description
 *   Melee, Can only be used in close combat
 *
 * "Costs" is the one column every list needs. The item's name is the "Name" column, or the first own column.
 * A cell with a comma goes in double quotes; several keywords in one cell are separated by ";".
 */

export const PriceItemSchema = z
  .object({
    id: z.string(),
    faction: z.string().max(60).nullable(),
    name: z.string().min(1).max(80),
    cost: z.number().int().min(0).max(1_000_000),
    values: z.record(z.string(), z.string().max(200)),
    keywords: z.array(z.string().max(60)).max(20),
  })
  .strict();

export const PriceListSchema = z
  .object({
    columns: z.array(z.string().min(1).max(40)).min(1).max(30),
    items: z.array(PriceItemSchema).max(500),
    keywords: z.array(z.object({ name: z.string().min(1).max(60), description: z.string().max(500) }).strict()).max(300),
  })
  .strict();

export type PriceItem = z.infer<typeof PriceItemSchema>;
export type PriceList = z.infer<typeof PriceListSchema>;

/** Standard columns, or own ones with or without a faction column and a keyword section. */
export type PriceListStyle = { kind: "standard" } | { kind: "custom"; factions: boolean; keywords: boolean };

const STANDARD = ["Fraction", "Name", "SR", "LR", "Str", "AP", "L", "Costs", "Traits/Keywords"];

/** The file the host downloads: header, the sample "Sword" in the first row, and the keyword section. */
export function priceListTemplate(style: PriceListStyle): string {
  const custom = style.kind === "custom";
  const factions = !custom || style.factions;
  const keywords = !custom || style.keywords;
  const columns = custom ? [...(factions ? ["Fraction"] : []), "Custom field 1", "Costs", ...(keywords ? ["Traits/Keywords"] : [])] : STANDARD;
  const sample: Record<string, string> = { Fraction: "-", Name: "Sword", "Custom field 1": "Sword", SR: "-", LR: "-", Str: "S", AP: "-", L: "1", Costs: "10", "Traits/Keywords": "Melee" };
  const lines = ["Materials:", columns.join(", "), columns.map((c) => sample[c] ?? "").join(", ")];
  if (keywords) lines.push("keywords,", "keywords, Description", "Melee, Can only be used in close combat");
  return lines.join("\n") + "\n";
}

const norm = (s: string) => s.trim().toLowerCase().replace(/[\s_-]+/g, " ");
const isCost = (c: string) => ["costs", "cost", "kosten", "preis", "price"].includes(norm(c));
const isFaction = (c: string) => ["fraction", "faction", "fraktion"].includes(norm(c));
const isKeywords = (c: string) => ["traits/keywords", "keywords", "traits", "traits / keywords"].includes(norm(c));
const isName = (c: string) => norm(c) === "name";

/** Splits one line at commas; double quotes keep commas ("a, b"), "" is a quote. */
function cells(line: string): string[] {
  const out: string[] = [];
  let cur = "";
  let quoted = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i]!;
    if (quoted) {
      if (ch === '"' && line[i + 1] === '"') {
        cur += '"';
        i++;
      } else if (ch === '"') quoted = false;
      else cur += ch;
    } else if (ch === '"' && cur.trim() === "") {
      quoted = true;
      cur = "";
    } else if (ch === ",") {
      out.push(cur.trim());
      cur = "";
    } else cur += ch;
  }
  out.push(cur.trim());
  return out;
}

const quote = (v: string) => (/[,"]/.test(v) ? `"${v.replace(/"/g, '""')}"` : v);

export type PriceListResult = { ok: true; list: PriceList } | { ok: false; errors: { line: number; message: string }[] };

/** Reads a filled-in price list; every mistake names its line. */
export function parsePriceList(text: string): PriceListResult {
  const errors: { line: number; message: string }[] = [];
  const raw = text.replace(/^\uFEFF/, "").split(/\r?\n/);
  let section: "none" | "materials" | "keywords" = "none";
  let columns: string[] | null = null;
  let keywordHeader = false;
  const items: PriceItem[] = [];
  const keywords: PriceList["keywords"] = [];
  let costAt = -1;
  let nameAt = -1;
  let factionAt = -1;
  let keywordsAt = -1;
  raw.forEach((rawLine, i) => {
    const n = i + 1;
    const line = rawLine.trim();
    if (!line || line.startsWith("#")) return;
    const row = cells(line);
    if (/^materials\s*:?$/i.test(line)) {
      section = "materials";
      return;
    }
    if (norm(row[0] ?? "") === "keywords" && row.slice(1).every((c) => c === "")) {
      section = "keywords";
      keywordHeader = false;
      return;
    }
    if (section === "keywords") {
      if (!keywordHeader) {
        keywordHeader = true;
        return;
      }
      const [name, ...rest] = row;
      if (name) keywords.push({ name: name.slice(0, 60), description: rest.join(", ").slice(0, 500) });
      return;
    }
    if (section === "none") section = "materials";
    if (!columns) {
      columns = row.map((c) => c.slice(0, 40));
      costAt = columns.findIndex(isCost);
      factionAt = columns.findIndex(isFaction);
      keywordsAt = columns.findIndex(isKeywords);
      nameAt = columns.findIndex(isName);
      if (nameAt < 0) nameAt = columns.findIndex((_, k) => k !== costAt && k !== factionAt && k !== keywordsAt);
      if (costAt < 0) errors.push({ line: n, message: 'The header needs a "Costs" column' });
      if (nameAt < 0) errors.push({ line: n, message: "The header needs a column for the item's name" });
      if (columns.some((c) => !c)) errors.push({ line: n, message: "Every column needs a name" });
      return;
    }
    if (costAt < 0 || nameAt < 0) return;
    const name = (row[nameAt] ?? "").slice(0, 80);
    const costText = (row[costAt] ?? "").trim();
    if (!name) {
      errors.push({ line: n, message: "This row has no name" });
      return;
    }
    if (!/^\d+$/.test(costText) || Number(costText) > 1_000_000) {
      errors.push({ line: n, message: `"${costText}" is not a cost (a whole number of at least 0)` });
      return;
    }
    const faction = factionAt >= 0 ? (row[factionAt] ?? "").trim() : "";
    const values: Record<string, string> = {};
    columns.forEach((c, k) => {
      if (k !== nameAt && k !== costAt && k !== factionAt && k !== keywordsAt && row[k]) values[c] = row[k]!.slice(0, 200);
    });
    items.push({
      id: `i${items.length + 1}`,
      faction: faction && faction !== "-" ? faction.slice(0, 60) : null,
      name,
      cost: Number(costText),
      values,
      keywords: keywordsAt >= 0 ? (row[keywordsAt] ?? "").split(/[;|]/).map((k) => k.trim()).filter(Boolean).slice(0, 20) : [],
    });
  });
  if (!columns) errors.push({ line: raw.length, message: "The list has no header line" });
  if (errors.length > 0) return { ok: false, errors };
  const list = { columns: columns!, items, keywords };
  const checked = PriceListSchema.safeParse(list);
  if (!checked.success) return { ok: false, errors: [{ line: 1, message: checked.error.issues[0]?.message ?? "Invalid list" }] };
  return { ok: true, list: checked.data };
}

/** The list as a file again (for saving a configuration or changing it later). */
export function writePriceList(list: PriceList): string {
  const nameCol = list.columns.find(isName) ?? list.columns.find((c) => !isCost(c) && !isFaction(c) && !isKeywords(c))!;
  const lines = ["Materials:", list.columns.map(quote).join(", ")];
  for (const item of list.items) {
    lines.push(
      list.columns
        .map((c) => (c === nameCol ? item.name : isCost(c) ? String(item.cost) : isFaction(c) ? (item.faction ?? "-") : isKeywords(c) ? item.keywords.join("; ") : (item.values[c] ?? "")))
        .map(quote)
        .join(", "),
    );
  }
  if (list.keywords.length > 0 || list.columns.some(isKeywords)) {
    lines.push("keywords,", "keywords, Description");
    for (const k of list.keywords) lines.push(`${quote(k.name)}, ${quote(k.description)}`);
  }
  return lines.join("\n") + "\n";
}

/** The items a faction may buy: those without faction and those naming the faction (by id or any of its names). */
export function itemsForFaction(list: PriceList, faction: { id: string; names: string[] }): PriceItem[] {
  const own = new Set([faction.id, ...faction.names].map((x) => x.trim().toLowerCase()));
  return list.items.filter((i) => i.faction === null || own.has(i.faction.trim().toLowerCase()));
}
