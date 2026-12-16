---
title: "War-Forge — Editing Game Values"
subtitle: "Where every number of Crowns and Blades, Starfall and Burning Worlds lives, and how to change it (version 0.13.0)"
---

All rules, costs, texts and numbers of the game modes *Crowns and Blades*, *Starfall* and *Burning Worlds* are plain text files (YAML) — no programming needed. Every mode has its own folder with the same 20 files (Burning Worlds has one optional extra file, `faction-types.yaml`). This guide says where they are, how a change takes effect, and which file holds what; section 7 covers what is special about Starfall, section 8 Burning Worlds, section 9 what 0.12.0 added (mode versions, neutral armies, map variants, faction types) and section 10 the faction types and ability effects of 0.13.0.

# 1. Where the files are

| Where you play | Folder | When a change takes effect |
|---|---|---|
| **Your server** | `/opt/warforge/modes/<mode>/` | About one second after saving. Check with `sudo warforge validate-modes`. |
| **Windows app** (Test mode) | `Documents\War-Forge\modes\<mode>\` | After closing and reopening the app. |
| **The project** (GitHub) | `modes/<mode>/` | With the next version you build — the Android app, the browser preview and new installers use these. |

`<mode>` is `crowns-and-blades`, `starfall` or `burning-worlds`. An update adds the folder of a new mode; it never touches folders you edited. Older versions of a mode sit in `<mode>/versions/<version>/` (section 9); an update always replaces those with the shipped ones.
| Android app, browser preview | — | Cannot be edited; they use the files shipped with the version. |

**Who gets the change:** new campaigns. Running campaigns keep the values they were started with, so nobody's game changes in the middle of a war. (Only when an app update changes the file format do running campaigns switch to the current files once.)

**If a file has an error:** the server keeps using the last good version, `validate-modes` names the file and line (e.g. `rules.yaml:42`), and admins see it under *Command → Administration*. The Windows app uses the shipped files of that mode instead of your edited copy until the error is fixed.

**Start over:** on the server, copy a file back from `/opt/warforge/modes-default/<mode>/`. In the Windows app, delete the file — the shipped one is copied back on the next start. Updates never overwrite your edited files.

# 2. Editing safely

```text
economy:
  goldPerPopulation: 5 # TEMPORARY gold per head of population per round (0.8.0)
```

- **Indent with spaces**, never tabs, and keep the indentation of the line you change.
- Change the **value**, not the name before the colon. Ids such as `farm` or `f1_a` are used elsewhere — renaming them breaks links.
- Texts always come in both languages: `{ en: "Farm", de: "Hof" }`. Put a text in quotes when it contains `:`, `,`, `#` or `{`.
- `null` means "none" (no limit, no requirement). `true` / `false` switch things on and off.
- `# TEMPORARY` marks a first guess meant to be tuned. Delete the comment once you are happy with a value.
- After larger changes, raise `version` in `mode.yaml` (for example `"0.1.0"` → `"0.1.1"`), so hosts see that the mode data changed.

# 3. The values asked for most

| What | File → key | Now |
|---|---|---|
| Gold per head of population per round | `rules.yaml` → `economy.goldPerPopulation` | 5 |
| Prestige per round from the capital | `rules.yaml` → `economy.capitalPrestigePerRound` | 1 |
| Food per round from the capital | `rules.yaml` → `economy.capitalFoodPerRound` | 25 |
| Control per round on fields next to your land | `rules.yaml` → `control.borderPerRound` | 25 |
| Control per round from a force standing on a field | `rules.yaml` → `control.perRound` | 25 |
| Control needed to claim | `rules.yaml` → `control.claimAt` | 100 |
| Cost of claiming a field | `rules.yaml` → `claim.prestige`, `claim.ap` | 5, 1 |
| Prestige for land | `rules.yaml` → `prestige.perClaimedFields`, `prestige.gain` | every 5 fields +1 |
| Action points per round / maximum | `rules.yaml` → `ap.perRound`, `ap.max` | 3, 6 |
| Food each person eats per round | `rules.yaml` → `economy.foodPerPopulation` | 1 |
| Population growth | `rules.yaml` → `economy.growthEveryRounds` (`…Spring`) | every 2 rounds (spring 1) |
| Hunger | `rules.yaml` → `economy.starvation` | — |
| Starting gold (wizard default) | `rules.yaml` → `startingGold` | 500 |
| Starting resources (population, food, wood, stone, prestige, research points …) | `resources.yaml` → `<resource>.start` | e.g. research points 400 |
| Storage limits, market prices | `resources.yaml` → `max`, `market` | — |
| Market price movement | `rules.yaml` → `economy.market.stepPct`, `driftPct` | 2 %, 10 % |
| Capital levels (people, research, gold store, upgrade cost) | `buildings.yaml` → `capital.levels` | — |
| Building and extension costs, workers, effects, build time | `buildings.yaml` | — |
| Sign of a building or extension on the building cards | `buildings.yaml` → `icon` | e.g. farm `wheat` |
| Decrees: upkeep, one-time cost, delay | `edicts.yaml` → `decrees.<id>.upkeep`, `cost`, `delay` | Close Borders: 1 AP + 1 prestige once, delay 1/1 |
| Research costs and the "i" texts | `research.yaml` → `cost`, `text` | — |
| Start troops | `units.yaml` → `startForces` | none |
| Unit limits, recruitment time, population per unit | `units.yaml` | — |
| Wagon start: extra gold, round it founds itself, prestige | `rules.yaml` → `start.wagon` | +50 %, round 2, 10 |

# 4. File by file

| File | What it holds |
|---|---|
| `mode.yaml` | Name, version, default look (Fantasy/Sci-Fi), the "work in progress" badge. |
| `rules.yaml` | Core rules: action points, movement, control and claiming, prestige, victory score, seasons, vision, starting gold, the wagon start (`start.wagon`), morale (`morale`, Starfall), economy (food, growth, hunger, gold per head, capital prestige and food, market), numbers of the research abilities. |
| `resources.yaml` | Every resource: names, starting amount, storage limit, market price (start/min/max), sale-only goods. |
| `terrain.yaml` | Terrain types (in Starfall: planet types): map colour, building slots, passable, claimable, slow ground, battle advantage, build time, seasonal changes (rivers freezing), extra output (`outputBonusPct`) and population room (`populationCapBonus`). |
| `buildings.yaml` | Buildings and their extensions: cost, upkeep (workers, food), build time, effects, required research, the sign on the building cards (`icon`); the capital and its levels. |
| `research.yaml` | The research tree: chapters, the capital level each needs, groups, costs, what each entry unlocks, and the purpose sentence behind the "i". |
| `abilities.yaml` | Research abilities: name, text, prestige cost, cooldown, duration. Their numbers (e.g. Spy Network range) are in `rules.yaml` → `abilities`. |
| `units.yaml` | Unit types and limits, population per unit, recruitment time, army supply, food ships (`foodShips`, Starfall), start troops. |
| `battle.yaml` | Battles: table sizes, tactical advantage, retreat, reinforcements, rewards, plunder, injuries. |
| `factions.yaml` | Factions with their own resource and traits. |
| `diplomacy.yaml` | Treaties: what each allows, research needed, advanced-only, notice period; how long offers travel. |
| `edicts.yaml` | Interventions, rituals and decrees: cost, cooldown, effect, upkeep; for decrees also a one-time `cost` and a `delay` (rounds until it starts / until revoking ends it). |
| `events.yaml` | Random events and catastrophes: chance, weight, effects. |
| `missions.yaml` | Start missions: story, objective, reward, penalty, deadline. |
| `merchants.yaml` | Merchants after big battles: offer types and prices. |
| `seasons.yaml`, `weather.yaml` | Seasons and their texts; weather chances and effects on moves, battles and harvests. |
| `mapgen.yaml` | Map generator defaults for the campaign wizard (size, rivers, ruins, camps, terrain weights); `topology: routes` makes a galaxy instead of hexes. |
| `labels.yaml` | Terms a host may rename per campaign (wizard step 4), including `wagon` and `convoy` (food ships). |
| `operations.yaml` | Operations on own fields (Starfall): cost, rounds, planet types, research, once per field, result or chance. Empty in Crowns and Blades. |

Every file starts with a comment block that explains each key — read it before you change a value.

# 5. Examples

**Less gold per head** — in `rules.yaml`:

```text
  goldPerPopulation: 3
```

**Claiming without border control** (only with troops, as before 0.8.0):

```text
control: { perRound: 25, borderPerRound: 0, claimAt: 100 }
```

**A different sign for the farm** — in `buildings.yaml`, under `farm:`:

```text
  icon: field
```

Signs you can use: anvil, apple, arrow, atom, banner, bed, block, book, cart, chest, coin, column, cow, crown, drop,
eye, field, fire, flag, flask, gear, gem, hammer, helmet, herb, horse, hourglass, house, ingot, link, map, mill, moon,
mug, paper, pick, planet, potion, rail, road, rocket, satellite, saw, scroll, shield, skull, stairs, star, sword,
tower, tree, wall, wheat.
Any other name shows the first letter of the building's name.

**Close Borders without the wait, but with upkeep** — in `edicts.yaml`, under `close_borders:`:

```text
    delay: { on: 0, off: 0 }
    upkeep: { prestige: 1 }
```

`mods: { noGrowth: 1 }` is what stops the growth; any decree can use it.

**A cheaper farm** — in `buildings.yaml`, under `farm:`:

```text
  cost: { gold: 400, wood: 150 }
```

**Your own "i" text for the Farm** — in `research.yaml`, the line of `f1_a`:

```text
f1_a: { name: { en: "Farm", de: "Hof" }, cost: 100, unlocks: ["building:farm"],
        text: { en: "Feeds your people.", de: "Ernährt dein Volk." } }
```

(Keep it on one line in the file; it is wrapped here only for the page.)

# 6. Quick help

| Problem | Fix |
|---|---|
| Nothing changed | Running campaigns keep their values — start a new one. Windows app: restart it. |
| "validate-modes" shows an error | Open the file at the line shown; usually indentation, a missing quote or a missing language. |
| A building or research entry is gone | An id was renamed or a line deleted — restore the file (section 1). |
| You want the original value back | Compare with the shipped file in `modes-default` (server) or in the project on GitHub. |

# 7. Starfall

Starfall uses the same files as Crowns and Blades; a few keys only it switches on.

| What | File → key | Now |
|---|---|---|
| A galaxy instead of hexes | `mapgen.yaml` → `topology: routes`, `routes.minSpacing`, `routes.nearest` | routes, 2, 2 |
| Planets in a new campaign | `mapgen.yaml` → `defaults.hexCount` | 30 |
| Planet types and their weights | `terrain.yaml`, `mapgen.yaml` → `defaults.weights` | nine types |
| Extra output of a planet type | `terrain.yaml` → `outputBonusPct` | agricultural world +50 % food |
| Morale per won / lost battle, limits, advantage | `rules.yaml` → `morale` | +2 / −1, −10 … 10, every 5 → +1 |
| Food ships: food per ship, price, shrinking | `units.yaml` → `foodShips` | 50, 25 industry + 5 fuel, 10 % |
| Operations | `operations.yaml` | eight |
| Colony ship (wagon start) | `rules.yaml` → `start.wagon`, `labels.yaml` → `wagon` | +50 %, round 2 |
| How a planet type looks on the star map | `terrain.yaml` → `planet: { size, bands, ring, caps }` | gas giant: 1.35, bands, ring |

**Building effects only Starfall uses** (they work in any mode):

| Effect | What it does |
|---|---|
| `jumpDiscount: 1` | Moves that start on this field of yours cost this much less AP, never below 1 (the spaceport). Starfall has no roads. |
| `shipyard: true` | Food ships can be built here. |
| `cargoBonus: 25` | Every food ship of the realm carries this much more food. |
| `shipCostPct: -40` | Ships built on this field cost this % less. |
| `morale: 2` | Realm morale while the building stands. |
| `onePerField: true` | At most one of these on a field. |

**A cheaper relic hunt** — in `operations.yaml`, under `relic_hunt:`:

```text
  cost: { ap: 1, gold: 100 }
```

**A new operation** — copy an entry in `operations.yaml` and give it a new id:

```text
mining_survey:
  name: { en: Mining survey, de: Bergbauerkundung }
  text: { en: "+40 ore.", de: "+40 Erz." }
  icon: pick
  rounds: 1
  cost: { ap: 1, gold: 80 }
  terrain: [desert_world, ice_world]
  result: { resources: { ore: 40 } }
```

Results an operation can give: `resources`, `population`, `slots` (building slots on the field), `morale`, `cure: true`, `reveal: { range, rounds }`. With `chance: { pct, success, failure }` the result is rolled when it ends.

**Names:** Starfall uses neutral names only (Imperium 1, Xenos 1 …). Please keep it that way: the project checks every mode file for names of published games.

# 8. Burning Worlds

Burning Worlds (folder `modes/burning-worlds/`) is a lean mode for gang campaigns. It uses the same 20 files (since 0.12.0 plus the optional `faction-types.yaml`, section 9); what it leaves out is switched off in the files themselves.

| What | File → key | Now |
|---|---|---|
| Credits as the only resource | `resources.yaml` → only `gold` (named Credits) | one resource |
| Research paid with Credits | `rules.yaml` → `research.currency: gold` | Credits |
| Territories every gang starts with next to the hideout | `rules.yaml` → `start.territory` | 2 |
| Claiming a territory | `rules.yaml` → `claim: { prestige: 0, ap: 1 }` | 1 AP |
| One building per territory | `terrain.yaml` → `slots: 1`, `bonusSlots: 0` on every territory a gang can hold | 1 |
| The hideout and its levels | `buildings.yaml` → `capital.levels` (`goldPerRound`, `goldMax`, `cost`) | 50 / 100 / 175 Credits per round |
| Buildings | `buildings.yaml` (no `extensions`) | five from the start, nine through research; 6 rounds each (0.2.0) |
| Research | `research.yaml` (`cost` in Credits; unlocks `building:` and `capital:`) | three tiers |
| Factions and their abilities | `factions.yaml` (one per type) and `faction-types.yaml` (section 10) | 15 types |
| No diplomacy / no merchants | `diplomacy.yaml`, `merchants.yaml` → `enabled: false` | off |
| No edicts, abilities, operations | `edicts.yaml`, `abilities.yaml`, `operations.yaml` (empty) | none |
| Place in the mode list | `mode.yaml` → `order` | 3 |

**What a mode leaves out disappears from the app.** A resource that is not in `resources.yaml` is never produced, paid or shown (food, population, prestige, research points); a mode without `settlement` in `buildings.yaml` builds nothing when a field is taken; pages for diplomacy, edicts, abilities and the market only appear when the mode has them. This works in every mode.

**Change a faction's abilities** — edit its type in `faction-types.yaml` (all factions of that type change), or add an extra trait under the faction in `factions.yaml`:

```text
spire_wardens:
  name: { en: Spire Wardens, de: Turmwächter }
  type: spire_wardens
  traits:
    - { id: fast_recruits, text: { en: Recruiting takes 1 round less., de: Rekrutieren dauert 1 Runde weniger. }, effects: { recruitRoundsDelta: -1 } }
```

The effects the game applies are listed in section 10 and at the top of `faction-types.yaml`. A trait with `effects: {}` is only text.

**A new building** — copy an entry in `buildings.yaml`, give it a new id and, if it needs research, a node in `research.yaml` that unlocks it:

```text
chem_lab:
  name: { en: Chem lab, de: Chemielabor }
  icon: flask
  cost: { gold: 400 }
  buildTime: 2
  effect: { goldPerRound: 80 }
  requires: null # or the id of a research node that unlocks it
```

**Bring diplomacy back** — set `enabled: true` in `diplomacy.yaml` and copy the rest of the file from Crowns and Blades (the treaties). The same works for `merchants.yaml`.

# 9. New in 0.12.0

## Mode versions

From 0.12.0 on, an old version of a mode stays playable next to the new one. The newest version lives in the mode folder as before; every kept older version is a complete copy of the mode's files in `versions/<version>/`:

```text
modes/burning-worlds/                 ← newest version, 0.1.1
modes/burning-worlds/versions/0.1.0/  ← every file of version 0.1.0
```

**Make a new version and keep the old one:** copy every `.yaml` file of the mode into `versions/<current version>/` (the folder name must match the `version` in that copy's `mode.yaml`), then raise `version` in the mode folder's own `mode.yaml` and change values there. Hosts see the mode once in the wizard and pick the version in the list below it; a campaign keeps its version for good. Archived versions are not meant for editing: on the server an update always replaces `versions/` with the shipped folders.

## Neutral armies and bases (`battle.yaml` → `neutrals`)

Only used when a host switches neutral armies on in the wizard (with a chance per round).

| Key | Meaning | Now |
|---|---|---|
| `armyPoints` / `basePoints` | points of a neutral army / a base in a battle | 300 / 600 (Starfall 400 / 750) |
| `armyPlunder` / `basePlunder` | plunder for beating it | 30 / 80 (Burning Worlds 80 / 200, Starfall 40 / 90) |
| `fieldsPerBase` | one base per this many fields (at least one) | 30 |
| `armiesPerBase` | armies a base can have out at the same time | 2 |

Without the `neutrals` line a mode uses the values of Crowns and Blades.

## Map variants (`mapgen.yaml` → `variants`)

A map variant replaces the standard map when a host picks it in the wizard. Burning Worlds has one, **Burned**:

```text
variants:
  burned:
    name: { en: Burned, de: Burned }
    open:                                  # the land that fills the map
      name: { en: Desert, de: Wüste }
      terrains: { desert: 3, dune: 1 }     # weights: 3 desert for every dune
    clusters:                              # round groups with open land between them
      name: { en: City, de: Stadt }
      terrains: { city: 3, ruins: 1 }
      maxRadius: 2                         # 0 = single fields, 1 = with one ring, 2 = two rings
    openPct: 70                            # the wizard's default desert share (steps of 5 %)
```

The terrains themselves are in `terrain.yaml`: `desert` (open), `dune` (`slowIfNotOwned: true`), `city` (`outputBonusPct: { gold: 25 }`) and the existing `ruins` (+1 for the defender). A variant has no rivers and ignores the ruins switch. A mode can have up to three variants.

## Faction types (`faction-types.yaml`, Burning Worlds)

Hosts create factions in the wizard (a name and a faction type each); they replace the mode's own factions in that campaign. A faction type gives its factions (0.13.0: Burning Worlds has 15 types, section 10):

```text
spire_wardens:
  name: { en: Spire Wardens, de: Turmwächter }
  resource:                       # the faction's own resource
    name: { en: Special resource, de: Sonderressource }
  research:                       # exactly 4, only for that faction
    - name: { en: Type research 1, de: Typ-Forschung 1 }
      cost: 150
  abilities:                      # exactly 4, effects as in factions.yaml
    - name: { en: Type ability 1, de: Typ-Fähigkeit 1 }
      text: { en: "…", de: "…" }
      effects: {}
```

A new faction type is a new block with its own id; it appears in the wizard's type list. The research entries become the faction's own group in the first research tier. Any research group can be limited to factions with `factions: [faction_id]` in `research.yaml`.

## Price lists

Price lists are not part of the mode files: hosts download a template in the campaign wizard, fill it in and upload it. The first line names the columns (`Fraction`, `Name`, `Costs`, `Traits/Keywords` and any own columns), the first item row is the example “Sword”, and an optional keyword section explains the keywords. *Save configuration* (Burning Worlds) writes the created factions and the price list into one file that a later campaign can load.

# 10. New in 0.13.0: faction types and ability effects

## Factions of a type (`factions.yaml`)

Burning Worlds 0.2.0 ships one faction per faction type. A faction names its type and the app fills in the rest:

```text
spire_wardens:
  name: { en: Spire Wardens, de: Turmwächter }
  type: spire_wardens        # from faction-types.yaml
```

The faction gets the type's special resource (under the type's name for it), its four abilities, and its four research
entries as an own group in the first research tier, paid with the special resource. Extra `traits` written under a
faction come after the type's abilities. Created factions (wizard) replace these factions in their campaign.

## Ability effects (`effects`)

Abilities of a faction type, traits in `factions.yaml` and research entries use the same keys. An ability without
`effects` is a rule for the table; its text starts with "At the table:".

| Key | What the app does | Example |
|---|---|---|
| `creditsPct` | + % Credits from the hideout and buildings | `creditsPct: 10` |
| `creditsPerField` | Credits per own territory every round (taxes) | `creditsPerField: 10` |
| `buildRoundsDelta` | rounds for buildings and hideout upgrades (never below 1) | `buildRoundsDelta: -1` |
| `recruitRoundsDelta` | rounds until recruits are ready | `recruitRoundsDelta: -1` |
| `apPerRound` | extra action points every round | `apPerRound: 1` |
| `controlGainPct` | control on free territories builds up faster | `controlGainPct: 25` |
| `tacticalAdvantageAttack` / `tacticalAdvantageDefence` | tactical advantage when attacking / defending | `tacticalAdvantageDefence: 1` |
| `plunderPct` | + % plunder from won battles | `plunderPct: 25` |
| `factionResourcePerRound` / `factionResourcePerField` | special resource every round / per own territory | `factionResourcePerField: 1` |
| `factionResourcePerKill` / `factionResourcePerBattle` | special resource per enemy fighter taken out / per battle | `factionResourcePerKill: 2` |
| `anyFactionItems` | may buy every item of the price list | `anyFactionItems: true` |

## Research entries (`research.yaml`, `faction-types.yaml`)

A research entry can have `effects` (they count once it is researched) and `currency` (the resource that pays it, for
example `faction_resource`; without it research costs what `rules.yaml` → `research.currency` says).

## Other values of Burning Worlds 0.2.0

| What | Where | Now |
|---|---|---|
| Rounds per building | `buildings.yaml` → `buildTime` | 6 |
| Rounds per hideout upgrade | `rules.yaml` → `economy.capitalUpgradeTime` | 6 |
| Plunder paid as | `battle.yaml` → `plunderResource` | `gold` (Credits) |
| Cost of type research | `faction-types.yaml` → `research` → `cost` | 10, 20, 30, 40 of the special resource |

