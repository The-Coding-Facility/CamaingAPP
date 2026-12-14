# Stage 10 (v0.10.0) — Wagon start, leftovers and the Starfall mode — Design

Owner's request (2026-12-14): the next version brings three things in one update — the **wagon start** for
Crowns and Blades, the **small leftover points** of earlier versions, and a **new mode "Starfall"** for
far-future tabletop campaigns (owner's reference: a 40k-style campaign, conquering planets as in *Empire at War*).
The owner answered the supply question (ships as own tokens *and* ships carried by armies; automatic supply
except in enemy land) and then handed every further decision to the builder ("Mache alles so wie du denkst").
Every call below that the owner did not make is the builder's and is marked *(builder)*.

## 1. Intent

- Crowns and Blades gets its second start variant, announced in the wizard since 0.1.
- The rough edges collected in the rulings of 0.1–0.9 are smoothed before the first real campaigns.
- War-Forge gets its second mode: a galaxy of planets connected by routes. Players recruit armies, supply them
  with food ships when they stand in enemy land, fight a battle (played on the table, result entered as today)
  whenever they reach a hostile planet, and develop their own planets with buildings, operations, fortifications
  and spy networks.

## 2. Goals, non-goals, anti-goals

Goals
- Wagon start works for every mode that has a capital (Starfall calls it a colony ship).
- Starfall is playable end to end in Test mode, Pass & Play and on a server, in both languages and both looks.
- The engine stays one engine: Starfall is data plus a few generic, data-driven capabilities that Crowns and
  Blades simply does not use.
- Saves and running campaigns of 0.9.0 keep working.

Non-goals
- Space combat or warships; ships only carry food. *(builder — the tabletop games are ground battles)*
- Several theatres per planet: one planet = one field (owner).
- Balance: all Starfall numbers are `# TEMPORARY`.

Anti-goals
- No protected names, symbols or logos anywhere (owner): no "Warhammer", no faction or unit names from the
  published game, no "Space Marine", "Adeptus", "Forge World", "Imperium of Man", no "Warp". Factions use
  neutral names in the style of Crowns and Blades ("Imperium 1", "Xenos 1" …).
- Crowns and Blades must not change for players except where this design says so.

## 3. Wagon start (Crowns and Blades, generic)

- Wizard: start variant *Wagon* becomes selectable (text "Wagon (+50 % gold)" / "Planwagen (+50 % Gold)").
- Data: `rules.yaml → start.wagon { goldBonusPct: 50, settleRounds: 2, foundPrestige: 10 }` *(T)*; the
  shown name of the wagon comes from `labels.yaml → wagon` (Crowns and Blades "Wagon/Planwagen",
  Starfall "Colony ship/Kolonieschiff").
- Start: every realm gets a **wagon force** (a force with `kind: "wagon"`, no soldiers) on its spawn field. The
  spawn field is not claimed. Starting gold +50 %. Start forces (if a mode has any) stand with the wagon.
- Rounds 1 … `settleRounds`: the wagon moves like a force (same AP rules) but may not enter a field with
  foreign forces or another realm's land (`WAGON_BLOCKED`).
- "Found capital here" (command `foundCapital { forceId }`, 0 AP) on a passable, claimable field nobody owns:
  the capital is built at its first level, the field is claimed, control 100, +`foundPrestige` prestige, the
  wagon disappears, event `capitalFounded`.
- At the end of round `settleRounds` an unfounded wagon founds automatically where it stands, else on the
  nearest allowed field (event says where).
- Before founding: no capital income (food, prestige, research), no recruiting at the capital, nothing to build;
  population and stocks exist. Every engine path that needs a capital must cope with none.
- The capital's start level becomes data: the first level in `buildings.capital.levels` (was a fixed id).
- Client: wagon drawn with the cart sign; field sheet shows "Found capital here" and "founds itself in N rounds".

## 4. Leftover points (from the rulings of 0.1–0.9)

Done in this version:
1. Ideas & bugs button also inside a campaign (top bar), not only on the main menu.
2. Rate limit on feedback messages (10 per hour per user) *(builder)*.
3. Rate limit on invite-code lookups (30 per 10 minutes per user) *(builder)*.
4. WebSocket upgrade requests on other paths are closed (404) instead of left open.
5. `warforge reset-password` and the installer pass passwords to the CLI on stdin, not as arguments.
6. `update.sh` re-renders the systemd units and the `warforge` command from the new package.
7. End-to-end tests run in CI (own job, Chrome on the runner).
8. Neutral field battles: forces that already stood on the field defend; only if all arrived together does the
   smaller side defend; a defender that marched in and wins keeps the field.
9. Neutral field battles: allied realms that arrive together never end up on opposite sides.
10. Recruit form shorter on phones: the two "add equipment / skill" forms open on a button.
11. The move cost preview knows free moves from Rally (and other `extraMove` effects).
12. Capital research is reduced by disease and blocked fields like buildings.
13. Turning on the inactive host while everyone is already ready advances the round at once.
14. Appointment reminders also reach the host.
15. AnimatedNumber does not jump back when the value changes mid-count.
16. The roadmap editor accepts an empty target text.
17. The host's Diplomacy page lists embassies.
18. Decree errors `ALREADY` and `NOT_ACTIVE` get their own texts on the Edicts page.

Kept as they are (rulings): spectators see army positions but not rosters (by design); default content deleted
by admins on servers first set up with 0.5.0 cannot be told apart from never-seeded entries (no data to fix it).

## 5. Starfall — what players meet

### 5.1 The galaxy map

- A star map: planets (circles, coloured by planet type, ringed in the owner's colour) joined by **routes**
  (lines). Forces move only along routes, one planet per step, with the usual AP costs.
- The host picks the planet count (8–120, default 30), extra routes (0–15), ancient ruins on/off and neutral
  garrisons on/off in the wizard; the map key works as for hex maps.
- Fog of war counts in jumps along routes.
- Labels: "Planet K-251" instead of "Field 3,4"; everything else (sheet, cards, hammer, flags) as on the atlas.

### 5.2 Planet types (terrain)

| id | Name (en / de) | Slots | Special *(all T)* |
|---|---|---|---|
| agri_world | Agri world / Agrarwelt | 3 | food +50 % |
| industrial_world | Industrial world / Industriewelt | 3 | industry +50 % |
| hive_world | Hive world / Makropolwelt | 4 | population cap +20; credits +25 % |
| desert_world | Desert world / Wüstenwelt | 2 | — |
| ice_world | Ice world / Eiswelt | 2 | build time +1 |
| jungle_world | Death jungle / Todesdschungel | 2 | defender +1 tactical advantage; slow if not yours |
| ocean_world | Ocean world / Ozeanwelt | 2 | food +25 % |
| ruin_world | Ruin world / Ruinenwelt | 1 | operation "Excavation" possible |
| gas_giant | Gas giant / Gasriese | 0 | passable, not claimable (transit) |

Start planets are industrial or agri worlds *(builder)*.

### 5.3 Resources

Credits (`gold`), Food, Industry (new), Research, Prestige, Population, plus a faction resource. Credits come
from population (per head, as in Crowns and Blades) and trade; Industry from industry complexes and pays for
buildings, fortifications and food ships; recruiting costs credits = army points (as today).

### 5.4 Buildings (owner's list plus builder additions)

| Building | Effect *(T)* | Extensions |
|---|---|---|
| Capital: Command Bastion → Planetary Citadel → Sector Palace (levels) | pop cap, research, recruiting | — |
| Agri complex | +food per round | Hydroponics, Orbital greenhouses, Protein works |
| Industry complex | +industry per round | Smelters, Assembly lines, Orbital foundry |
| Spaceport | movement (follow-up jumps between spaceports cost 1 AP) and builds food ships | Cargo docks (+cargo), Navigation beacon (+1 vision), Orbital shipyard (ships cheaper) |
| Research station | +research per round | Archive, Sensor array (vision), Xeno lab |
| Relic shrine | **+2 morale** | Pilgrim halls (+prestige), Reliquary (+1 morale) |
| Garrison *(builder)* | recruiting site, unit limits | Barracks, Vehicle depot, Airfield |
| Trade station *(builder)* | +credits, market | Customs, Exchange |
| Fortification *(no slot)* | defender +1 tactical advantage on this planet | Shield generator, Gun batteries, Bunker lines (+1 each) |
| Spy network *(no slot)* | vision 2 jumps around the planet | Listening post (+1 jump), Agents (reveals armies' orders) |
| Embassy | as in Crowns and Blades | as in Crowns and Blades |

Building cards, signs and the hammer work as in 0.9.0 (new signs: planet, rocket, shield, antenna, dome …).

### 5.5 Actions on own planets

- **Recruit** at the capital and at garrisons (existing recruit form; Starfall unit types).
- **Build a fortification** and **set up a spy network**: buildings without slots (above).
- **Operations** (new): started on an own planet, cost AP and resources, run a few rounds, then pay out; one at
  a time per planet *(builder)*:

| Operation | Rounds | Cost *(T)* | Result *(T)* |
|---|---|---|---|
| Prospecting | 2 | 1 AP, 100 credits | +1 building slot on this planet (once per planet) |
| Recruitment drive | 1 | 1 AP, 50 credits | +5 population |
| Relic hunt | 3 | 1 AP, 150 credits | 50 %: +3 morale (relic found), else +30 research |
| Purge | 1 | 1 AP | removes plague and unrest on this planet |
| Excavation (ruin worlds) | 3 | 2 AP, 100 credits | +80 research, 20 %: an ancient item for the armory |
| Propaganda broadcast | 1 | 1 AP, 50 credits | +1 morale, +5 prestige |
| Orbital survey | 1 | 1 AP | reveals all planets within 3 jumps for 2 rounds |

### 5.6 Armies, food ships and supply (owner's A + B + C)

- Armies are fed automatically from the realm while they stand on own, allied or unclaimed planets.
- On a planet owned by a hostile realm they eat from **food ships**: per round they need their population cost ×
  food per population; ships carry `capacity` food each (50 *(T)*).
- **Build food ships** at an own spaceport (cost industry + credits *(T)*); they appear next round as a convoy on
  that planet, loaded.
- A convoy moves like a force (AP). On a planet with an own army the player can **hand ships to the army**
  (B) and back; ships carried by an army travel with it.
- Ships on supplied planets are refilled from the realm's food at round end.
- A convoy alone on a planet with hostile soldiers at round end is **intercepted** (lost). Ships with an army
  that is destroyed are lost with it.
- An army in enemy land without food **shrinks**: every unit loses 10 % of its models (at least 1) per round
  *(T)*, event "starving".
- Convoys and wagons never start battles and never fight.

### 5.7 Morale (builder's choice A)

- Realm value shown next to prestige: relic shrines and reliquaries (+2 / +1 each) plus the battle record
  (+2 per won battle, −1 per lost one, kept between −10 and +10) *(T)*.
- In a battle, the side with more morale gets +1 tactical advantage per full 5 points of difference *(T)*
  (shown in the battle window with the other perks).

### 5.8 Everything else

Factions (neutral names, traits *(T)*), research tree (three tiers unlocking the buildings above), abilities,
interventions and decrees, random events, merchants ("free traders"), diplomacy and treaties, start missions,
seasons (four "cycles" without season effects), weather ("ion storms" …) — all as data in `modes/starfall/`,
built on the existing systems. Default look: Sci-Fi.

## 6. Engine capabilities added (data-driven, unused by Crowns and Blades unless stated)

1. **Map topology** (`mapgen.yaml → topology: hex | routes`): routes maps keep `q,r` only for drawing; the state
   holds `routes: [FieldId, FieldId][]`; one module answers "neighbours" and "distance" (hex distance or jumps)
   for movement, control, vision, battles, retreats, events and abilities.
2. **Map weights per mode**: up to nine terrain weights, by position in `mapgen.yaml` (map keys of Crowns and
   Blades stay valid).
3. **Wagon start** (section 3), **capital start level** from data.
4. **Building effects**: `road` (field counts as road), `vision` (range), `tacticalDefense` (defender advantage
   on that field), `morale`, `shipyard`, `cargoBonus`; terrain `outputBonusPct`, `populationCapBonus`.
5. **Operations** (`operations.yaml`, empty for Crowns and Blades).
6. **Supply ships and cut-off supply** (`units.yaml → foodShips`, absent for Crowns and Blades).
7. **Morale** (`rules.yaml → morale`, absent for Crowns and Blades).
8. Mode data format 8, game state version 8 (forces get `kind`, `ships`, `cargo`; players `moraleRecord`;
   state `routes`, `operations`).

## 7. Approaches considered

- *Starfall map as a plain hex map (every hex a planet)*: cheapest, but it is not the owner's reference (planets
  on routes) and makes "one step = one jump" meaningless. Rejected.
- *A separate engine or app for Starfall*: duplicates everything. Rejected.
- **Chosen:** one engine with a routes topology and a handful of data-driven capabilities; the hex map drawing
  gets a star-map variant in the same component (pan, zoom, selection, markers shared).
- Food ships as soldiers of a special type: would mix them into battles and limits. Rejected; ships are a count
  and a cargo on forces.

## 8. Constraints

- Code, data, docs in English; UI English and complete German; neutral names only; `# TEMPORARY` on undecided
  values; mobile first; entry chunk below 500 kB (mode data stays in the lazy chunk).
- No new runtime dependencies.

## 9. Left to the builder

Exact numbers, research tree layout, faction traits, event texts, glyph drawings, map generation details
(minimum spacing, crossing-free routes), which existing Crowns and Blades features Starfall switches off.
