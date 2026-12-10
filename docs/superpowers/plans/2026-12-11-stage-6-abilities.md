# Stage 6 — Abilities & start missions Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** v0.6.0 — grouped campaign menu, research path decision, parchment Fantasy map, abilities as real rules, start missions.

**Architecture:** Mode data format 5 types `abilities.yaml` and adds `missions.yaml` plus ability numbers in `rules.yaml`. The engine (state version 5) gains ability cooldowns, realm bans (rumors, ceasefires), free moves per force and mission offers; every rule lives in the engine so server and Test mode agree. The client regroups the tab bar, adds an Abilities sub-tab, mission cards and a parchment SVG layer.

**Tech Stack:** TypeScript strict ESM, zod, Vitest, React 19, i18next, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-11-stage-6-abilities-design.md` (and main spec §9.12, §9.21).

## Global Constraints

- Neutral names only; code, data and docs in English; UI English with complete German (`en-game.json`/`de-game.json` for game texts, identical keys).
- Undecided numbers carry `# TEMPORARY` in mode files.
- Engine pure and deterministic (seeded RNG in state); errors are `RuleError(code)` with a translation `rules.<CODE>`.
- State version 5 via `migrateState`; saves of 0.1–0.5 open in 0.6. `MODE_DATA_FORMAT = 5`; old snapshots are refreshed by the existing format check.
- Projection: players never see other realms' mission offers or chosen missions.
- First download (entry chunk) stays under 500 kB (`npm run size -w apps/client`).
- Commit only after `npm run check` passes.

## Review Focus

1. A player whose rumor ban is active cannot trade — also through `merchantBuy`? (No: merchants are not the world market; only `trade` is barred.)
2. Ceasefire must stop a march that was planned before the ceasefire started (execution at round end), not only new plans.
3. Forced March twice in one round, or on a unit/horde, or without prestige, is refused; free moves reset at round end.
4. A player must not see another player's offered or chosen mission (projection), but the host sees all.
5. Old campaigns (state v4, mode format 4) load without errors and get empty ability/mission state.

---

### Task 1: Mode data — abilities, missions, ability rules (format 5)

**Files:** Modify `packages/modes/src/{schemas.ts,load.ts,types.ts}`, `modes/crowns-and-blades/{abilities.yaml,rules.yaml}`, Create `modes/crowns-and-blades/missions.yaml`, Modify `apps/client/src/backend/bundled-modes.ts` (no change if glob picks *.yaml), Test `packages/modes/test/abilities-missions.test.ts`.

**Interfaces — Produces:**
- `AbilitySchema = { name, text, cost: Record<string,number> | null, cooldown: int|null, rounds?: int }` → `ModeData.abilities: Record<string, AbilityDef>`.
- `MissionSchema = { name, story, objective: LocalizedText, reward: Record<string,number>, penalty: Record<string,number>, deadlineRounds: int|null }` → `ModeData.missions: Record<string, MissionDef>`.
- `rules.abilities = { researchPointsPerGold: number, prestigeResearchPrice: number, spyNetworkRange: int, diversionPct: number, enemyLandHealingPct: number }`.
- `MODE_FILES` gains `"missions"`; `MODE_DATA_FORMAT = 5`.

- [ ] Test: shipped mode loads; `abilities.forced_march.cost` = `{prestige:15}`, cooldown 1; `spread_rumors.rounds` = 2; `ceasefire.rounds` = 3; ≥ 8 missions each with en+de texts; `rules.abilities.spyNetworkRange` = 2; a mission with an unknown key fails with file `missions.yaml`.
- [ ] Run → FAIL; implement schemas, YAML (10 missions, TEMPORARY), loader; run → PASS; `npm run check`; commit `feat: abilities and missions in the mode files`.

### Task 2: Engine state v5 and active abilities

**Files:** Create `packages/engine/src/abilities.ts`; Modify `types.ts`, `migrate.ts`, `commands.ts`, `movement.ts`, `round.ts` (reset free moves, expire bans), `project.ts`, `index.ts`; Test `packages/engine/test/abilities.test.ts`.

**Interfaces — Produces:**
- `PlayerState.abilityCooldowns: Record<string, number>` (round from which usable again); `ForceState.freeMoves?: number`; `GameState.bans: { kind: "rumor" | "ceasefire"; by: PlayerId; target: PlayerId; untilRound: number }[]`; `GameState.version: 5`.
- `type AbilityCommand = { type: "useAbility"; abilityId: string; forceId?: ForceId; targetId?: PlayerId }`, `ABILITY_COMMANDS`.
- `abilitiesOf(state, mode, pid): { id: string; active: boolean; readyFromRound: number | null }[]`; `marketBarred(state, pid): boolean`; `ceasefireBlocks(state, moverId, field): boolean`.
- `moveCost`: first `extraMove + (force.freeMoves ?? 0)` moves cost 0.
- Errors: `ABILITY_LOCKED`, `ABILITY_COOLDOWN`, `NOT_AN_ARMY`, `BAD_TARGET`, `NOT_ENOUGH_RESOURCES`, `MARKET_BARRED`, `CEASEFIRE`.
- View: `me.abilities` (from `abilitiesOf`), `me.bans` = bans where `by` or `target` is me (with names via player ids).

- [ ] Tests: forced march gives one 0-AP move, costs 15 prestige, refused on horde/unit (`NOT_AN_ARMY`), second use same round `ABILITY_COOLDOWN`, freeMoves gone next round; rumors bar target's `trade` for 2 rounds then free, cooldown 4; ceasefire refuses `planMove` into caster's field and stops an already planned march at round end, ends after 3 rounds; locked ability → `ABILITY_LOCKED`; v4 save migrates to v5 with empty cooldowns/bans.
- [ ] Implement; PASS; check; commit `feat: active abilities`.

### Task 3: Passive abilities

**Files:** Modify `economy-commands.ts` (trade `pay`), `vision.ts`, `economy-commands.ts` build time, `round-army.ts` (healing), `view-rules.ts` (quotes); Test `packages/engine/test/passive-abilities.test.ts`.

**Interfaces:** trade command gets `pay?: "gold" | "research_points"`; `researchPayable(mode, p, resourceId): boolean`; diversion share in `trade` buy branch; healing speed × `enemyLandHealingPct/100` in another realm's field unless `supply_diversion`; spy network adds other realms' fields within `spyNetworkRange` of own fields; diplomatic ambition: embassy build time −1 (min 0).
- [ ] Tests: iron buyable with RP only with iron_supply (else `ABILITY_LOCKED`), 1 RP per gold; sale goods buyable with RP with heavy_goods; prestige bought with RP at `prestigeResearchPrice` with knowledge_is_power; diversion pays 10 % of a buy to the holder (split between two holders); wounds in enemy land heal half speed, full with supply_diversion; spy network sees enemy field 2 away, not 3; embassy buildRounds −1.
- [ ] Implement; PASS; check; commit `feat: passive abilities`.

### Task 4: Start missions in the engine and settings

**Files:** Modify `packages/shared/src/settings.ts`, `packages/engine/src/{types.ts,game.ts,quests.ts,project.ts,commands.ts}`; Test `packages/engine/test/missions.test.ts`, `packages/shared/test/settings.test.ts`.

**Interfaces:** `CampaignSettings.startMissions: { enabled: boolean; offered: string[]; choices: number }` (default `{false, [], 3}`, choices 2–4); `GameState.missions: { offers: Record<PlayerId, string[]>; chosen: Record<PlayerId, string> }`; `Quest.missionId?: string`; command `{ type: "chooseMission"; missionId: string }` (errors `NOT_OFFERED`, `ALREADY_CHOSEN`); view `me.missionOffers: string[] | null` (null when chosen or none), host view `missions` (all offers and choices).
- [ ] Tests: createGame with missions on gives each player `choices` distinct offers from `offered` (empty `offered` = all), deterministic per seed; choosing creates a quest visible only to the chooser with deadline round+deadlineRounds and missionId; a second choice refused; other player's view has no offers/choice of p1; host view shows all; resolveQuest pays mission reward.
- [ ] Implement; PASS; check; commit `feat: start missions`.

### Task 5: Content defaults reach running servers

**Files:** Modify `apps/server/src/content/store.ts`, `packages/shared/src/content-defaults.ts` (0.6.0 note, roadmap: abilities + missions done, tutorial `abilities`, handbook entries for abilities/missions), `packages/shared/src/content.ts` (`TUTORIAL_PAGES` + "abilities"); Test `apps/server/test/content.test.ts`.

**Interfaces:** `seedContent(db)` adds default items whose id is missing and not in setting `content_deleted` (array of `kind:id`); `deleteContent` records `kind:id` there.
- [ ] Tests: a server seeded with 0.5.0 content gets the new 0.6.0 note on next start; an admin-deleted default does not come back; an admin-edited default is not overwritten.
- [ ] Implement; PASS; check; commit `fix: new default content reaches existing servers`.

### Task 6: Grouped campaign menu

**Files:** Rewrite `apps/client/src/campaign/TabBar.tsx`; Modify `CampaignScreen.tsx`, i18n; Test `apps/client/test/tab-groups.test.tsx`.

**Interfaces:** `TAB_GROUPS: { id: "situation"|"map"|"army"|"realm"|"court"; tabs: TabId[] }[]`; `groupOf(tab)`; `<TabBar tabs current onChange />` renders group tablist (`aria-label` Groups) + sub-tab tablist + ⚙ menu button (Players/Settings); remembers last sub-tab per group (state in CampaignScreen).
- [ ] Tests: groups Situation/Map/Army/Realm/Court; clicking Realm shows Economy, Research, Abilities, Market, Edicts; picking Market then Map then Realm returns to Market; ⚙ opens Players (host only) and Settings; before start only Overview/Players + Settings.
- [ ] Implement; PASS; check; commit `feat: campaign menu in groups`.

### Task 7: Research path decision

**Files:** Modify `apps/client/src/campaign/ResearchTab.tsx`, i18n; Test `apps/client/test/research-path.test.tsx`.

- [ ] Tests: section "Choose your path" with three cards; choose → confirm dialog says final → sends `research f3_w`; afterwards the other two say "Not chosen" and their branch tiers show "Not chosen"; foundations unaffected; locked tier (capital too low) shows the requirement instead of a choose button.
- [ ] Implement; PASS; check; commit `feat: research path as a decision`.

### Task 8: Abilities sub-tab and market payment

**Files:** Create `apps/client/src/campaign/AbilitiesTab.tsx`; Modify `MarketTab.tsx`, `CampaignScreen.tsx`, i18n; Test `apps/client/test/abilities-tab.test.tsx`.

- [ ] Tests: lists researched abilities (passive "Always active", active with cost and cooldown); Forced March asks for an army (only armies listed) and sends `useAbility`; Rumors/Ceasefire ask for a realm; cooldown shows "Ready in round N"; market shows "Pay with research points" for iron with iron_supply and sends `pay: "research_points"`; barred market shows the rumor notice and disables trading; no abilities → explanation with a link to Research.
- [ ] Implement; PASS; check; commit `feat: abilities tab`.

### Task 9: Start missions in the client

**Files:** Modify `CreateWizard/{state.ts,steps.tsx}` (rules step section), `OverviewTab.tsx`, `QuestsTab.tsx`, `realm-text.ts`, i18n; Test `apps/client/test/missions.test.tsx`.

- [ ] Tests: wizard toggle shows mission checklist (all ticked) and "choose from" 2–4, `buildInput` sends `startMissions`; overview shows "Choose your start mission" with offers; choosing confirms and sends `chooseMission`; the quest shows the mission's name/story in the current language; host quests list shows players' missions.
- [ ] Implement; PASS; check; commit `feat: start missions in the app`.

### Task 10: Parchment map and Last Will

**Files:** Modify `apps/client/src/map/{HexMap.tsx,colors.ts}`, `theme/tokens.css`, `campaign/BattleWindow.tsx`, i18n; Test `apps/client/test/parchment.test.tsx`, extend battle test.

- [ ] Tests: Fantasy atlas renders the parchment layer (`data-testid="parchment"`) and compass, Sci-Fi does not; fantasy terrain colours come from the sepia palette; map-perf test still green; a fallen mage with last_will shows "Last Will" roll (2D6) with the explanation, without the ability no offer.
- [ ] Implement; PASS; check; commit `feat: parchment map and Last Will`.

### Task 11: Release 0.6.0

- [ ] e2e `e2e/abilities.spec.ts` (Test mode, both themes, phone): menu groups, research path decision with confirm, start mission choice, parchment screenshot; fix existing specs for the new menu (`openTab` helper by group).
- [ ] Version 0.6.0 everywhere, README row, rulings doc `docs/superpowers/2026-12-11-stage-6-rulings.md`, final self-review, push `stage-6`, CI green, republish preview ("v0.6.0 Abilities").
