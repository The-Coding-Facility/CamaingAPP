# War-Forge

Campaign manager for tabletop wargames: hex map, economy, armies and rounds around the battles you play on the table.

- Game modes: **Crowns and Blades** (fantasy, hex map) in `modes/crowns-and-blades/` and **Starfall** (far future, a galaxy of planets joined by routes) in `modes/starfall/` — editable YAML files
- Clients: browser (phone first), Android app, Windows app, plus an offline **Test mode** (pass & play on one device)
- Server: self-hosted on Ubuntu — see the [server setup guide](docs/guides/server-setup.md) ([PDF](docs/guides/server-setup.pdf))
- Game values: where every number lives and how to change it — see the [editing guide](docs/guides/editing-modes.md) ([PDF](docs/guides/editing-modes.pdf))
- Two looks per player: **Fantasy** (book with page turns) and **Sci-Fi** (HUD); the host can force one per campaign
- English and German

## What is in version 0.13.0

| Version | Contents |
|---|---|
| 0.1.0 — Foundation | accounts and profiles, campaigns with invite codes, hex map with fog of war, movement, control and claiming, rounds, seasons and weather, Test mode, installers |
| 0.2.0 — Economy | population and growth, food and hunger, buildings and extensions with build times, workers and staffing switches, production per round and harvests, capital upgrades, research tree with branches, world market with moving prices; Economy, Research and Market tabs; host sees every realm |
| 0.3.0 — Military | armies with characters and units (points, models, equipment, skills, wounds), recruitment at the capital and outposts, merge and split, supply with bonuses, battles from marches with an intermission, retreat, result reports, server or manual dice (host can lock manual entry), injuries, rewards and plunder, take over or plunder of enemy fields, merchants, tactical advantage, faction traits; Armies tab and battle window; host edits armies |
| 0.4.0 — Realm & host tools | realms start without an army and with 400 research points; edicts (interventions, faction rituals, decrees with upkeep), disease and quarantine, random events and catastrophes, diplomacy (offers that travel a round, non-aggression pact, trade agreement with deliveries and swaps, peace treaty, alliance with shared vision and passage, blood pact, teams), quests, direct messages, proclamations and prayers, calendar with counter-proposals and battles to schedule, events and a filterable chronicle with an economy chart, notifications, e-mail for new rounds, battles and appointment reminders, inactive host, victory (annihilation, domination, round limit, host decision) with spectators; host tools for resources, announcements, catastrophes, removing players and live settings |
| 0.5.0 — Shell & polish | Field Manual (searchable handbook, roadmap pin board and timeline, update notes); Command for admins (users: ban, unban, log out; campaigns: open, archive, delete; ideas & bugs; Field Manual and tutorial editor; version text, welcome message, announcements, mode WIP flags and mode file errors); feedback button; announcements; friends and campaign invitations; welcome message after registering; tips on every page (first time, always or off); Pass & Play in Test mode with a hand-over screen and optional PINs; synthesized sound effects; battle mode keeps the screen on; round banner, counting numbers and rolling dice; faster first start on phones (screens, game texts, German and the offline engine load on demand); complete German |
| 0.6.0 — Abilities | campaign menu in five groups (Situation, Map, Army, Realm, Court) plus the campaign gear, each with its own row of pages; research path: Art of War, Economic Miracle and Union Power are one final choice, the Foundations stay open to everyone; abilities as real rules (Forced March, Spread Rumors, Ceasefire, Last Will, Spy Network, Supply Diversion, buying iron, sale goods and prestige with research points, and more) on their own Abilities page; start missions: each player secretly picks one of several missions, the host sees the choices and decides the result; the Fantasy atlas as an old parchment map (paper grain, stains, folds, worn edges, ink outlines, compass rose); a small terrain icon in the middle of every field that has been seen, in both looks; default handbook entries and notes merge into existing servers |
| 0.7.0 — Embassies | with advanced diplomacy: open negotiations with a realm, build an embassy on one of its fields, add treaty extensions (trade agreement, peace treaty, alliance, blood pact) and a spy network; treaties need the matching embassy extension; realms can expel embassies; embassies show as flags on the atlas and bind one population as envoys; Diplomatic Ambition builds them at once |
| 0.8.0 — Border control | unclaimed fields next to your land gain 25 % control per round without troops (a force on them adds 25 %), explained in the field sheet with share, gain per round and rounds left; 5 gold per head of population and +1 prestige from the capital each round; research entries with kind icons and an “i” with purpose, costs and effects; the Fantasy map group is called Atlas; guide to editing the game files (docs/guides/editing-modes.pdf) |
| 0.9.0 — Building cards | the field sheet shows every building of a field as a card with its sign in a hexagon — red when inactive, a hammer and the rounds left while it is built; tapping a card turns it to its extension slots (each with its own sign) and what every extension does, one card at a time; fields being built on show the hammer and rounds on the atlas; the capital gives 25 food per round; new decree Close Borders (1 AP and 1 prestige once, no population growth from the next round, lifting takes a round); decrees can have a one-time cost and a delay; Tax reform pays its extra gold |
| 0.10.0 — Starfall | second game mode Starfall: a galaxy of planets joined by routes (planet = field, armies jump along routes, star map), planet types, agri and industry complexes, spaceports (food ships), research stations, relic shrines, fortifications, spy networks and garrisons; operations on own planets (survey, prospecting, relic hunt, excavation, terraforming …); food ships that feed armies in hostile realms; morale from battles and shrines as tactical advantage; wagon start for both modes (no capital at first, +50 % gold, found it yourself or it founds itself after round 2); on neutral fields the force already there defends; ideas & bugs inside a campaign; shorter recruit form; free steps shown as 0 AP; embassies listed for the host; server: rate limits for ideas & bugs and invite codes, WebSocket only on its path, passwords via standard input, updates refresh the service files; end-to-end tests in CI |
| 0.10.1 — Planets | Starfall planets drawn as small 3D worlds (light and shadow, continents, ice caps, bands and a ring on gas giants; look per planet type in `terrain.yaml`); no roads in Starfall — no road text on planets, no fast lanes; a spaceport makes jumps that start on its planet 1 AP cheaper (at least 1); building cards explain food ships, morale, defence and the spaceport in words |
| 0.11.0 — Burning Worlds | third game mode Burning Worlds for gang campaigns (`modes/burning-worlds/`): Credits as the only resource, one building per territory without extensions, no settlements (taking a territory builds nothing), a hideout with three levels that earn Credits each round (`goldPerRound`), research paid with Credits (`rules.research.currency`), two starting territories next to the hideout (`rules.start.territory`), placeholder gang abilities, random events, catastrophes, weather and start missions; diplomacy and merchants switched off in their files (`enabled: false`); every mode shows only the pages and resources it has; no hex-map start is boxed in any more; mode lists follow `order` in `mode.yaml` |
| 0.12.0 — Own factions | mode versions (older versions stay selectable: `modes/<mode>/versions/<version>/`, Burning Worlds v0.1.1 and v0.1.0); build buildings, extensions and the capital upgrade from the field window, with an “i” per terrain; purchase approval by the host or a deputy before Ready; a price list per campaign (template to download, fill in and upload; equipment costs added to soldiers; changes at the round change with a chat message); neutral armies and bases (world setting with a chance per round, battles at the table, no control and no income under them); Burning Worlds 0.1.1 with the Burned map (desert, dunes, round cities and ruins, desert share in the map key) and a faction configuration (factions with a placeholder type, saved together with the price list) |
| 0.13.0 — Faction types | Burning Worlds 0.2.0: 15 faction types (role, special resource, 4 abilities, 4 research entries paid with the special resource) and one ready faction of each instead of Gang 1–8; new ability effects the app applies (taxes per territory, +% Credits, faster building, action points, faster control, defence, plunder, special resource income, buying any faction's items); research entries with effects and their own currency; 6 rounds for every building and hideout upgrade; plunder paid as Credits; Your faction on the overview and the chosen faction's abilities on the join screen; Burning Worlds 0.1.1 no longer offered (0.1.0 stays) |

Campaigns saved by 0.1.0 to 0.12.0 open in 0.13.0: their game state and mode snapshot are upgraded on first load.

Values marked `# TEMPORARY` in the mode files are plausible placeholders until the rules are decided.

## Development

Needs Node 22 or newer.

```bash
npm install
npm run dev -w apps/client     # client on http://localhost:5173 (Test mode works without a server)
npm run dev -w apps/server     # API server on http://localhost:8080
npm run check                  # lint, type checks, all unit tests
npm run e2e                    # end-to-end tests in Chrome (builds client and server first)
```

Layout: `packages/engine` (rules, pure and deterministic), `packages/modes` (mode file loader and schemas),
`packages/shared` (API types), `apps/server`, `apps/client`, `apps/android`, `apps/desktop`, `installer/server`.

Design and plans: `docs/superpowers/specs/` and `docs/superpowers/plans/`.

## Releases

Pushing a tag `vX.Y.Z` builds the Android APK, the Windows installer and the server package and publishes them as a GitHub Release.
