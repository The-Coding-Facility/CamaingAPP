# Stage 11 (v0.11.0) — Burning Worlds

## Intent

A third game mode for gang campaigns in a burning industrial wasteland (the owner plays it with a skirmish game about
rival gangs; no name, faction, place or term of that game appears anywhere). It is deliberately lean.

The owner's requirements, verbatim in substance:

- **No diplomacy.**
- **Only one resource: Credits.**
- **No building extensions, only buildings. One building per field.**
- **Nothing like villages** (claiming a field creates no settlement).
- **Faction abilities are placeholders**; the owner writes them later.

Answers to the four questions:

- Map: **hex fields as territories** (like Crowns and Blades).
- Research: **yes, paid with Credits** — a small tree that unlocks buildings and hideout levels.
- Base: **a hideout with upgrade levels** (paid with Credits).
- Further systems: **random events, start missions, weather.** Not wanted: merchants after battles, market,
  diplomacy. Edicts were not offered and are left out.

Everything else was left to the builder (as for 0.10.0).

## Goals

1. The engine runs a mode whose only resource is `gold` (shown as Credits). Food, population, prestige and research
   points become optional resources: a mode that does not list them never produces, consumes, shows or stores them.
2. The engine runs a mode without a `settlement` building: claiming only takes the field.
3. Research can be paid in another resource (`rules.research.currency`, Burning Worlds: `gold`).
4. Switches in the mode files: diplomacy off (`diplomacy.yaml: enabled: false`), merchants off
   (`merchants.yaml: enabled: false`). Empty edicts, abilities, operations and an untradable economy hide their pages.
5. The mode folder `modes/burning-worlds/` with all 20 files, neutral names only.
6. The screens hide everything a mode does not have (pages, resources, population, prestige, research points).

## Non-goals

- No balance pass (all numbers `# TEMPORARY`).
- No new map type; no change to Crowns and Blades or Starfall data or behaviour.

## Anti-goals

- A name, gang, place or term from the source game (checked by the repo-wide denylist).
- Leftover screens for systems the mode does not have (an empty Diplomacy page, a "0 food" line, a population row).

## Design of Burning Worlds (builder's calls)

- **Map:** hex, 40 territories by default; terrain: slag plains, ruined habs, ash dunes, burning refinery, toxic sump,
  collapsed tunnels (slow), scrap heaps, ruins (ids `ruins`), lava channels (`river`, impassable) with slag bridges
  (`ford`). Every passable type has **1 slot, 0 bonus slots**.
- **Hideout** (capital, uses the field's only slot): Hideout → Fortified hideout → Stronghold, each with Credits per
  round (new capital-level key `goldPerRound`) and a higher credit cap; upgrades unlocked by research.
- **Buildings** (no extensions, one per field): scrap yard, dive bar, water purifier, betting office, smelter (income);
  lookout (sight), barricades (defence), tunnel access (moves starting there 1 AP cheaper), fighting pit (recruiting,
  +2 infantry), garage (+1 vehicle), beast pen (+1 monster). Five are available from the start, the rest come from
  research.
- **Research** (Credits): three small tiers gated by hideout level.
- **Factions:** Gang 1 – Gang 8 (de: Bande 1 – 8), each with one placeholder ability without effect.
- **Fighters** cost their points in Credits (as before); no population.
- **Seasons:** four "burn cycles" without effect. **Weather:** clear, ash rain, acid fog, firestorm, tremor.
- **Events:** raids, scavenged caches, fires, collapses, unrest; catastrophes for the host. **Missions:** rewards in
  Credits only.
- **No:** diplomacy, merchants, market, edicts, abilities, operations, food ships, morale, wagon start.

## Approaches considered

1. **Hide unused resources in the client only** — cheap, but the engine would still grow, feed and pay prestige
   behind the scenes; numbers would leak into logs and scores. Rejected.
2. **Optional resources in the engine, switches in the data, screens follow the data** — chosen. One rule: what a
   mode does not list does not exist for it.
3. **A separate "lean" engine path** — duplicates the round logic. Rejected.
