# Stage 10 (v0.10.0) — Wagon start, leftovers and Starfall — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship 0.10.0 with the wagon start, the leftover fixes and the playable Starfall mode (planets on routes).

**Architecture:** One engine. New data-driven capabilities (routes topology, wagon start, building/terrain effects,
morale, operations, food ships) that Crowns and Blades leaves unused; Starfall is a new mode folder. The client map
gains a star-map variant inside `HexMap`; new UI pieces sit in the field sheet and armies page.

**Tech Stack:** TypeScript strict ESM, npm workspaces, Vitest, zod, React 19, Vite, i18next, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-14-stage-10-starfall-design.md`

## Global Constraints

- Code, data, docs English; UI English + complete German (`en-game.json`/`de-game.json` identical keys, written with `json.dumps(ensure_ascii=False, indent=2)` + "\n").
- Neutral names only: no "Warhammer", "Space Marine", "Adeptus", "Forge World", "Imperium of Man", "Warp" anywhere in `modes/starfall` or UI texts.
- Undecided values carry `# TEMPORARY`.
- Game state version 8, mode data format 8; 0.9.0 saves and Crowns and Blades map keys keep working.
- Crowns and Blades behaviour unchanged except the wagon start and the leftover fixes.
- Entry chunk < 500 kB; no new runtime dependencies.
- Full check `npm run check > /tmp/check.log 2>&1` green after every task.

## Review Focus

1. A 0.9.0 save (version 7, no `routes`, forces without `kind`) loads and plays a round unchanged.
2. A wagon realm reaches round 3 without a capital-dependent crash (economy, research, recruiting, abilities, victory, auto-host).
3. Routes map: nothing anywhere still uses hex adjacency (moves, control, vision, retreat, plague, neighbour targets, reinforcements).
4. Convoys and wagons never start or join battles; a convoy on a planet with hostile soldiers is lost, not fought.
5. Starfall planets are never named after hex coordinates in the UI ("Planet K-251", not "Field 3,4").

---

### Task 1: Routes topology and per-mode map weights (engine)

**Files:** Create `packages/engine/src/topology.ts`; modify `hex.ts` users (`control.ts`, `vision.ts`, `realm.ts`, `round.ts`, `battle.ts`, `battle-commands.ts`, `commands.ts`, `mapgen.ts`), `mapkey.ts`, `types.ts`, `project.ts`, `index.ts`, `packages/modes/src/schemas.ts`; client users of `TERRAIN_WEIGHT_KEYS`. Test: `packages/engine/test/topology.test.ts`.

**Interfaces — Produces:**
- `GameState.routes?: [FieldId, FieldId][]` (absent = hex map); `PlayerView.routes: [FieldId, FieldId][]` (routes whose both ends the viewer has explored; host: all).
- `adjacentIds(state: TopologyState, id: FieldId): FieldId[]`, `areAdjacent(state, a, b): boolean`, `fieldDistance(state, a, b): number` (hex distance, or jumps; unreachable = Infinity), `fieldsWithin(state, from, range): Set<FieldId>`, where `TopologyState = Pick<GameState, "fields" | "routes">`.
- `MapParams.weights: number[]` (9 slots, by position of `mapgen.defaults.weights` keys); `generateMap` returns `{ fields, spawns, routes? }`.
- Mapgen schema: `topology: "hex" | "routes"` (default hex), `weights` = record of ≤ 9 keys, optional `routes: { minSpacing: int ≥ 2, nearest: int ≥ 1 }`.

- [ ] Tests (`topology.test.ts`): hex state → `adjacentIds` = 6 hex neighbours present on the map; routes state → only route partners; `fieldDistance` counts jumps (A–B–C = 2, unconnected = Infinity); `fieldsWithin(…, 1)` includes self + partners; routes map generation: connected (BFS reaches all), no two routes cross, each planet has ≥ 1 route, same key → same map; Crowns and Blades key `MAP-…` from 0.9.0 decodes to the same fields as before (snapshot of terrain list of a fixed key).
- [ ] Run, watch fail; implement; replace every `neighbors`/`distance` use in the listed engine files with the topology helpers; run engine suite.
- [ ] Commit `feat: routes map topology and per-mode map weights`.

### Task 2: Wagon start and capital start level (engine)

**Files:** `game.ts`, `types.ts` (ForceState `kind?: "army" | "wagon" | "convoy"`), `migrate.ts` (v8), `commands.ts` (`foundCapital`), `round.ts` (auto-found), `packages/shared/src/settings.ts` (unchanged enum), `packages/modes/src/schemas.ts` (`rules.start.wagon`, labels `wagon`), `modes/crowns-and-blades/rules.yaml`, `labels.yaml`. Test: `packages/engine/test/wagon.test.ts`.

**Interfaces — Produces:** command `{ type: "foundCapital"; forceId: string }`; `foundBlocker(state, mode, pid, forceId): string | null`; event `capitalFounded { fieldId, auto }`; `capitalStartLevel(mode): string`.

- [ ] Tests: wagon game has no capital building, unclaimed spawns, a `kind: "wagon"` force per realm, gold × 1.5; wagon cannot enter foreign land or foreign forces (`WAGON_BLOCKED`); `foundCapital` claims, builds first level, +10 prestige, removes wagon; refused on unclaimable/owned field; end of round 2 founds automatically (moved to nearest allowed field when needed); a wagon realm plays rounds 1–3 with `endRound` without throwing (economy, research, recruiting attempts refused cleanly); castle start unchanged; v7 save migrates to v8.
- [ ] Implement; full engine suite; commit `feat: wagon start`.

### Task 3: Engine leftovers

**Files:** `battle.ts`, `round.ts`/`host-commands.ts`, `economy.ts`/`round-economy.ts`, server appointment reminders (`apps/server/src/campaigns/*`). Tests in existing engine/server test files.

- [ ] Tests: neutral field — force already there defends against arrivals; all arrive together → smaller side defends; marched-in defender that wins keeps the field; allied realms arriving together are one side; capital research reduced by disease/blocked capital field like buildings; inactive host switched on while all are ready advances the round; host gets appointment reminders.
- [ ] Implement; commit `fix: neutral battles, capital research, inactive host, host reminders`.

### Task 4: Effects, morale and operations (engine)

**Files:** `economy.ts`, `movement.ts`, `vision.ts`, `battle.ts`, `battle-commands.ts`, new `operations.ts`, `commands.ts`, `round.ts`, `project.ts`, `types.ts`, schemas (`operations.yaml` file in `MODE_FILES`, `rules.morale`, terrain `outputBonusPct`, `populationCapBonus`), `modes/crowns-and-blades/operations.yaml` (`{}`). Test: `packages/engine/test/starfall-effects.test.ts` (uses a small test mode built from Crowns and Blades plus overrides).

**Interfaces — Produces:** `hasRoad(state, mode, field): boolean`; `realmMorale(state, mode, pid): number`; `PlayerState.moraleRecord: number`; `OperationState { id, playerId, fieldId, operationId, roundsLeft }` in `state.operations`; commands `startOperation { fieldId, operationId }`; `operationBlocker(state, mode, pid, fieldId, opId): string | null`; events `operationStarted`, `operationDone { result }`; `FieldState.extraSlots?: number`.

- [ ] Tests: building effect `road` makes follow-up moves cost the road cost; `vision: n` extends sight; `tacticalDefense` adds to the defender's advantage; terrain `outputBonusPct.food 50` raises food flows; morale = buildings + record, record +2 win / −1 loss clamped; morale difference adds advantage (5 → +1); operation costs AP + resources, one per field, pays out after its rounds (slot, population, morale, research, chance with RNG), refused on foreign fields.
- [ ] Implement; commit `feat: building effects, morale and planet operations`.

### Task 5: Food ships and cut-off supply (engine)

**Files:** `types.ts`, `army-commands.ts` (`buildShips`, `transferShips`), new `supply-ships.ts`, `round-army.ts`/`round.ts`, `battle.ts` (non-combat forces), `project.ts`, schema `units.foodShips`. Test: `packages/engine/test/food-ships.test.ts`.

**Interfaces — Produces:** `ForceState.ships?: number; cargo?: number`; commands `{ type: "buildShips"; fieldId; count }`, `{ type: "transferShips"; fromForceId; toForceId; count }`; `isSupplied(state, mode, pid, fieldId): boolean`; `forceFoodNeed(mode, force): number`; events `shipsBuilt`, `convoyIntercepted`, `armyStarving`.

- [ ] Tests: ships need a finished shipyard building on an own field and cost per ship; appear next round as convoy, loaded; transfer between own forces on one field moves ships and cargo proportionally; supplied = own/allied/unclaimed field; army in hostile land eats from cargo, starving shrinks units 10 % (≥ 1 model) and lowers points; refill on supplied fields from realm food; lone convoy with hostile soldiers at round end is removed; convoys/wagons never create battles; Crowns and Blades (no `foodShips`) unchanged.
- [ ] Implement; commit `feat: food ships and supply in enemy land`.

### Task 6: Starfall mode data

**Files:** `modes/starfall/*.yaml` (all `MODE_FILES` incl. `operations.yaml`), `modes/starfall/logic/index.ts`, `modes/logic.ts`; tests `packages/modes/test/starfall.test.ts`, `packages/engine/test/starfall-game.test.ts`.

- [ ] Tests: mode loads without errors; topology routes; every building/extension has an icon the client knows; forbidden words absent from every file (`warhammer`, `space marine`, `adeptus`, `forge world`, `imperium of man`, `warp`); a 3-player Starfall game (routes map 30 planets) runs 8 rounds with builds, recruits, a move into a neutral planet, an operation and food ships without throwing; wagon variant works in Starfall.
- [ ] Write data; commit `feat: Starfall mode`.

### Task 7: Server and installer leftovers

**Files:** `apps/server/src/ws.ts`, `social/*` or feedback route, `campaigns/routes.ts`, `cli.ts`, `installer/server/{install.sh,update.sh,warforge,test-install.sh}`. Tests in `apps/server/test/*`.

- [ ] Tests: 11th feedback in an hour → 429 `TOO_MANY_MESSAGES`; 31st invite lookup in 10 minutes → 429; upgrade on another path → socket closed with 404; CLI `reset-password` reads the password from stdin; `test-install.sh` covers update re-rendering units.
- [ ] Implement; commit `fix: rate limits, websocket paths, passwords on stdin, update renders units`.

### Task 8: Star map in the client

**Files:** `apps/client/src/map/HexMap.tsx`, `glyphs.tsx`, new `map/field-label.ts`, `FieldSheet.tsx`, `AtlasTab.tsx`, `moves.ts`. Tests: `apps/client/test/starmap.test.tsx`.

**Interfaces — Produces:** `fieldLabel(t, mode, field, labels?): string` ("Field q,r" on hex maps, "Planet K-251" on routes maps); `nextStepCost` uses `areAdjacent` with `view.routes`.

- [ ] Tests: routes view draws one line per route and one planet per field (no hex polygons); planet buttons named "Planet K-251 · Agri world · Yours"; selecting a planet opens the sheet titled "Planet K-251"; move planning only offers route partners; wagon and convoy markers drawn with their signs; Crowns and Blades atlas unchanged (existing tests).
- [ ] Implement; commit `feat: star map for routes maps`.

### Task 9: Wagon and Starfall screens

**Files:** wizard steps, `FieldSheet.tsx`, new `campaign/OperationsPanel.tsx`, `ArmiesTab.tsx`, `StatusStrip.tsx`/`OverviewTab.tsx`, `BattleWindow.tsx`, `event-text.ts`, i18n. Tests: `apps/client/test/wagon.test.tsx`, `operations.test.tsx`, `food-ships.test.tsx`.

- [ ] Tests: wizard offers the wagon; own wagon shows "Found capital here" and "Founds itself in N rounds"; operations list on own planets with costs and running state; build ships at a spaceport; armies page shows ships/cargo/"Out of supply" and the transfer control; morale shown with its sources; battle window lists the morale advantage; new events worded in en/de.
- [ ] Implement; commit `feat: wagon, operations, food ships and morale on screen`.

### Task 10: Client leftovers

**Files:** `CampaignScreen.tsx`/top bar, `FeedbackButton.tsx`, Command roadmap editor, `RecruitPanel.tsx`, `moves.ts`, `AnimatedNumber`, `DiplomacyTab.tsx`, `EdictsTab.tsx`/i18n. Tests in existing files.

- [ ] Tests: feedback button inside a campaign (remote backend) sends with page "campaign"; roadmap item saves with empty target; recruit form shows "Add equipment"/"Add skill" buttons instead of open forms; move preview shows 0 AP with Rally; AnimatedNumber keeps counting to the newest value; host diplomacy lists embassies; ALREADY/NOT_ACTIVE decree texts.
- [ ] Implement; commit `fix: client leftovers`.

### Task 11: End-to-end tests in CI

**Files:** `.github/workflows/ci.yml`.
- [ ] Add job `e2e` (ubuntu, Node 24, `npm ci`, `npx playwright install-deps chromium` if needed, `npm run e2e`, upload screenshots on failure). Verify YAML; commit `ci: run end-to-end tests`.

### Task 12: Content, guide, release

**Files:** `packages/shared/src/content-defaults.ts` (note v0-10-0, handbook `starfall`, `wagon-start`, `food-ships`, `operations`, roadmap item `second-mode` → done), `docs/guides/editing-modes.md` (+ Starfall section, PDF rebuild), `README.md`, versions → 0.10.0, `e2e/stage10.spec.ts`, `docs/superpowers/2026-12-14-stage-10-rulings.md`.
- [ ] e2e: wagon campaign founds its capital; Starfall campaign: star map, build at a planet, operation, food ship, screenshots in both looks.
- [ ] Full check, build, size, full e2e; commit `release: 0.10.0`.
