# Stage 2 — Economy (v0.2.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Population, resources, buildings + extensions, production, research and the world market for *Crowns and Blades*, playable on the server and in Test mode, released as v0.2.0.

**Architecture:** Rules stay in the pure engine (`packages/engine`): new commands for building, staffing, research, roads, capital upgrades and market trades, and new end-of-round steps for construction, research, production, harvest, food, population and market drift. All numbers come from the mode YAML files, which get strict schemas. The client gets an Economy tab (realm + local economy, build panel), a Research tab and a Market tab behind a "More" sheet.

**Tech Stack:** as stage 1 (TypeScript, zod, Vitest, Fastify, React, Playwright).

**Spec:** `docs/superpowers/specs/2026-12-07-campaign-app-design.md` (§8 tabs, §9.5 pipeline, §9.8 population, §9.9 resources + market, §9.10 buildings, §9.11 research, §9.12 abilities, §9.19 prestige, §14 stage 2).

## Global Constraints

- Every number a player might want to tune lives in YAML (`rules.yaml`, `buildings.yaml`, `research.yaml`, `resources.yaml`); unknown values are marked `# TEMPORARY`.
- A broken YAML edit is rejected with file + line; the last valid mode stays active (stage-1 behaviour).
- Engine functions stay pure and deterministic; randomness only through `state.rng`.
- Campaigns saved by v0.1 (server DB and Test-mode IndexedDB) must keep loading: missing new state fields get defaults.
- Players never receive another player's resources, staffing, construction queues or research.
- Building, recruiting and trading cost resources only (0 AP) (spec §9.5).
- English identifiers and data; UI English with German translation; no protected franchise terms.

## Review Focus

1. Not enough food, gold or inputs → stocks never go negative (except gold, which may go negative and then blocks moves), buildings without inputs produce nothing instead of a partial result.
2. Population above the cap (housing lost) → idle people leave first, then workers; staffed buildings without workers stop producing.
3. A campaign saved by v0.1 opens after the update (state without the new fields).
4. A player's view never contains another player's staffing, construction progress, research or forecast; the host sees everyone's resources.
5. Buying/selling many units at once uses the per-unit price steps and clamps, so splitting one big trade into small ones gives the same total.

---

### Task 1: Mode schemas for buildings, research and economy rules

**Files:** `packages/modes/src/schemas.ts`, `types.ts`, `load.ts`; `modes/crowns-and-blades/{rules.yaml,buildings.yaml,research.yaml}`; tests `packages/modes/test/*`.

**Interfaces — Produces:** `ModeData.buildings: Record<string, BuildingDef>`, `ModeData.research: Record<TierId, ResearchTier>`, `ModeData.rules.economy`, helper `researchNode(mode, id)`.

- `BuildingDef { name, slot (default true), keywords[], cost: Record<res,num>, upkeep: { population?, foodPerRound?, …per-resource per round }, buildTime (int ≥0), effect: Effect, requires: nodeId|null, extensions: Record<id, ExtensionDef>, levels? (capital only) }`; `ExtensionDef` like BuildingDef without levels/extensions, `buildTime` default from `rules.economy.extensionBuildTime`.
- `Effect` known keys (all optional): `produces`, `consumes` (per round), `foodPerYear`, `prestigePerYear`, `goldPerRound`, `prestigePerRound`, `researchPerRound`, `populationCap`, `productionBonusPct`, `farmOutputBonusPct`, `mineOutputBonusPct`, `extraSlots`, `storageBonusPct`, `workersPerMineBuilding`, `road`; unknown keys are kept (later stages) but must be number/boolean/string/record.
- Capital `levels` with `cost`, `populationCap`, `researchPerRound`, `goldMax`, optional `branch`.
- Research tiers: `{ name, requires: capitalLevel | tierId, groups: { name, exclusive?, nodes: { cost, name, unlocks[] } } }`.
- `rules.economy`: `foodPerPopulation 1`, `growthEveryRounds 2`, `growthEveryRoundsSpring 1`, `starvation { shrinkPerRound 1, goldPenaltyAfterRounds 5, goldPenaltyPer10Pop 20 }`, `maxExtensions 2`, `extensionBuildTime 1 # TEMPORARY`, `capitalUpgradeTime 1 # TEMPORARY`, `market { stepPct 2, driftPct 10 }`, `harvestSeason autumn`.
- Cross-checks (errors with file+line): every `requires` / `unlocks` target exists; every resource id in cost/upkeep/produces/consumes exists in resources.yaml; capital levels referenced by research tiers exist.
- Fix data inconsistencies found by the cross-checks (e.g. `iron` vs resource ids) in the YAML.
- [ ] Tests: shipped mode validates; a building with unknown resource id → error naming `buildings.yaml` and a line; unknown research `requires` → error; `rules.economy` defaults present.
- [ ] Implement, run `npx vitest run packages/modes modes`, commit `feat(modes): building, research and economy schemas`.

### Task 2: Economy state, migration and calculator

**Files:** `packages/engine/src/{types.ts,economy.ts,migrate.ts,game.ts}`; tests `packages/engine/test/economy.test.ts`.

**Interfaces — Produces:**
- `BuildingInstance` gains `id: string`, `roundsLeft?: number` (under construction while > 0), `pendingExtensions?: { id: string; roundsLeft: number }[]`, `off?: string[]` (keys switched off: `"self"` or extension ids).
- `PlayerState` gains `research: { done: string[]; pending: string[] }`, `capitalUpgrade?: { level: string; roundsLeft: number }`, `growthTimer: number`, `starvingRounds: number`.
- `GameState` gains `market: Record<resourceId, number>` (current prices).
- `migrateState(state, mode): GameState` fills all defaults (ids `b<n>` for old buildings); called at the start of `applyCommand`, `endRound`, `projectFor`.
- `economyOf(state, mode, playerId): Economy` with `population { total, cap, workersNeeded, workers, idle, army }`, `perRound: Record<res, { in: Source[]; out: Source[]; net }>` (`Source { label, fieldId?, amount }`), `harvest: Record<res, number>` (next harvest), `researchPerRound`, `goldMax`, `slots(fieldId) { total, used }`.
- Rules: workers are assigned in field order then building order; a staffed building/extension without enough idle people is "understaffed" and produces nothing; Support of the Working Class (ability) −1 worker (min 1) per staffed resource building; industrial quarter +25 % production in its hex; windmill +25 % farm output in its hex; deep shaft +50 % mine output; rail network −1 worker per mine building in its hex (min 1); Royal Interest +10 % gold income; storage yards raise gold max by `storageBonusPct` each.
- [ ] Tests: start state economy (pop 20, cap 30 + 5 per settlement, research 10/round); a staffed farm needs 4 workers; understaffed farm produces nothing; windmill bonus; a v0.1 state without new fields migrates and computes.
- [ ] Implement, commit `feat(engine): economy model and state migration`.

### Task 3: Economy commands

**Files:** `packages/engine/src/commands.ts` (+ `commands-economy.ts`), `packages/shared/src/api.ts` (CommandSchema); tests `packages/engine/test/economy-commands.test.ts`.

**Interfaces — Produces:** commands `build { fieldId, buildingId }`, `extend { fieldId, instanceId, extensionId }`, `demolish { fieldId, instanceId, extensionId? }`, `setStaffed { fieldId, instanceId, key, on }`, `upgradeCapital { level }`, `research { nodeId }`, `road { fieldId, build: boolean }`, `trade { resourceId, amount, side: "buy" | "sell" }`. Error codes: `NOT_YOUR_FIELD`, `NOT_CLAIMED`, `NO_SLOT`, `RESEARCH_REQUIRED`, `NOT_ENOUGH_RESOURCES`, `MAX_EXTENSIONS`, `ALREADY_BUILT`, `UNKNOWN_BUILDING`, `CAPITAL_LEVEL`, `TIER_LOCKED`, `ALREADY_RESEARCHED`, `EXCLUSIVE_CHOSEN`, `NOT_TRADABLE`, `SALE_ONLY`, `NOT_ENOUGH_GOLD`.
- Costs are paid at once; build time = `ceil((buildTime + terrain.buildTimeDelta) × terrain.buildTimeMultiplier)`, min 0 (0 = ready at once); slots = terrain `slots + bonusSlots` + `extraSlots` of grand sites; settlement/capital/embassy/road need no slot; embassy is refused in stage 2 (`STAGE_LOCKED`).
- Research: tier unlocked when the capital level (or a higher one on the path) is reached; exclusive group allows one node; applied branch nodes need the chosen applied science; cost in research points paid at once, node is *pending* until the next round starts.
- Market: price per unit starts at the current price and moves `stepPct` % per unit (up when buying, down when selling), each unit price rounded to whole gold, clamped to min/max; selling adds Market Influence +4 gold per unit if the player has it; `saleOnly` cannot be bought; non-tradable refused.
- [ ] Tests per command incl. every error code above, price math (buy 10 = sum of 10 stepped prices; split trades equal one trade), gold may not go negative through purchases.
- [ ] Implement, commit `feat(engine): build, research, roads, capital and market commands`.

### Task 4: End-of-round economy pipeline

**Files:** `packages/engine/src/round.ts` (+ `round-economy.ts`); tests `packages/engine/test/round-economy.test.ts`.

Order inside `endRound` after moves/control (spec §9.5 steps 5–7, 10): production & upkeep per round → harvest (first round of `harvestSeason`) → food consumption & starvation → construction / extension / capital upgrade progress → research completion → population growth / shrink / over-cap → prestige (claimed fields + buildings), clamps (prestige 200, gems 100, plunder 200, gold max) → market drift `driftPct` toward start → AP refresh (existing).
- Food: consumption `foodPerPopulation × population` + building food upkeep. If short: stock 0, population −`shrinkPerRound` (instead of growth), `starvingRounds += 1`; after `goldPenaltyAfterRounds` rounds in a row: −`goldPenaltyPer10Pop` gold per started 10 population each round; Emergency Rations delays both by 2 rounds.
- Growth: +1 when `growthTimer` reaches the interval (spring interval in spring), only below cap; timer resets when at cap ("timer starts when the cap rises").
- Over cap: population drops to cap (idle first, then workers — buildings become understaffed automatically).
- Events (visible to the owner): `constructionDone`, `researchDone`, `capitalUpgraded`, `harvest`, `starving`, `populationChanged`.
- [ ] Tests: one round of a farm with workers in spring (no harvest) and in the first autumn round (60 food; +25 % with windmill); food shortage shrinks population and later costs gold; construction 2 rounds; research pending → done next round; over-cap; market drift; prestige cap.
- [ ] Implement, commit `feat(engine): economy round pipeline`.

### Task 5: Projection of the economy

**Files:** `packages/engine/src/project.ts`; tests `packages/engine/test/project-economy.test.ts`.

**Interfaces — Produces:** `PlayerView.me.economy: Economy`, `me.research`, `me.capital { level, upgrade? }`; own `FieldView.buildings` carry `id`, `roundsLeft`, `pendingExtensions`, `off`; foreign visible fields carry only `typeId`, `level`, `extensions`; `PlayerView.market: { prices, start }`; host view `players[].resources`, `players[].research.done.length`, `players[].population`.
- [ ] Tests: player view has no foreign `off`/`roundsLeft`/research/resources; host view lists every player's resources; market prices public.
- [ ] Implement, commit `feat(engine): economy in player and host views`.

### Task 6: Server and Test-mode wiring

**Files:** `packages/shared/src/api.ts`, `apps/server/test/economy.test.ts`, `apps/client/test/local.test.ts`.

- [ ] API test: player builds a farm without research → 422 `RESEARCH_REQUIRED`; buys wood on the market → gold drops, view shows new price; after next round population/resources changed; a v0.1 state JSON stored in the DB still opens.
- [ ] Test mode: same commands through the local backend.
- [ ] Commit `feat(server): economy commands over the api`.

### Task 7: Client — Economy tab, build panel, "More" menu

**Files:** `apps/client/src/campaign/{TabBar.tsx,MoreSheet.tsx,EconomyTab.tsx,BuildPanel.tsx,CampaignScreen.tsx}`, `map/FieldSheet.tsx`, `i18n/{en,de}.json`; tests `apps/client/test/economy.test.tsx`.

- Phone tabs: Overview · Atlas · Economy · More (More: Research, Market, Players (host), Settings). Wide screens show all tabs.
- Economy (player): *Realm* — every resource with stock, net per round (green/red), next harvest; tap a resource → sources and sinks. *Local* — own fields with buildings, extensions, workers, production, construction progress; staffing switches; Build / Extend / Demolish / Road buttons open the build panel.
- Build panel: available buildings/extensions with cost, time, workers, effect; disabled ones show why (research, slot, resources).
- Economy (host): table of all players with population and resources; tap → that player's view (local Test mode) or details.
- Field sheet: "Build here" on own claimed fields.
- [ ] Tests: forecast shows red for a negative net; build panel shows "Research required" for a locked farm; building sends the `build` command.
- [ ] Commit `feat(client): economy tab and build panel`.

### Task 8: Client — Research and Market tabs, overview additions

**Files:** `apps/client/src/campaign/{ResearchTab.tsx,MarketTab.tsx,OverviewTab.tsx}`, i18n; tests `apps/client/test/research-market.test.tsx`.

- Research: tiers as book chapters (Fantasy) / tech-tree panels (Sci-Fi); node states done / pending / available / locked (with reason); spend points; exclusive group and applied branch shown clearly.
- Market: price list with trend vs start, buy/sell with amount stepper and live total (same price math as the engine, imported), sale-only marked.
- Overview: player — resource forecast in green/red, research count; host — everyone's research level.
- [ ] Tests: researching a node sends `research`; buy total equals engine price function; sale-only has no Buy.
- [ ] Commit `feat(client): research and market`.

### Task 9: E2E, version 0.2.0, docs

**Files:** `e2e/*.spec.ts`, version in `package.json` files and `APP_VERSION`, `README.md`.

- [ ] E2E Test mode: open Economy → Market: buy wood → gold drops; Research tab: node "Housing" (25) not affordable at start, after rounds becomes available; screenshots phone + desktop both themes; look at them and fix layout faults.
- [ ] Bump to 0.2.0, `npm run check`, e2e, installer test, push, CI green. Release tag v0.2.0 by the owner (tag push is blocked from this session).
