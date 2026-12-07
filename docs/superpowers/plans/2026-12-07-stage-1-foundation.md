# Stage 1 "Foundation" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A playable foundation of War-Forge: accounts, campaign creation/joining, a generated hex map with fog of war, rounds with AP, movement, control and claiming, seasons and weather — in browser, Android and Windows, with an offline Test mode, a server installer and a setup guide PDF.

**Architecture:** npm-workspaces monorepo. `packages/engine` (pure rules), `packages/modes` (YAML mode loader + schemas), `packages/shared` (API contracts), `apps/server` (Fastify + node:sqlite), `apps/client` (React/Vite), `apps/android` (Capacitor), `apps/desktop` (Electron). GitHub Actions builds APK, Windows installer and the server package.

**Tech Stack:** Node.js 24 LTS, TypeScript (strict, ESM), Vitest, Fastify, `ws`, `node:sqlite`, `yaml`, `zod`, `nodemailer`, React 19, Vite, Tailwind CSS, `motion`, i18next, TanStack Query, react-router (HashRouter), `@use-gesture/react`, `idb`, Capacitor, Electron + electron-builder, tsup, Playwright (local Chrome).

**Spec:** `docs/superpowers/specs/2026-12-07-campaign-app-design.md` (sections referenced as §n). Style reference: canvas "War-Forge style drafts – Fantasy & Sci-Fi" (https://claude.ai/artifact/KjmvyQMMW4MqZs7kF6UCsr).

## Global Constraints

- Code, identifiers, comments, data files, installer files and guide: **English**. UI default English, German switch.
- No Games Workshop / Lucasfilm terms in `modes/` or `apps/client/src` (denylist test, Task 4).
- Mode texts are `{ en, de }`; undecided values carry the comment `# TEMPORARY`.
- Server: no native npm modules (`node:sqlite`, `crypto.scrypt`); invalid mode files never crash it.
- Server sends each player only `projectFor(...)` output — never raw `GameState`.
- Every screen usable at 390×844; touch targets ≥ 44 px; works up to 1440 px wide.
- App id `com.thecodingfacility.warforge`; display name from the single constant `APP_NAME = "War-Forge"` in `packages/shared`.
- Mode folder `modes/crowns-and-blades/`, display name "Crowns and Blades".
- Commit trailer on every commit:
  `Co-Authored-By: Claude Opus 5.5 <noreply@anthropic.com>` and `Claude-Session: https://claude.ai/code/session_016SDXjAHKsx1QFnaz13J4n3`.

## Review Focus

1. A mode YAML edited on the live server with a typo or wrong type → previous valid version stays active, error logged with file + line; running campaigns unaffected (test in Task 11).
2. Two players plan moves into the same empty field in one round → both stop at their previous field, deterministically, no crash (test in Task 9).
3. A player's view JSON never contains foreign forces, foreign resources or foreign planned paths outside their vision (tests in Task 7 and Task 11).
4. Double-tapped "Start" / "Next round" (a prototype bug gave players two provinces) → second request with a stale `expectedRound` is rejected with 409, state unchanged (test in Task 11).
5. Wrong or unreachable server address, or server offline → clear error on the start screen, no blank screen, local play still reachable (test in Task 15).

---

## File Structure

```
package.json, tsconfig.base.json, vitest.workspace.ts, eslint.config.js, .gitignore, .editorconfig
packages/shared/src/{index.ts, constants.ts, api.ts, settings.ts}
packages/engine/src/{index.ts, types.ts, hex.ts, rng.ts, mapkey.ts, mapgen.ts, game.ts, season.ts,
                     vision.ts, project.ts, movement.ts, commands.ts, round.ts, errors.ts}
packages/engine/test/*.test.ts
packages/modes/src/{index.ts, types.ts, schemas.ts, load.ts, text.ts, logic-registry.ts}
packages/modes/test/*.test.ts
modes/crowns-and-blades/{mode,rules,terrain,mapgen,resources,buildings,research,factions,seasons,
                         weather,battle,merchants,edicts,abilities,events,units,labels}.yaml
modes/crowns-and-blades/logic/index.ts
modes/test/crowns-and-blades.test.ts, modes/test/denylist.test.ts
apps/server/src/{main.ts, cli.ts, app.ts, config.ts, db.ts, migrations.ts, auth/*.ts, mail.ts,
                 modes-service.ts, campaigns/*.ts, ws.ts, mutex.ts}
apps/server/test/*.test.ts
apps/client/src/{main.tsx, App.tsx, i18n/{index.ts,en.json,de.json}, theme/*, backend/*, state/*,
                 screens/*, components/*, campaign/*, map/*}
apps/client/test/*.test.ts(x)
apps/android/{package.json, capacitor.config.ts, android/…}
apps/desktop/{package.json, src/main.ts, src/preload.ts, electron-builder.yml}
installer/server/{install.sh, update.sh, warforge, warforge.service, warforge-caddy.service,
                  warforge-backup.service, warforge-backup.timer, Caddyfile.tmpl, config.example.yaml,
                  test-install.sh}
scripts/{package-server.sh, build-guide.sh}
.github/workflows/{build.yml, ci.yml, release.yml}
docs/guides/{server-setup.md, server-setup.pdf, guide.css}
e2e/{playwright.config.ts, local.spec.ts, remote.spec.ts}
```

---

### Task 1: Monorepo scaffold and tooling

**Files:** Create root `package.json`, `tsconfig.base.json`, `vitest.workspace.ts`, `eslint.config.js`, `.gitignore`, `.editorconfig`; `packages/{shared,engine,modes}/package.json` + `tsconfig.json` + `src/index.ts`; `packages/shared/src/constants.ts`.

**Interfaces:** Produces `APP_NAME = "War-Forge"`, `APP_ID = "com.thecodingfacility.warforge"`, `API_PREFIX = "/api/v1"` from `@warforge/shared`. Workspace package names: `@warforge/shared`, `@warforge/engine`, `@warforge/modes`, `@warforge/server`, `@warforge/client`, `@warforge/android`, `@warforge/desktop`.

- [ ] **Step 1:** Root `package.json`: `"private": true`, `"type": "module"`, workspaces `["packages/*","apps/*"]`, `"engines": {"node": ">=22.13"}`, scripts `lint` (eslint .), `typecheck` (`tsc -b` over all packages), `test` (`vitest run`), `check` (lint + typecheck + test), `build` (`npm run build --workspaces --if-present`). `.gitignore`: node_modules, dist, coverage, `.superpowers/`, `e2e/screenshots`, `apps/android/android/app/build`, `*.keystore`.
- [ ] **Step 2:** Write `packages/shared/test/constants.test.ts`: `expect(APP_NAME).toBe("War-Forge")`, `expect(APP_ID).toBe("com.thecodingfacility.warforge")`.
- [ ] **Step 3:** Run `npm install && npm test` → FAIL (constants missing). Implement `constants.ts`; run `npm run check` → PASS.
- [ ] **Step 4:** Commit `chore: monorepo scaffold and tooling`.

### Task 2: Hex math, seeded RNG, map key

**Files:** `packages/engine/src/{hex.ts,rng.ts,mapkey.ts,errors.ts}`, tests `packages/engine/test/{hex,rng,mapkey}.test.ts`.

**Interfaces (produces):**
- `type Axial = { q: number; r: number }`; `neighbors(a: Axial): Axial[]` (6, fixed order E, NE, NW, W, SW, SE); `distance(a: Axial, b: Axial): number`; `axialKey(a: Axial): string` (`"q,r"`).
- `interface RngState { seed: number; n: number }`; `createRng(seed: number): RngState`; `nextFloat(rng: RngState): number` (mutates `rng.n`; mulberry32 of `seed + n`); `nextInt(rng, min, maxIncl)`; `pickWeighted<T>(rng, items: {value: T; weight: number}[]): T`; `rollDie(rng, sides): number`.
- `interface MapParams { seed: number; hexCount: number; rivers: number; ruins: boolean; camps: boolean; weights: Record<TerrainWeightKey, number> }`, `TerrainWeightKey = "plains"|"forest"|"jungle"|"swamp"|"desert"|"quicksand"|"mountains"|"high_mountains"|"ruins"` (each 0–31).
- `encodeMapKey(p: MapParams): string`, `decodeMapKey(key: string): MapParams`, `MAP_KEY_PATTERN = /^MAP-[0-9A-HJKMNP-TV-Z]{5}(-[0-9A-HJKMNP-TV-Z]{5}){3}$/`.
- `class RuleError extends Error { constructor(public code: string, message?: string) }`.

Map key bit layout (100 bits, Crockford base32, 4 groups of 5): version 4 bits (=1) · seed 32 · hexCount 10 (2–1000) · rivers 4 · ruins 1 · camps 1 · 2 bits reserved · 9 weights × 5 bits in `TerrainWeightKey` order.

- [ ] **Step 1: Tests.** `distance({q:0,r:0},{q:2,r:-1}) === 2`; `neighbors` returns 6 distinct keys at distance 1; two RNGs with seed 42 produce identical 100-value sequences, seed 43 differs; `nextInt` stays within bounds over 1000 draws; `encodeMapKey(p)` matches `MAP_KEY_PATTERN` and `decodeMapKey(encodeMapKey(p))` deep-equals `p` for 3 fixtures incl. `hexCount: 1000`, all weights 31; `decodeMapKey("MAP-XXXX")` throws `RuleError` with code `INVALID_MAP_KEY`.
- [ ] **Step 2:** Run `npx vitest run packages/engine/test` → FAIL.
- [ ] **Step 3:** Implement the four files (BigInt bit packing for the key).
- [ ] **Step 4:** Run → PASS. Commit `feat(engine): hex math, seeded rng, map key`.

### Task 3: Mode loader and schemas

**Files:** `packages/modes/src/{types.ts,schemas.ts,load.ts,text.ts,logic-registry.ts,index.ts}`, tests `packages/modes/test/load.test.ts` with fixtures in `packages/modes/test/fixtures/minimal/*.yaml`.

**Interfaces (produces):**
- `type LocalizedText = { en: string; de: string }`; `tx(text: LocalizedText, lang: "en"|"de"): string`.
- `MODE_FILES = ["mode","rules","terrain","mapgen","resources","buildings","research","factions","seasons","weather","battle","merchants","edicts","abilities","events","units","labels"] as const`.
- `interface ModeData { meta: ModeMeta; rules: RulesDef; terrain: Record<string, TerrainDef>; mapgen: MapgenDef; resources: Record<string, ResourceDef>; factions: Record<string, FactionDef>; seasons: SeasonDef[]; weather: Record<string, WeatherDef>; units: UnitsDef; labels: Record<string, LocalizedText>; buildings: unknown; research: unknown; battle: unknown; merchants: unknown; edicts: unknown; abilities: unknown; events: unknown }` (the `unknown` files get strict schemas in stages 2–4; here they only must parse).
- `loadMode(files: Record<string, string>): { ok: true; mode: ModeData } | { ok: false; errors: ModeError[] }` where keys are `"<name>.yaml"`; `interface ModeError { file: string; line?: number; path: string; message: string }`.
- `registerModeLogic(id: string, logic: ModeLogic)`, `getModeLogic(id): ModeLogic` with `interface ModeLogic { onSeasonChange?(state, mode, from, to): void }` (state typed `unknown` here; engine casts).

Strict schema shapes (zod), field names exactly:
- `ModeMeta { id; name: LocalizedText; version: string; defaultTheme: "fantasy"|"scifi"; wip: boolean; features: string[] }`
- `RulesDef { ap: {perRound: number; max: number}; move: {roadFollowUpCost: number; summerMultiplierFromMove: number; winterFirstMoveCost: number; slowTerrainSurcharge: number}; control: {perRound: number; claimAt: number}; claim: {prestige: number; ap: number}; prestige: {perClaimedFields: number; gain: number}; seasons: {roundsPerSeason: number}; vision: {unit: number; army: number; claimed: number; built: number; watchtower: number}; startingGold: number; startForces: {name: LocalizedText; characters: number; units: number}[] }`
- `TerrainDef { name: LocalizedText; color: string; slots: number; bonusSlots: number; passable: boolean; claimable: boolean; slowIfNotOwned: boolean; tacticalAdvantage: {attacker: number; defender: number}; buildTimeDelta: number; buildTimeMultiplier: number; effects: string[]; seasonTransform?: Record<string,string>; revertsTo?: string; destroyBuildingsOnRevert?: boolean; spawn: {allowStart: boolean; requiresAdjacent?: {terrain: string; min: number}} }`
- `MapgenDef { defaults: Omit<MapParams,"seed">; limits: {hexCount: [number, number]}; river: {minLength: number; minFords: number}; wizard: string[] }`
- `ResourceDef { name: LocalizedText; start: number; max: number|null; market: {start: number; min: number; max: number}|null; saleOnly: boolean }`
- `FactionDef { name: LocalizedText; resource: LocalizedText; traits: {id: string; text: LocalizedText}[] }`
- `SeasonDef { id: "spring"|"summer"|"autumn"|"winter"; name: LocalizedText; effects: LocalizedText }`
- `WeatherDef { name: LocalizedText; chance: number; map: LocalizedText|null; battle: LocalizedText|null; moveMultiplier: number }`
- `UnitsDef { types: Record<string, {name: LocalizedText; shape?: string}> }`

- [ ] **Step 1: Tests.** Minimal fixture loads `ok: true`; a fixture where `terrain.yaml` line 4 has `slots: "two"` returns `ok: false` with an error `{file:"terrain.yaml", line:4, path:"plains.slots"}`; a missing file returns `{file:"weather.yaml", message: /missing/}`; malformed YAML returns the parser's line; `tx({en:"Farm",de:"Hof"},"de") === "Hof"`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement (`yaml` `parseDocument` + `LineCounter`; map zod issue paths to node ranges). **Step 4:** Run → PASS. Commit `feat(modes): yaml mode loader with line-numbered errors`.

### Task 4: Crowns and Blades data — core files

**Files:** `modes/crowns-and-blades/{mode,rules,terrain,mapgen,resources,factions,seasons,weather,units,labels}.yaml`, `modes/crowns-and-blades/logic/index.ts`, tests `modes/test/crowns-and-blades.test.ts`, `modes/test/denylist.test.ts`, helper `modes/test/read-mode.ts` (`readModeDir(dir): Record<string,string>`).

Values are those of spec §9.1–9.9, §9.15, §9.20 and the wizard defaults of §7. Each file opens with a comment block explaining its fields. Concrete defaults: `ap.perRound 3`, `ap.max 6`, `move.roadFollowUpCost 1`, `summerMultiplierFromMove 2`, `winterFirstMoveCost 2`, `slowTerrainSurcharge 1 # TEMPORARY`, `control.perRound 25`, `claimAt 100`, `claim {prestige: 5, ap: 1 # TEMPORARY}`, `prestige {perClaimedFields: 5, gain: 1} # TEMPORARY`, `roundsPerSeason 3`, `vision {unit:1, army:2, claimed:1, built:2, watchtower:4}`, `startingGold 500 # TEMPORARY`, `startForces: [{name: Vanguard/Vorhut, characters: 1, units: 2}] # TEMPORARY`; resources start prestige 20 `# TEMPORARY`, prestige max 200, gems max 100, plunder max 200, food market 10/5/30. Terrain ids: `plains, forest, jungle, swamp, desert, quicksand, mountains, high_mountains, river, frozen_river, ford, ruins`; river `seasonTransform: {winter: frozen_river}`, frozen_river `revertsTo: river`, `destroyBuildingsOnRevert: true`, `claimable: true`; river and high_mountains `passable: false, claimable: false`. Faction ids/names exactly as the §9.15 table (`chaos_1 … dwarfs`). Logic module registers `crowns-and-blades` with no hooks yet.

- [ ] **Step 1: Tests (`crowns-and-blades.test.ts`).** Folder loads `ok: true`; `terrain.plains` has `slots 2, bonusSlots 1`; `terrain.frozen_river.tacticalAdvantage.defender === 2`; `terrain.quicksand.spawn.requiresAdjacent` = `{terrain:"desert", min:2}`; weather chances sum to 100 and equal `{calm:70, rain:15, thunderstorm:5, sandstorm:5, arcane_storm:5}`; `thunderstorm.moveMultiplier === 2`; seasons ids in order spring, summer, autumn, winter; 16 factions; every `LocalizedText` in every file has non-empty `en` and `de`.
- [ ] **Step 2 (`denylist.test.ts`):** scans all files under `modes/` and `apps/client/src` (case-insensitive) for: `warhammer, games workshop, necromunda, crusade, khorne, nurgle, tzeentch, slaanesh, skaven, khemri, bretonnia, sigmar, lizardmen, warpstone, warpstein, astartes, imperium of man, star wars, jedi, sith` → expect no hits.
- [ ] **Step 3:** Run → FAIL. **Step 4:** Write the YAML files and logic module. **Step 5:** Run → PASS. Commit `feat(modes): crowns-and-blades core data`.

### Task 5: Crowns and Blades data — remaining files

**Files:** `modes/crowns-and-blades/{buildings,research,battle,merchants,edicts,abilities,events}.yaml`; extend `modes/test/crowns-and-blades.test.ts`.

Content: spec §9.10 (buildings incl. Farm values from docx, others from Trello or `# TEMPORARY`), §9.11 (all research nodes with exact costs and prerequisites; node ids `f1_a`… `f3_y`, `war_1_a`… `union_2_d`; each node `{name, cost, unlocks: string[]}`; tier `{requires: <capital level id>, groups: {...}}`; W/X/Y in group `applied_sciences` with `exclusive: true`), §9.12 abilities, §9.14 battle (field sizes, tactical-advantage perks, rewards, plunder, injury tables — character D3 + 2D6, unit D6 `# TEMPORARY`), §9.18 merchants, §9.16 edicts, §9.23 events.

- [ ] **Step 1: Tests.** `research.foundational_1.requires === "fortified_city"`; node costs: `f1_a 100, f1_b 75, f1_n 200, f2_a 300, f2_e 500, f2_w 200, f3_g 500, f3_h 1000, f3_s 750, f3_w 1200, war_1_d 1500, war_2_d 2000, economy_2_c 500, union_1_d 1500, union_2_d 2000`; `battle.fieldSizes` = `[{maxPoints:499,size:"30x30",terrain:2},{maxPoints:750,size:"30x44",terrain:4},{maxPoints:2250,size:"44x60",terrain:8},{maxPoints:null,size:"44x90",terrain:12}]`; `battle.injuries.character.d3` has 3 entries and `twoD6` has keys 2–12; `buildings.farm.cost` = `{gold:500, wood:200}`, `upkeep {population:4}`, `effect.foodPerYear 60`; `merchants.threshold 800`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Write files. **Step 4:** Run → PASS. Commit `feat(modes): crowns-and-blades buildings, research, battle and more`.

### Task 6: Map generation

**Files:** `packages/engine/src/{types.ts,mapgen.ts}`, test `packages/engine/test/mapgen.test.ts`.

**Interfaces:**
- Consumes `MapParams`, `createRng`, `neighbors`, `ModeData` (terrain, mapgen).
- Produces `interface FieldState { id: FieldId; q: number; r: number; terrain: string; baseTerrain: string; ownerId: PlayerId|null; controlBy: Record<PlayerId, number>; road: boolean; buildings: BuildingInstance[]; camp: boolean }`, `interface BuildingInstance { typeId: string; level?: string; extensions: string[] }`, and `generateMap(params: MapParams, playerCount: number, mode: ModeData): { fields: FieldState[]; spawns: FieldId[] }`.

Algorithm decisions: cells laid out row by row in an offset grid of width `ceil(sqrt(hexCount * 1.3))`; terrain by weighted seeds grown into clusters (each cell: 60 % copy a random already-assigned neighbor, else weighted pick `# builder may tune`); then rivers (random walks ≥ `river.minLength` cells, ≥ `minFords` fords); quicksand cells without ≥2 desert neighbors become desert; ruins only if `params.ruins`; spawns by farthest-point sampling on `allowStart` terrain (plains), forced to plains if none; field ids `"<letter>-<3 digits>"`, unique.

- [ ] **Step 1: Tests.** For hexCounts 2, 50, 1000: `fields.length === hexCount`; ids unique and match `/^[A-Z]-\d{3}$/`; every river component (river+ford cells connected) has ≥5 cells and ≥1 ford (when `rivers > 0` and `hexCount ≥ 50`); every quicksand has ≥2 desert neighbors; no spawn on `high_mountains`; spawns are plains; `spawns.length === playerCount` (4 on 50 hexes) and pairwise distance ≥ 3 on 50 hexes; same params + same playerCount → deep-equal output; different seed → different terrain.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(engine): map generation`.

### Task 7: Game creation, seasons, weather, vision, projection

**Files:** `packages/engine/src/{types.ts,game.ts,season.ts,vision.ts,project.ts}`, tests `packages/engine/test/{game,season,vision,project}.test.ts`.

**Interfaces (produces):**
- `interface PlayerState { id: PlayerId; name: string; factionId: string; color: string; ap: number; resources: Record<string, number>; ready: boolean; eliminated: boolean; explored: FieldId[] }`
- `interface ForceState { id: ForceId; ownerId: PlayerId; name: string; fieldId: FieldId; characters: number; units: number; plannedPath: FieldId[]; movesThisRound: number }`
- `interface GameState { version: 1; modeId: string; settings: CampaignSettings; round: number; phase: "orders"|"intermission"|"ended"; weather: {current: string; next: string}; rng: RngState; fields: Record<FieldId, FieldState>; fieldOrder: FieldId[]; players: Record<PlayerId, PlayerState>; forces: Record<ForceId, ForceState>; log: GameEvent[] }`
- `interface GameEvent { round: number; kind: string; visibleTo: PlayerId[] | "all"; data: Record<string, unknown> }`
- `CampaignSettings` imported from `@warforge/shared` (Task 10 defines it; define it in this task in `packages/shared/src/settings.ts`): `{ playerCount: number; apPerRound: number; maxAp: number; startingGold: number; fogOfWar: boolean; randomEvents: boolean; visibleBattles: boolean; randomSpawn: boolean; teams: boolean; advancedDiplomacy: boolean; allowDuplicateFactions: boolean; lockManualDice: boolean; merchantThreshold: number; campaignTheme: "fantasy"|"scifi"|"player"; startVariant: "castle"|"wagon"; victory: "annihilation"|"domination"|"roundLimit"|"host"; mapKey: string; labels: Record<string,string> }` + `CampaignSettingsSchema` (zod; playerCount 1–25, apPerRound 1–10, maxAp ≥ apPerRound).
- `createGame(input: { mode: ModeData; settings: CampaignSettings; players: {id: PlayerId; name: string; factionId: string; color: string}[] }): GameState`
- `seasonOf(round: number, mode: ModeData): SeasonDef`; `rollWeather(state: GameState, mode: ModeData): string`
- `visibleFieldIds(state: GameState, mode: ModeData, playerId: PlayerId): Set<FieldId>`
- `interface FieldView { id; q; r; terrain: string|"unknown"; visibility: "visible"|"explored"|"unexplored"; ownerId: PlayerId|null|"unknown"; control: number|null; stage: "natural"|"claimed"|"built"|"full"|"unknown"; road: boolean|null; buildings: BuildingInstance[]|null }`
- `interface ForceView { id; ownerId; name: string|null; fieldId; shape: "circle"|"triangle"|"square"; plannedPath: FieldId[]|null }`
- `interface PlayerView { round; phase; season: string; weather: {current: string; next: string}; isHost: boolean; me: PlayerState|null; players: {id; name; factionId; color; ready; eliminated; claimed: number}[]; fields: FieldView[]; forces: ForceView[]; log: GameEvent[]; mapKey: string }`
- `projectFor(state: GameState, mode: ModeData, viewer: PlayerId|"host"): PlayerView`

Rules pinned: only `startVariant: "castle"` is accepted in stage 1 (`RuleError("START_VARIANT_UNAVAILABLE")` for `"wagon"`, which arrives in stage 2; the wizard shows it disabled with "coming soon"); map from `settings.mapKey` (empty → caller generates key); each spawn gets a `capital` building (`level: "fortified_city"`), `ownerId`, `controlBy[owner]=100`; start forces at the capital; resources from `resources.yaml` start values, gold = `settings.startingGold`, AP = `apPerRound`; round 1 is spring; season = `seasons[floor((round-1)/roundsPerSeason) % 4]`; weather `current` and `next` rolled at creation. Vision ranges from `rules.vision` (force with characters > 0 → `army`, else `unit`; claimed → `claimed`; field with any building other than `settlement` → `built`); `fogOfWar: false` → everything visible. Explored fields: terrain shown, owner `"unknown"`, no forces. Unexplored: terrain `"unknown"`. Shapes: characters > 0 && units > 0 → square; units > 1 && characters 0 → triangle; else circle. Host view sees everything.

- [ ] **Step 1: Tests.** `createGame` with 4 players on a fixed key: 4 capitals owned, each player AP 3 and gold 500; `seasonOf(1).id === "spring"`, `seasonOf(4).id === "summer"`, `seasonOf(10).id === "winter"`, `seasonOf(13).id === "spring"`; weather distribution over 10 000 rolls within ±2 % of 70/15/5/5/5; vision: lone unit sees distance ≤1, army ≤2; **projection leak test:** for player A, `JSON.stringify(projectFor(state, mode, "A"))` contains no id of B's forces when B's forces are ≥ 4 fields away, and never contains B's `resources` or `plannedPath`; host view contains all forces; `fogOfWar:false` → all fields `visible`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(engine): game creation, seasons, weather, vision, projection`.

### Task 8: Commands — move planning, claiming, ready

**Files:** `packages/engine/src/{movement.ts,commands.ts}`, test `packages/engine/test/commands.test.ts`.

**Interfaces:**
- `type Command = { type: "planMove"; forceId: ForceId; to: FieldId } | { type: "cancelMove"; forceId: ForceId } | { type: "claimField"; fieldId: FieldId } | { type: "setReady"; ready: boolean }`
- `moveCost(state: GameState, mode: ModeData, force: ForceState, from: FieldId, to: FieldId): number`
- `applyCommand(state: GameState, mode: ModeData, actor: PlayerId, cmd: Command): { state: GameState; events: GameEvent[] }` — never mutates the input (`structuredClone` first); throws `RuleError`.

Move cost (spec §9.5), n = `movesThisRound + 1` of that force: `base = (n > 1 && road(from) && road(to)) ? 1 : n`; winter and n = 1 → `base = winterFirstMoveCost (2)`; summer and n ≥ 2 → `base × 2`; weather `moveMultiplier` ×; `+ slowTerrainSurcharge` if target terrain `slowIfNotOwned` and not owned by actor. Error codes: `NOT_YOUR_FORCE`, `NOT_ADJACENT` (to last planned field or current field), `IMPASSABLE`, `NOT_ENOUGH_AP`, `NEGATIVE_GOLD`, `ENEMY_TERRITORY` (target visibly enemy-claimed or holds a visible foreign force; battles arrive in stage 3), `PHASE`, `CANNOT_CLAIM` (control < 100, owned, not claimable), `NOT_ENOUGH_PRESTIGE`. `cancelMove` removes the last planned step and refunds its cost. `claimField` sets owner, adds `settlement`, deducts 5 prestige + 1 AP. `setReady` toggles `ready`.

- [ ] **Step 1: Tests** (fixture map built by hand in the test: a 5×5 grid of plains with chosen terrain overrides). Costs: plain moves 1, 2, 3 (AP 6 → 0 left); road chain 1, 1, 1; summer 1, 4, 6; winter 2, 2, 3; thunderstorm 2, 4, 6; into jungle not owned +1; into river → `IMPASSABLE`; into frozen river in winter allowed; non-adjacent → `NOT_ADJACENT`; gold −1 → `NEGATIVE_GOLD`; cost > AP → `NOT_ENOUGH_AP`; `cancelMove` refunds exactly; claim with control 75 → `CANNOT_CLAIM`; claim with control 100 and prestige 5 → owner set, `settlement` added, prestige 0, AP −1; input state object unchanged after any command.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(engine): move planning, claiming, ready`.

### Task 9: End-of-round pipeline (stage-1 steps)

**Files:** `packages/engine/src/round.ts`, test `packages/engine/test/round.test.ts`.

**Interfaces:** `endRound(state: GameState, mode: ModeData): { state: GameState; events: GameEvent[] }`. Consumes `seasonOf`, `rollWeather`, `getModeLogic`.

Order (stage-1 subset of §9.5): (1) execute planned paths step by step for all forces simultaneously — a step into a field that holds, or in the same step receives, another player's force stops that force at its previous field (event `moveBlocked`, visible to both owners); (2) control +25 (max 100) per player per unowned field with ≥1 own force; (3) prestige `floor(claimed / 5) × 1`, capped at resource max; (4) AP `min(maxAp, ap + apPerRound)`; reset `plannedPath`, `movesThisRound`, `ready`; (5) `round + 1`; season change → apply `seasonTransform` / `revertsTo`; on revert with `destroyBuildingsOnRevert`: remove buildings, owner and control, push forces standing there to the first passable neighbor (in `neighbors` order) not holding a foreign force (event `forcePushed`); (6) weather `current = next`, roll new `next`; (7) append events to `log`.

- [ ] **Step 1: Tests.** Peaceful 2-step move ends at target; forces of A and B both planning into empty field X → both remain at previous fields, 2 `moveBlocked` events; control 0 → 25 → 50 → 75 → 100 over 4 rounds with a force standing still; 10 claimed fields → +2 prestige; AP 5 + 3 → 6 (max); round 9 → 10 turns rivers into `frozen_river`; claimed frozen river with a settlement at round 12 → 13 reverts to river, building removed, `ownerId null`, force on it moved to a passable neighbor; weather `current` of round 2 equals `next` announced in round 1; same state + same rng → identical result.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(engine): end-of-round pipeline`.

### Task 10: Server foundation — config, database, auth, mail

**Files:** `apps/server/src/{config.ts,db.ts,migrations.ts,app.ts,main.ts,mail.ts,auth/routes.ts,auth/passwords.ts,auth/sessions.ts}`, `packages/shared/src/api.ts`, tests `apps/server/test/auth.test.ts`, `apps/server/test/helpers.ts` (`makeTestApp(): Promise<{app; mail: MemoryMail; close()}>` with `:memory:` DB and a temp modes dir).

**Interfaces (produces):**
- `loadConfig(path?: string): ServerConfig` (YAML file from `WARFORGE_CONFIG` or `/etc/warforge/config.yaml`; keys exactly as `installer/server/config.example.yaml` in Task 19: `server.{host,port,publicUrl}`, `paths.{data,modes,public}`, `mail.{enabled,host,port,secure,user,password,from}`, `security.sessionDays`).
- `openDb(file: string): Db` (`node:sqlite` `DatabaseSync`, WAL, migrations applied); tables `users(id, email UNIQUE, password_hash, display_name, role, banned, created_at)`, `sessions(token_hash PK, user_id, expires_at)`, `password_resets(token_hash PK, user_id, expires_at)`, `campaigns`, `memberships`, `round_snapshots` (columns in Task 11).
- `buildApp(deps: { config: ServerConfig; db: Db; mail: Mailer; modes: ModesService }): FastifyInstance`
- `interface Mailer { enabled: boolean; send(to: string, subject: string, text: string): Promise<void> }`; `createMailer(cfg)` (nodemailer) and `MemoryMail` (test).
- API (`/api/v1`): `POST /auth/register {email, password (≥8), displayName (2–32)} → {token, user}`; `POST /auth/login → {token, user}`; `POST /auth/logout`; `GET /me → user`; `POST /auth/password-reset/request {email} → 204` (always 204; mail only if user exists and mail enabled); `POST /auth/password-reset/confirm {token, password} → 204`; `GET /health → {ok: true, version}`. User DTO `{id, email, displayName, role: "admin"|"user"}`. Errors `{error: {code, message}}`.
- Passwords: `crypto.scrypt` N=16384, r=8, p=1, 16-byte salt, stored `scrypt$N$r$p$salt$hash`. Tokens: 32 random bytes base64url; DB stores SHA-256. Sessions `sessionDays` (default 30). Login rate limit: 10 failures / 15 min per email+IP → 429.

- [ ] **Step 1: Tests (via `app.inject`).** register → 200 with token; duplicate email → 409 `EMAIL_TAKEN`; login wrong password → 401; `GET /me` with token → user, without → 401; logout invalidates token; reset request for known email with mail enabled → `MemoryMail` has 1 message containing a token link `publicUrl/#/reset?token=`; confirm sets new password and old fails; 11th failed login → 429; password stored with `scrypt$` prefix.
- [ ] **Step 2:** Run `npx vitest run apps/server` → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(server): config, sqlite, auth, mail`.

### Task 11: Server — modes service, campaigns API, WebSocket

**Files:** `apps/server/src/{modes-service.ts,mutex.ts,ws.ts,campaigns/routes.ts,campaigns/repo.ts,campaigns/invite.ts}`, tests `apps/server/test/{modes-service,campaigns}.test.ts`.

**Interfaces:**
- `createModesService(dir: string, opts?: {watch: boolean}): ModesService` with `list(): ModeSummary[]`, `get(id): ModeData|undefined`, `errors(): Record<string, ModeError[]>`, `close()`. Loads each subfolder via `loadMode`; on change (debounced 300 ms) reloads; invalid → keeps last valid version and records errors.
- Tables: `campaigns(id, name, mode_id, host_user_id, status "setup"|"active"|"ended"|"archived", invite_code UNIQUE, settings_json, mode_snapshot_json, state_json NULL, created_at, updated_at)`, `memberships(campaign_id, user_id, player_id, faction_id, color, joined_at, PRIMARY KEY(campaign_id,user_id))`, `round_snapshots(campaign_id, round, state_json, created_at)`.
- Invite codes `XXXX-XXXX` (Crockford base32).
- DTOs in `packages/shared/src/api.ts`: `CampaignSummary { id; name; modeId; status; round; playerCount; joinedCount; isHost: boolean; createdAt: string }`; `CampaignDetail = CampaignSummary & { settings: CampaignSettings; members: { userId; displayName; playerId; factionId; color }[]; inviteCode?: string }` (inviteCode only for the host).
- Routes (auth required): `GET /modes → ModeSummary[] ({id, name, version, wip, defaultTheme, wizard, factions, labels, mapgenDefaults})`; `POST /campaigns {name, modeId, settings} → CampaignSummary` (snapshot of mode data stored; empty `mapKey` → server generates one); `GET /campaigns → {hosted: CampaignSummary[], joined: CampaignSummary[]}`; `GET /campaigns/:id → CampaignDetail (+members, inviteCode for host)`; `POST /campaigns/join {inviteCode, factionId, color}`; `POST /campaigns/:id/start {expectedRound: 0}` (host; creates `GameState` from members); `GET /campaigns/:id/view → PlayerView` (host → `"host"` view); `POST /campaigns/:id/commands {command, expectedRound}`; `POST /campaigns/:id/next-round {expectedRound}` (host; runs `endRound`, stores snapshot); `POST /campaigns/:id/archive`; `DELETE /campaigns/:id` (host).
- Per-campaign async mutex `withCampaignLock(id, fn)`. `expectedRound` mismatch → 409 `STALE_ROUND`. Engine `RuleError` → 422 `{code}`. Non-member → 403.
- WebSocket `GET /ws?token=…` → server pushes `{type: "campaign-updated", campaignId, round}` to members after every change.

- [ ] **Step 1: Tests.** Modes service: valid folder loads; rewrite `terrain.yaml` with `slots: "x"` → `get()` still returns old data, `errors()["crowns-and-blades"][0]` has `file:"terrain.yaml"` and a line; fix file → errors cleared. Campaigns: host creates (status setup, invite code pattern), second user joins with a free faction; same faction again → 409 `FACTION_TAKEN` unless `allowDuplicateFactions`; start → status active, round 1; **double start:** two concurrent `start` calls with `expectedRound: 0` → exactly one 200 and one 409, one capital per player; player view JSON has no foreign `resources`/`plannedPath`; player cannot call `next-round` (403); `next-round` with stale round → 409; command `planMove` returns updated view with AP reduced; WebSocket client of a member receives `campaign-updated` after `next-round`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(server): modes service, campaigns api, websocket`.

### Task 12: Server CLI, static client hosting and bundle

**Files:** `apps/server/src/cli.ts`, `apps/server/tsup.config.ts`, modify `apps/server/src/app.ts` (serve `paths.public` with `@fastify/static`, SPA fallback to `index.html`), test `apps/server/test/cli.test.ts`.

**Interfaces:** `node cli.js <command>` with `create-admin --email --password --name`, `reset-password <email> --password`, `validate-modes [dir]` (exit 0/1, prints `file:line path message`), `backup <targetFile>` (`VACUUM INTO`), `version`. Build: `npm run build -w apps/server` → `apps/server/dist/{server.js,cli.js}` (tsup, ESM, platform node, target node22, all dependencies bundled, `node:` built-ins external).

- [ ] **Step 1: Tests.** `validate-modes modes/` → exit 0; on a temp copy with a broken file → exit 1 and stdout contains `terrain.yaml:`; `create-admin` then login via API works and role is `admin`; `backup` creates a readable SQLite file.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement + tsup config. **Step 4:** Run tests → PASS; run `npm run build -w apps/server && node apps/server/dist/cli.js version` → prints version. Commit `feat(server): cli, static hosting, bundle`.

### Task 13: Client foundation — Vite, themes, i18n, backend interface

**Files:** `apps/client/{index.html,vite.config.ts,tailwind.config.ts,postcss.config.js}`, `apps/client/src/{main.tsx,App.tsx}`, `src/i18n/{index.ts,en.json,de.json}`, `src/theme/{tokens.css,ThemeProvider.tsx,resolve.ts,FantasyBackdrop.tsx,SciFiBackdrop.tsx}`, `src/state/settings.ts`, `src/backend/{types.ts,remote.ts,context.tsx}`, tests `apps/client/test/{theme,i18n,remote}.test.ts`.

**Interfaces (produces):**
- `type ThemeId = "fantasy"|"scifi"`; `resolveTheme(user: ThemeId, campaign?: "fantasy"|"scifi"|"player"): ThemeId`.
- Settings store (zustand, persisted to `localStorage` with try/catch): `{ language: "en"|"de"; theme: ThemeId; reduceMotion: boolean; battleMode: boolean; sound: boolean; tutorials: "normal"|"always"|"off"; serverUrl: string|null; token: string|null }`.
- `interface Backend { kind: "remote"|"local"; me(): Promise<User|null>; register(i): Promise<User>; login(email, password): Promise<User>; logout(): Promise<void>; requestReset(email): Promise<void>; listModes(): Promise<ModeSummary[]>; listCampaigns(): Promise<{hosted; joined}>; getCampaign(id): Promise<CampaignDetail>; createCampaign(input): Promise<CampaignSummary>; joinCampaign(input): Promise<CampaignSummary>; startCampaign(id, expectedRound): Promise<void>; getView(id, viewAs?: string): Promise<PlayerView>; sendCommand(id, command, expectedRound, actAs?: string): Promise<PlayerView>; nextRound(id, expectedRound): Promise<void>; archiveCampaign(id); deleteCampaign(id); subscribe(id, cb: () => void): () => void }`.
- `createRemoteBackend(baseUrl: string, getToken, setToken): Backend` (fetch + WebSocket with 5 s polling fallback); `checkServer(url: string): Promise<{ok: true; version: string} | {ok: false; reason: "unreachable"|"not-warforge"|"invalid-url"}>`.
- `<PageTransition themeId pageKey direction="forward"|"back">` wraps tab content: Fantasy = 3D page turn (750 ms, old page rotates around the left edge, `rotateY(0 → -180deg)`; backward = new page swings in `-180deg → 0`); Sci-Fi = scanner line top → bottom with `clip-path` reveal (700 ms); `reduceMotion` → 150 ms cross-fade.
- Theme tokens as CSS variables on `<html data-theme>` matching the approved style drafts: Fantasy book (leather `#2a160f`, parchment `#efe2c4`→`#f2e7cc`, ink `#2b1b10`, secondary ink `#5b4330`/`#6b543e`, rubric red `#8e1b1b`, gold `#a87b2a`/`#c9a24f`, enemy ink `#2d3e63`, Cinzel + EB Garamond; wax-seal buttons) and Sci-Fi (bg `#07080b`, surface `#10121a`, red `#c81e2b`/`#ff3b47`, ice `#7fe3ff`, text `#e8ecf2`, Chakra Petch + JetBrains Mono + Inter; chamfered corners). Fonts via `@fontsource/*` packages (no CDN). Backdrops animate with `motion`; disabled when `reduceMotion` or `prefers-reduced-motion`.

- [ ] **Step 1: Tests.** `resolveTheme("fantasy","scifi") === "scifi"`, `resolveTheme("scifi","player") === "scifi"`, `resolveTheme("fantasy") === "fantasy"`; `en.json` and `de.json` have identical key sets and no empty values; `checkServer("not a url")` → `invalid-url`; with mocked fetch returning `{ok:true,version:"0.1.0"}` → ok; network error → `unreachable`; HTML response → `not-warforge`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS; `npm run build -w apps/client` succeeds. Commit `feat(client): foundation, themes, i18n, remote backend`.

### Task 14: Client — local backend and Test mode

**Files:** `apps/client/src/backend/{local.ts,local-db.ts,bundled-modes.ts}`, test `apps/client/test/local.test.ts` (uses `fake-indexeddb`).

**Interfaces:**
- `loadBundledModes(): Record<string, ModeData>` (Vite `import.meta.glob("/../../modes/*/*.yaml", {query: "?raw", eager: true})` → `loadMode`); on Electron, `window.warforgeDesktop?.getModeFiles()` overrides (Task 18).
- `createLocalBackend(opts: {modes: Record<string, ModeData>}): Backend` with `kind: "local"`; local user `{id: "local", displayName: "Local", role: "admin"}`; `createCampaign` takes `localPlayers: {name; factionId; color}[]` (2–8) and starts immediately (round 1); `getView(id, viewAs)` where `viewAs` = `"host"` or a player id; `sendCommand(..., actAs)` acts as that player. Storage: IndexedDB db `warforge-local`, store `campaigns` `{id, name, modeId, settings, modeSnapshot, state, createdAt}`.

- [ ] **Step 1: Tests.** Create local campaign with 2 players → `listCampaigns().hosted` has it; `getView(id,"host")` round 1; `sendCommand(planMove, actAs p1)` reduces p1 AP; `nextRound` → round 2; a new backend instance on the same fake DB still sees round 2.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(client): local backend and test mode`.

### Task 15: Client — start, auth, main menu, settings

**Files:** `apps/client/src/screens/{StartScreen.tsx,LoginScreen.tsx,RegisterScreen.tsx,ResetScreen.tsx,MainMenu.tsx}`, `src/components/{SettingsSheet.tsx,Tile.tsx,Button.tsx,Sheet.tsx,Toggle.tsx,ErrorBanner.tsx}`, tests `apps/client/test/{start,menu}.test.tsx` (Testing Library).

Behavior: **Start** — server address field (remembers last), "Connect" runs `checkServer`; errors shown inline (i18n keys `start.error.unreachable|notWarforge|invalidUrl`); "Play locally (no server)" always available. Browser build served by a server skips Start and connects to its own origin. **Main menu** (as the approved drafts — Fantasy: cover opens, title page + table of contents I–IV, bookmark card; Sci-Fi: HUD tiles with lock/flash on tap): title, subtitle, version, tiles *Start campaign*, *Join campaign*, *Field Manual* (disabled with "coming soon" badge until stage 5), *Command* (only `role === "admin"`, disabled until stage 5); continue card for the most recent active campaign; settings button bottom-left; language pill. **Settings sheet**: display name, language, theme, battle mode, sound, tutorials, server address, logout.

- [ ] **Step 1: Tests.** Start: entering `"foo"` and Connect shows the invalid-URL message; mocked unreachable server shows the unreachable message and the "Play locally" button stays enabled. Menu: Command tile absent for `role: "user"`; switching language to `de` renders "Kampagne starten"; theme switch sets `document.documentElement.dataset.theme` to `scifi`.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(client): start, auth, main menu, settings`.

### Task 16: Client — campaign list, create wizard, join

**Files:** `apps/client/src/screens/{CampaignList.tsx,CreateWizard/*.tsx,JoinScreen.tsx}`, test `apps/client/test/wizard.test.tsx`.

Behavior (spec §7): list with stat cards (active, archived, total) and actions open/archive/delete (confirm dialog for delete). Wizard steps 1 Details (name 3–60, mode cards with WIP badge), 2 Rules (fields of `CampaignSettings` with defaults from the mode: players 4, AP 3, max AP 6, starting gold 500, merchant threshold 800, victory annihilation, theme `player`, start variant castle; toggles), 3 Map key (empty or `MAP_KEY_PATTERN`; a valid key decodes and locks step 5), 4 Labels (rename terms from `labels`), 5 Map generation (fields listed in `mapgen.wizard`; hexCount 2–1000). Local mode adds step "Players" (2–8 local players: name, faction, color). Join: invite code `XXXX-XXXX`, then faction + color pickers (taken ones disabled).

- [ ] **Step 1: Tests.** Next is disabled on step 1 with an empty name; maxAp < apPerRound shows an error; an invalid map key shows an error; a valid key fills and locks hexCount; submitting calls `createCampaign` with `CampaignSettingsSchema`-valid settings; join with a taken faction shows it disabled.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(client): campaign list, wizard, join`.

### Task 17: Client — campaign view, Atlas, Overview, Players

**Files:** `apps/client/src/campaign/{CampaignScreen.tsx,TabBar.tsx,OverviewTab.tsx,PlayersTab.tsx,SettingsTab.tsx,ReadyButton.tsx,ViewAsSwitcher.tsx}`, `apps/client/src/map/{HexMap.tsx,hexLayout.ts,FieldSheet.tsx,colors.ts}`, tests `apps/client/test/{hexLayout,colors,campaign}.test.tsx`.

**Interfaces:** `hexToPixel(q, r, size): {x, y}` (pointy-top); `fieldFill(field: FieldView, view: "normal"|"diplomatic"|"economic", me: PlayerId|null, colors: Record<PlayerId,string>): {fill: string; stroke: string; opacity: number}` with the colors of spec §9.20 (diplomatic: own `#9be59b`, enemy `#e5484d`, neutral `#7d7570`, unexplored `#000`; economic: claimed `#e5484d`, built `#e2c044`, full and capital `#4fbf6a`, others opacity 0.3).

Behavior: tabs (phone: bottom bar Overview · Atlas · Players (host) · Settings; desktop: top tabs). Atlas as in the approved style drafts (Fantasy: book page with ink map, wax seals, bookmark tabs, dog-ear to the next tab; Sci-Fi: HUD with target-lock reticle on tap): status chips (round, season, weather → forecast), AP pips, resource strip, view switch, SVG map with pinch/drag zoom, unit shapes, planned path drawn as animated dashed line, tap → field sheet (name, allegiance, terrain, stage, road, control bar, actions *Move here (n AP)* / *Claim (5 prestige, 1 AP)* / *Cancel last move*). Ready button (player) / Next round (host). Overview per §8 stage-1 subset. Players tab (host): invite code with copy, members, Start button (setup). Settings tab: campaign info, map key copy. Local mode: `ViewAsSwitcher` (Host / each player). Refetch on `subscribe` events. Inside a campaign the theme is `resolveTheme(userTheme, settings.campaignTheme)`; leaving the campaign restores the user's theme.

- [ ] **Step 1: Tests.** `hexToPixel(0,0,10)` = `{x:0,y:0}`, `hexToPixel(1,0,10).x ≈ 17.32`; `fieldFill` diplomatic for an enemy field → `#e5484d`, economic for a foreign field → opacity 0.3; campaign screen with a mocked backend: tapping a neighbor field and "Move here" calls `sendCommand({type:"planMove"})` with the current `expectedRound`; host sees "Next round", player sees "Ready".
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement. **Step 4:** Run → PASS. Commit `feat(client): campaign view, atlas, overview, players`.

### Task 18: Android, Windows and CI/release pipelines

**Files:** `apps/android/{package.json,capacitor.config.ts}` + generated `apps/android/android/` (signing block in `app/build.gradle` reading `ANDROID_KEYSTORE_PATH`, `ANDROID_KEYSTORE_PASSWORD`, `ANDROID_KEY_ALIAS`, `ANDROID_KEY_PASSWORD`), `apps/desktop/{package.json,src/main.ts,src/preload.ts,electron-builder.yml,tsup.config.ts}`, `.github/workflows/{build.yml,ci.yml,release.yml}`, `scripts/package-server.sh`, test `apps/desktop/test/modes-folder.test.ts`.

**Interfaces:** Capacitor `appId APP_ID`, `appName APP_NAME`, `webDir "../client/dist"`, `server.androidScheme "https"`. Electron: `app://` protocol serving `client/dist`; preload exposes `window.warforgeDesktop = { getModeFiles(): Promise<Record<string, Record<string,string>>>, openModesFolder(): Promise<void> }`; `ensureModesFolder(documentsDir: string, bundledDir: string): string` copies bundled modes to `<Documents>/War-Forge/modes` on first run only. electron-builder: NSIS, `appId`, `productName "War-Forge"`, modes as `extraResources`. Workflows: `build.yml` (`on: workflow_call`) jobs `check` (ubuntu, Node 24, `npm ci`, `npm run check`), `server-package` (`bash scripts/package-server.sh` → `warforge-server-linux-x64.tar.gz`), `android` (Temurin 21; `npm run build -w apps/client`; `npx cap sync android`; if secret `ANDROID_KEYSTORE_BASE64` → `assembleRelease` else `assembleDebug`; artifact `War-Forge-<version>.apk`), `windows` (windows-latest; `npm run dist -w apps/desktop`; artifact `War-Forge-Setup-<version>.exe`); `ci.yml` calls it on push/PR; `release.yml` calls it on tags `v*` and publishes a GitHub Release with the three files (`softprops/action-gh-release@v2`). `package-server.sh` bundles `bin/node` (latest Node 24 linux-x64 from nodejs.org, version resolved from `index.json`), `bin/caddy` (pinned Caddy release, linux_amd64), `app/{server.js,cli.js,public/}`, `modes/`, `installer/`, `VERSION`.

- [ ] **Step 1: Test.** `ensureModesFolder` on a temp dir copies `crowns-and-blades/*.yaml` once and does not overwrite an edited file on the second call.
- [ ] **Step 2:** Run → FAIL. **Step 3:** Implement packaging and workflows. **Step 4:** Run test → PASS; `bash -n scripts/package-server.sh`; `npx cap sync android` succeeds locally (`ELECTRON_SKIP_BINARY_DOWNLOAD=1` for installs). Commit `build: android, windows, ci and release pipelines`.
- [ ] **Step 5:** Push branch; verify on GitHub that all four jobs of `ci.yml` are green and the three artifacts exist. Fix until green.

### Task 19: Server installer

**Files:** `installer/server/{install.sh,update.sh,warforge,warforge.service,warforge-caddy.service,warforge-backup.service,warforge-backup.timer,Caddyfile.tmpl,config.example.yaml,test-install.sh}`.

**Interfaces:** `sudo ./install.sh` (interactive) or non-interactive with `--non-interactive` and env `WF_DOMAIN`, `WF_ADMIN_EMAIL`, `WF_ADMIN_PASSWORD`, `WF_ADMIN_NAME`, optional `WF_SMTP_HOST/PORT/SECURE/USER/PASSWORD/FROM`; test flags `--prefix <dir>` (all paths under it) and `--skip-system` (no useradd, systemctl, ufw, port checks). Layout per spec §5.7: `/opt/warforge/{bin,app,installer}`, modes `/opt/warforge/modes` (never overwritten; package copy to `/opt/warforge/modes-default/`), data `/var/lib/warforge`, config `/etc/warforge/config.yaml` (mode 640, owner root:warforge), wrapper `/usr/local/bin/warforge` with `status | logs | update <pkg> | backup | restore <file> | configure-mail | reset-password <email> | validate-modes | version`. Backup timer daily 03:30, keeps 14 files. UFW allows 22, 80, 443. Re-running keeps existing config and data.

- [ ] **Step 1: Test script `test-install.sh`:** runs `install.sh --non-interactive --skip-system --prefix $TMP` with `WF_DOMAIN=campaign.example.com`, then asserts: config exists and contains `publicUrl: https://campaign.example.com`; Caddyfile contains `campaign.example.com {`; `modes/crowns-and-blades/rules.yaml` exists; second run with an edited `rules.yaml` keeps the edit; admin exists (`node app/cli.js` login check against the prefix DB).
- [ ] **Step 2:** Run `bash installer/server/test-install.sh` → FAIL. **Step 3:** Implement scripts; `shellcheck installer/server/*.sh installer/server/warforge` clean (install `shellcheck-py` via pip if missing). **Step 4:** Run → PASS. Commit `feat(installer): ubuntu server installer`.

### Task 20: Setup guide (Markdown + PDF)

**Files:** `docs/guides/{server-setup.md,guide.css,server-setup.pdf}`, `scripts/build-guide.sh` (pandoc → HTML with `guide.css` → `google-chrome --headless --print-to-pdf`).

Content (English, numbered steps, screenshots not required): 1 What you need (Hetzner account, domain, ~€6/month — re-check current CX23 price and availability at writing time and cite the date), 2 Create the server (CX23 or CPX equivalent, Ubuntu LTS, SSH key creation on Windows with `ssh-keygen`, firewall note), 3 Point the domain (A/AAAA records to the server IP, wait for DNS), 4 Download and run the installer (`curl -L https://github.com/The-Coding-Facility/CamaingAPP/releases/latest/download/warforge-server-linux-x64.tar.gz`, `tar xzf`, `sudo ./warforge-server/installer/install.sh`), 5 E-mail (SMTP: what it is, options — the domain provider's mailbox or a transactional mail service; research current free tiers at writing time; SPF/DKIM records; `sudo warforge configure-mail`; test), 6 Editing game values (`/opt/warforge/modes/crowns-and-blades/*.yaml`, `sudo warforge validate-modes`, how campaigns pick up changes), 7 Updates and backups, 8 Installing the apps (APK: allow unknown sources; Windows: SmartScreen "More info → Run anyway"), 9 Optional: Android signing secrets in GitHub (`keytool` command, four secrets), 10 Troubleshooting (`warforge status`, `warforge logs`).

- [ ] **Step 1:** Write `server-setup.md` with every command copied from Tasks 18–19 (no invented flags). **Step 2:** `bash scripts/build-guide.sh` → `server-setup.pdf` exists, opens, ≤ 12 pages; read the PDF pages back and check that no command is cut off. **Step 3:** Commit `docs: server setup guide`.

### Task 21: End-to-end smoke tests and first release

**Files:** `e2e/{playwright.config.ts,local.spec.ts,remote.spec.ts}`, root script `e2e`.

- [ ] **Step 1: `local.spec.ts`** (viewport 390×844, `channel: "chrome"`, against `vite preview`): Start → Play locally → Start campaign → wizard with 2 local players, 50 hexes → Atlas visible → tap a neighbor of the capital → Move here → AP shows 2 → Next round → "Round 2". Screenshots `e2e/screenshots/local-*.png`.
- [ ] **Step 2: `remote.spec.ts`** (server started on a temp data dir with built client): user A registers, creates campaign, reads invite code; user B (new context) registers, joins; A starts; B plans a move and taps Ready; A taps Next round; B sees round 2. Repeat key screens at 1440×900.
- [ ] **Step 3:** Run `npm run e2e` → PASS. Look at the screenshots (phone + desktop, both themes) and fix layout faults.
- [ ] **Step 4:** Commit `test: e2e smoke`; push; when CI is green, tag `v0.1.0`, push the tag, verify the GitHub Release lists APK, Windows installer and server package.
