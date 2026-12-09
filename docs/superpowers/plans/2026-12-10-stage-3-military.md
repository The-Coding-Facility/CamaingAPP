# Stage 3 — Military (v0.3.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Armies with real rosters, recruitment, merge/split, supply, battles with an intermission, dice, injuries, rewards, merchants, tactical advantage and a battle window — playable on the server and in Test mode.

**Architecture:** The engine stays pure and deterministic. Soldiers live inside forces; the round pipeline pauses in a new *intermission* phase while battles are open and continues when the host presses *Next round* again. Player battle actions are ordinary commands (allowed in intermission); host-only actions are a new `applyHostCommand`. The client gets an Armies tab, a minimizable battle window and a merchant window in the Market tab.

**Tech Stack:** unchanged (TypeScript strict ESM, Vitest, zod, Fastify 5, React 19, Playwright).

**Spec:** `docs/superpowers/specs/2026-12-07-campaign-app-design.md` (§8, §9.5, §9.8, §9.9 supply, §9.13, §9.14, §9.15 military traits, §9.18, §9.20; §14 stage 3)

## Global Constraints

- Display name only from the constant; neutral names; no Games Workshop / Lucasfilm terms anywhere.
- Code, identifiers, data and installer files in English; UI English default + German; every new UI string in `en.json` and `de.json`.
- Undecided values in YAML carry `# TEMPORARY` with a plausible value.
- docx wins over Trello. Recruitment time: `< 100 gold → 1 round; +1 per further 100` (350 → 4).
- Dice: every roll has a server-side **Roll** button and a manual field; manual entry refused when `settings.lockManualDice`.
- Saved games of v0.1 and v0.2 must still open (state version 3 migration; mode snapshot format 3).
- Engine never mutates its input; hidden information never leaves `projectFor` for the wrong viewer.
- Phone tab bar: *Overview · Atlas · Armies · Economy · More* (spec §8).

## Review Focus

1. A player never sees another player's roster, supply, recruitment or merges — except the enemy roster of a battle the player is involved in.
2. A round with battles never runs economy/growth twice (pause in intermission, then continue exactly once).
3. Manual dice refused when the host locked manual entry; server rolls are deterministic for the same state.
4. v0.2 saves (forces with `characters`/`units` counts) open and play.
5. A battle where one side retreats or has no defenders never leaves forces on the same field as an enemy after the round.

---

### Task 1: Mode data and schemas

**Files:** `packages/modes/src/{schemas,types,load}.ts`, `modes/crowns-and-blades/{units,battle,merchants,factions,rules}.yaml`, fixtures, `packages/modes/test/military-data.test.ts`

**Interfaces — Produces:** `ModeData.units` (`types[id]: {name, shape?, baseLimit}`, `population {character, perTenModels, minPerUnit}`, `recruitment {goldPerRound: 100, minRounds: 1}`, `supply.goods[id]: {name, character, perModel, siege, bonus: Localized}`, `supply.streakForBonus: 3`, `startForces[]: {name, soldiers[]: {kind, name, typeId, models, points}}`), `ModeData.battle` (typed: fieldSizes, tacticalAdvantage, retreat, reinforcement, unavailableRoundsBelowHalf, rewards, plunder, takeOverOrPlunder, neutralCamp, injuries), `ModeData.merchants` (typed A/B/C, `items[]` for B: `{name, cost, chance, description, equippableFor[]}`, basePrices), faction `traits[].effects` (open record of numbers/booleans), `MODE_DATA_FORMAT = 3`.

- [ ] Test: shipped mode validates; `units.startForces[0].soldiers` non-empty; unknown unit type in a limit or start soldier is a line-numbered error; `battle.injuries.character.twoD6` has keys 2–12; merchant B items parse.
- [ ] Implement schemas (strict), move `startForces` from rules.yaml to units.yaml (rules schema drops it), add values (TEMPORARY where undecided): base limits infantry 4, cavalry 1, monster 0, mage 0, siege_engine 0, character 3; potions as fifth supply good (character 1, perModel 0.1, siege 0).
- [ ] Faction trait effects in YAML: chaos_1 `foodConsumptionPct: -50`, `prestigePerBattle: 1`; chaos_4 `tacticalAdvantageAttack: 1`, `factionResourcePerKill: 1`; humans_1 `recruitRoundsDelta: -1`, `factionResourcePerBattle: 1`; humans_2 `farmOutputPct: 25`, `cavalryRecruitRoundsDelta: -1`; orcs `plunderMultiplier: 2`, `productionPct: -25`; rats `growthEveryRounds: 1`, `foodConsumptionPct: 25`; undead_1/undead_2 `noFood: true`; undead_2 `factionResourcePerKill: 1`; dwarfs `industryOutputPct: 25`, `growthEveryRounds: 3`, `farmOutputPct: -25`.
- [ ] Commit `feat(modes): military data`.

### Task 2: Roster state, migration, population and traits in the economy

**Files:** `packages/engine/src/{types,migrate,army,economy,vision,project,game}.ts`, tests `army.test.ts`, `economy.test.ts`

**Interfaces — Produces:**
```ts
interface Soldier { id: string; kind: "character" | "unit"; name: string; typeId: string; heroType?: string; models: number; points: number;
  equipment: Gear[]; skills: Gear[]; notes?: string; unavailableRounds?: number; wounds: Wound[]; experience?: number }
interface Gear { name: string; description: string }
interface Wound { roll: number; text: string /* "2d6:<n>" */; roundsLeft: number | null }
interface ForceState { id; ownerId; name; fieldId; soldiers: Soldier[]; plannedPath; movesThisRound; supply: Record<string, { on: boolean; streak: number }> }
GameState.version: 1 | 2 | 3; recruitments: Recruitment[]; merges: Merge[]; battles: Battle[]; merchants: MerchantOffer[]; battleHistory: Record<FieldId, number /* last attacked round */>
PlayerState.items: Gear & { equippableFor: string[] }[]
```
`newId(state, prefix)`, `soldierPopulation(mode, s)`, `armyPopulation(state, mode, pid)`, `forceShape(soldiers)`, `forcePoints(force, onlyAvailable)`, `traitEffect(state, mode, pid, key): number` (sum over faction traits), `unitLimits(state, mode, pid): Record<type, {limit, used}>`.

- [ ] Tests: 33 models → 12 population, 5 → 4, character 1; economy `population.army` and idle subtract the army; over-cap removes random units (never characters) when army > population; v0.2 state with `characters: 1, units: 2` migrates to 3 soldiers; shapes circle/triangle/square from kinds; vision range 2 only for forces with a character; trait effects: chaos_1 eats half food, dwarfs grow every 3 rounds, orcs −25 % production.
- [ ] Implement; `createGame` builds start forces from `units.startForces`.
- [ ] Commit `feat(engine): rosters, army population and faction traits`.

### Task 3: Army commands and round progress

**Files:** `packages/engine/src/{army-commands,round-army}.ts`, `commands.ts`, `round.ts`, `packages/shared/src/api.ts`, tests `army-commands.test.ts`, `round-army.test.ts`

**Interfaces — Produces:** commands `recruit {fieldId, siteId, soldier: NewSoldier}`, `cancelRecruit {recruitmentId}`, `split {forceId, soldierIds, name}`, `merge {fieldId, soldierIds, name}`, `cancelMerge {mergeId}`, `setSupply {forceId, good, on}`, `renameForce {forceId, name}`; `recruitRounds(state, mode, pid, typeId, points)`, `recruitmentSites(state, mode, pid)`, `recruitBlocker(...)`; error codes `NOT_A_SITE, SITE_BUSY, NAME_TAKEN, LIMIT_REACHED, STARVING, NOT_ENOUGH_POPULATION, NOT_ENOUGH_GOLD, MERGING, HAS_ORDERS, NOT_SAME_FIELD, EMPTY_SELECTION`.

- [ ] Tests: 350 gold → 4 rounds, 99 → 1, humans_1 −1 (min 1); cancel refunds fully; one recruitment per site, two outposts on a field recruit in parallel; names unique per player across soldiers and recruitments; limits count recruitments; starving blocks recruitment; split creates a force with the picked soldiers; merge takes one round and blocks moves of the involved forces; recruit finishes into a new force on the site's field; supply pays per round and raises the streak, missing goods reset it; mass_arrows halves arrow cost; wounds and unavailable rounds count down; healing bonus and potions speed healing.
- [ ] Commit `feat(engine): recruitment, merge, split and supply`.

### Task 4: Battles from moves; intermission

**Files:** `packages/engine/src/{battle,round}.ts`, `commands.ts`, tests `battle-create.test.ts`

**Interfaces — Produces:**
```ts
interface BattleSide { playerId: PlayerId | "neutral"; role: "attacker" | "defender"; forceIds: ForceId[]; from: Record<ForceId, FieldId>; points: number; advantage: number; retreated?: boolean }
interface Battle { id; round; fieldId; sides: BattleSide[]; reports: Record<PlayerId, BattleReport>; result?: { winner: PlayerId | "neutral" | "draw"; outcomes: Record<string, Outcome> };
  fates: Record<string /*soldierId*/, { d?: number; twoD6?: number; done: boolean }>; choice?: "takeOver" | "plunder"; status: "open" | "decided" | "resolved" }
type Outcome = "survived" | "belowHalf" | "destroyed" | "fallen";
```
`endRound` → when battles arise: phase `"intermission"`, stop after step 1; `endRound` in intermission → `BATTLES_OPEN` unless all resolved, else run steps 4–11 once. `battleInfo(mode, battle)` → `{ totalPoints, size, terrainPieces, advantage per side with texts }`.

- [ ] Tests: move into a field with a foreign force → battle (mover attacks, occupant defends); move into an empty enemy-claimed field → battle with owner as defender plus reinforcements within 3 (6 if attacked within 3 rounds); neutral field: fewer points defends, three hostile players → smallest defends; attacking a camp → neutral side with 400 points; peaceful moves still apply; phase intermission; economy not run until continue; continuing twice impossible; battlefield size table; advantage: palisades +1 defender, chaos_4 +1 attacker, starving −2.
- [ ] Commit `feat(engine): battles and intermission`.

### Task 5: Battle resolution, dice, rewards, host commands

**Files:** `packages/engine/src/{battle-commands,host-commands}.ts`, tests `battle-resolve.test.ts`, `host-commands.test.ts`

**Interfaces — Produces:** player commands `retreat {battleId}`, `reportBattle {battleId, winner, outcomes}`, `rollFate {battleId, soldierId, value?}`, `battleChoice {battleId, choice}`; `applyHostCommand(state, mode, cmd)` with `decideBattle {battleId, winner, outcomes}`, `rollFate {battleId, soldierId, value?}`, `editSoldier {forceId, soldierId, patch}`, `removeSoldier {forceId, soldierId}`; `HostCommand` type; codes `MANUAL_DICE_LOCKED, NOT_INVOLVED, ALREADY_DECIDED, BAD_ROLL, NOT_DECIDED`.

- [ ] Tests: matching reports decide, mismatch waits for the host; defender retreat free and attacker retreat costs 1 AP; fallen character D3=1 no effect, D3=2 then 2D6=2 dead, 2D6=4 eye injury 3 rounds; destroyed unit D6 1–2 removed, 3–4 half models + unavailable 2, 5–6 unavailable 1; manual value refused when locked; rewards (10 gold per destroyed enemy unit both sides, winner +10 gold +5 prestige, plunder 20/10/5, orcs ×2); winner on enemy field: take over (owner null, control 0) or plunder (buildings removed, plunder += 25 % of cost); winner attacker moves in, loser attacker stays; merchant offer when total points ≥ threshold; host edit notifies owner.
- [ ] Commit `feat(engine): battle results, dice and rewards`.

### Task 6: Merchants and projection

**Files:** `packages/engine/src/{merchant,project}.ts`, tests `merchant.test.ts`, `project-military.test.ts`

**Interfaces — Produces:** `MerchantOffer {id, playerId, type, expiresRound, lines: {id, resourceId?, item?, price, left}[]}`; command `merchantBuy {offerId, lineId, amount}`; views: `ForceView` + `soldiers: SoldierView[] | null`, `points`, `supply`; `PlayerView.battles: BattleView[]` (involved/host: full incl. enemy rosters; visible field only: `{id, fieldId, playerIds, limited: true}`), `me.recruitments`, `me.merges`, `me.items`, `me.merchants`, `me.unitLimits`, `me.recruitSites`.

- [ ] Tests: type A at half market price max 10; C two offers; B only when items exist; offers expire after the next round; projection: foreign force has no soldiers; involved battle shows enemy roster; uninvolved sees limited; host sees all.
- [ ] Commit `feat(engine): merchants and military views`.

### Task 7: Server and Test mode

**Files:** `packages/shared/src/api.ts`, `apps/server/src/campaigns/routes.ts`, `apps/client/src/backend/{types,remote,local}.ts`, tests `apps/server/test/military.test.ts`, `apps/client/test/local.test.ts`

**Interfaces — Produces:** `POST /campaigns/:id/host-commands {expectedRound, command}` (host only); `Backend.sendHostCommand(id, cmd, expectedRound)`; commands accepted in intermission; next-round in intermission continues the round.

- [ ] Tests: API recruit + next round produces a force; attack creates intermission (round number unchanged), reports + rolls resolve, next-round continues to round+1; host-commands refused for players; v0.2 save with old forces opens.
- [ ] Commit `feat(server): military over the api`.

### Task 8: Armies tab, recruit form, map

**Files:** `apps/client/src/campaign/{ArmiesTab,RecruitPanel,SoldierEditor}.tsx`, `TabBar.tsx`, `CampaignScreen.tsx`, `map/{FieldSheet,HexMap}.tsx`, i18n, tests `armies.test.tsx`

- [ ] Tests: recruit form sends `recruit` with name/type/models/points/equipment; recruitment rounds preview 350 → 4; split selection sends `split`; host sees every player's forces and edits a soldier via `editSoldier`; phone tabs Overview · Atlas · Armies · Economy · More.
- [ ] Commit `feat(client): armies tab and recruitment`.

### Task 9: Battle window, merchants, intermission UI

**Files:** `apps/client/src/campaign/{BattleWindow,MerchantPanel}.tsx`, `StatusStrip.tsx`, `ReadyButton.tsx`, `MarketTab.tsx`, `OverviewTab.tsx`, i18n, tests `battles.test.tsx`

- [ ] Tests: battle window lists battles smallest → largest; report form sends `reportBattle`; Roll button sends `rollFate` without value, manual field hidden when locked; host Finish-round disabled while battles are open; merchant purchase sends `merchantBuy`; uninvolved player sees the limited notice.
- [ ] Commit `feat(client): battle window and merchants`.

### Task 10: e2e, version 0.3.0, docs, CI, preview

- [ ] e2e: Test mode — recruit, next round, attack, intermission, both reports, rolls, finish round; screenshots both themes phone + desktop.
- [ ] Version 0.3.0 everywhere; README table row; push; CI green; republish the Test preview.
- [ ] Commit `chore: version 0.3.0`.
