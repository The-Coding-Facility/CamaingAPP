# Stage 11 — Burning Worlds Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Version 0.11.0 with the lean game mode Burning Worlds (Credits only, one building per field, no
settlements, no diplomacy, research paid with Credits, hideout levels, placeholder faction abilities).

**Architecture:** The engine learns that food, population, prestige, research points and the settlement are optional
(a mode that does not list them never touches them), research may be paid in another resource, and diplomacy and
merchants can be switched off in the data. The new mode is data only. The client hides what a mode lacks.

**Tech Stack:** TypeScript (engine, modes, server, React client), Vitest, Playwright, YAML.

**Spec:** `docs/superpowers/specs/2026-12-15-stage-11-burning-worlds-design.md`

## Global Constraints

- Code, data, docs in English; UI texts in English and German with identical keys; replies to the owner in German.
- Neutral names only; the repo-wide denylist (`modes/test/denylist.test.ts`) gains the source game's words.
- Undecided values carry `# TEMPORARY`.
- Crowns and Blades and Starfall behave exactly as before (their tests stay green unchanged).
- Saves from 0.10.x load (no state format change unless needed; then a migration).

## Review Focus

1. A Crowns and Blades or Starfall round produces exactly what it did before (no optional-resource branch changes them).
2. A Burning Worlds realm never shows or stores food, population, prestige or research points — not after a battle
   (prestige rewards), a mission, an event or a merge.
3. Claiming in Burning Worlds creates no building, and the claimed field still counts as owned for income, vision and
   victory.
4. With diplomacy off, every diplomacy command is refused and no page offers it.
5. Research in Burning Worlds costs Credits and cannot be paid with research points.

---

### Task 1: Optional resources, no settlement, research currency (engine)

**Files:** `packages/engine/src/{economy,round-economy,round,commands,army-commands,embassies,battle-commands,wagon,economy-commands,project,victory}.ts`, `packages/modes/src/{schemas,load}.ts`; test `packages/engine/test/lean-mode.test.ts`.

**Interfaces — produces:** `hasResource(mode, id): boolean` (engine), `researchCurrency(mode): string`,
schema keys `rules.research.currency` (default `"research_points"`), capital level `goldPerRound` (default 0),
`FactionSchema.resource` optional.

- [ ] Test (`lean()` = Crowns and Blades without food, population, prestige, research_points, settlement; research
  currency gold): claiming adds no building; three rounds run and the realm holds only mode resources; recruiting needs
  no population; research costs gold; battle prestige never appears; the view lists only mode resources; capital level
  `goldPerRound` is paid.
- [ ] Implement; Crowns and Blades / Starfall suites unchanged.

### Task 2: Switches — diplomacy and merchants off (engine, modes)

**Files:** `packages/modes/src/schemas.ts`, `packages/engine/src/{commands,diplomacy,merchants*}.ts`; tests in `lean-mode.test.ts`.

- [ ] Test: `diplomacy.enabled: false` → every diplomacy command throws `DIPLOMACY_OFF`; `merchants.enabled: false` →
  no merchant after a big battle.
- [ ] Implement (`enabled` defaults true).

### Task 3: Burning Worlds data

**Files:** `modes/burning-worlds/*.yaml` (20), `modes/burning-worlds/logic/index.ts`, `modes/logic.ts`,
`modes/test/denylist.test.ts`; tests `packages/modes/test/burning-worlds.test.ts`, `packages/engine/test/burning-worlds-game.test.ts`.

- [ ] Tests: loads; resources = gold only; no building has extensions; every passable terrain has 1 slot and 0 bonus
  slots; no settlement; hideout uses the slot and has 3 levels; research costs Credits; factions have placeholder
  abilities; diplomacy and merchants off; edicts, abilities, operations empty; signs known; a 3-player game runs 8
  rounds with builds, research, recruiting, a claim and a move.
- [ ] Write the data.

### Task 4: Screens follow the mode

**Files:** `apps/client/src/campaign/{CampaignScreen,StatusStrip,OverviewTab,EconomyTab,ArmiesTab,ResearchTab,LogsTab,MarketTab}.tsx`, i18n; test `apps/client/test/burning-worlds.test.tsx`.

- [ ] Test: no Diplomacy, Edicts, Abilities or Market page; no food, population, prestige or research-point line on
  overview, economy, armies; research costs shown in Credits and researchable with Credits; Crowns and Blades still
  shows all pages.
- [ ] Implement.

### Task 5: Content, guide, release

- [ ] Update note v0-11-0, handbook entry `burning-worlds`, roadmap; guide section 8 + PDF; README; version 0.11.0;
  `e2e/stage11.spec.ts`; rulings doc; full check, build, size, e2e.
