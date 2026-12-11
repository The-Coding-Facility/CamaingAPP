# Stage 7 — Embassies (v0.7.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Negotiations, embassies with their five extensions, the embassy treaty gate under advanced diplomacy, the spy network, expulsion, and their UI — released as 0.7.0.

**Architecture:** Negotiations and embassies are their own records in `state.diplomacy` with dedicated engine commands in a new `packages/engine/src/embassies.ts`; costs and extensions come from `buildings.yaml → embassy`. The economy is untouched except that embassy staff is subtracted from free population next to the army. The client adds an embassy section to each realm card on the Diplomacy page, a flag on the atlas, a field-sheet line and an economy line.

**Tech Stack:** TypeScript strict ESM, Vitest (node + jsdom projects from the repo root), React 19 + i18next, Playwright e2e.

**Spec:** `docs/superpowers/specs/2026-12-11-stage-7-embassies-design.md`

## Global Constraints

- Code, data and docs in English; UI texts in `en-game.json` and complete German in `de-game.json` with identical keys.
- Undecided numbers carry `# TEMPORARY`; neutral names only.
- Commit only after `npm run check > /tmp/check.log 2>&1` passes (lint, typecheck, all Vitest projects).
- Client entry chunk stays under 500 kB (`npm run size -w apps/client`).
- Never commit secrets, keystores, the owner's VorlageBilder screenshots or the systemlayout docx. Keep the repo public. Tags are created by the owner.
- Advanced diplomacy off ⇒ every 0.6.0 diplomacy behaviour is unchanged.

## Review Focus

1. Advanced diplomacy off: treaty offers behave as in 0.6.0 and every embassy command is refused with `ADVANCED_DIPLOMACY_OFF` (Task 2).
2. The embassy owner conquers the embassy field itself: the embassy disappears at round end like any lost embassy (Task 3).
3. A third realm with fog of war sees neither the embassy nor its flag unless it sees the field; with fog off it sees it (Task 3).
4. Expelling an embassy whose extension granted a treaty in force: the treaty stays, a new offer of that kind is refused with `EMBASSY_NEEDED` (Task 2).
5. Both realms offer negotiations to each other in the same round: accepting either creates one negotiation, the other offer is answered as already standing (Task 1).

---

### Task 1: State v6, negotiations

**Files:**
- Modify: `packages/engine/src/types.ts`, `game.ts`, `migrate.ts`, `diplomacy.ts`, `project.ts`, `index.ts`
- Test: `packages/engine/test/embassies.test.ts` (new), version expectations in `realm-state.test.ts`, `economy*.test.ts`, `army*.test.ts`

**Interfaces:**
- Produces: `GameState.version` 1..6; `state.diplomacy.negotiations: Negotiation[]` with `Negotiation { parties: [PlayerId, PlayerId]; since: number }`; `state.diplomacy.embassies: Embassy[]` with `Embassy { id: string; ownerId: PlayerId; hostId: PlayerId; fieldId: FieldId; readyRound: number; extensions: string[] }`; `Offer.kind: TreatyKind | "swap" | "negotiations"`; `DiplomacyCommand` gains `{ type: "openNegotiations"; to: PlayerId }`; `negotiating(state|{negotiations}, a, b): boolean` exported from `embassies.ts`; `PlayerView.diplomacy.negotiations` / `.embassies` (filtering finished in Task 3; here: parties/host only).

- [ ] **Step 1: Write the failing tests** in `embassies.test.ts` (`describe("negotiations")`, fixture `realmGame` with `s.settings.advancedDiplomacy = true`):
  - `opens negotiations through an offer that needs a round and an answer`: A `openNegotiations {to:"B"}` → one offer kind `"negotiations"`, arrives next round; after `endRound`, B `answerOffer accept` → `negotiations` has `parties ["A","B"]`, `since` = round; event `treatyMade` is NOT pushed, `offerAnswered` is.
  - `refuses a second offer while one travels or negotiations stand`: code `ALREADY` both ways (A→B again, B→A while standing).
  - `creates one negotiation when both offered each other`: both offers exist, B accepts A's → A answering B's offer accept leaves exactly one negotiation.
  - `needs advanced diplomacy`: setting off → `ADVANCED_DIPLOMACY_OFF`.
  - `upgrades v5 saves`: `migrateState({...state, version: 5}, mode)` without the two lists → version 6, both `[]`.
- [ ] **Step 2: Run** `npx vitest run packages/engine/test/embassies.test.ts` — Expected: FAIL (`openNegotiations` unknown / lists undefined).
- [ ] **Step 3: Implement.** Types and init (`game.ts`: version 6, both lists empty); `migrate.ts` adds `addEmbassies` (v5→6, chained after `addAbilities`); new `embassies.ts` with `negotiating` and `openNegotiations` handling (checks: `UNKNOWN_PLAYER`, `SELF`, `ADVANCED_DIPLOMACY_OFF`, `ALREADY`); `diplomacy.ts` dispatches it via `createOffer` with kind `"negotiations"` and `answerOffer` pushes a negotiation (skipping duplicates); `DIPLOMACY_COMMANDS` gains the command; `project.ts` passes negotiations involving the viewer (host: all) and an empty-for-now embassies list; update every test expecting version 5 to 6.
- [ ] **Step 4: Run** the test file and `npm run check > /tmp/check.log 2>&1` — Expected: PASS.
- [ ] **Step 5: Commit** `feat: negotiations between realms (state v6)`.

### Task 2: Building, extensions, expulsion, staff, treaty gate

**Files:**
- Modify: `packages/engine/src/embassies.ts`, `diplomacy.ts` (`treatyBlocker`), `economy.ts` (population), `army-commands.ts` (recruit check), `economy-commands.ts` (`STAGE_LOCKED` → `FOREIGN_ONLY`), `commands.ts` (dispatch), `index.ts`
- Test: `packages/engine/test/embassies.test.ts`

**Interfaces:**
- Consumes: Task 1 types, `buildRounds(mode, terrain, base, diplomaticAmbition)`, `knowsAbility`, `nodeUnlocks`, `visibleFieldIds`.
- Produces: `EmbassyCommand = { type: "buildEmbassy"; hostId; fieldId } | { type: "buildEmbassyExtension"; embassyId; extensionId } | { type: "expelEmbassy"; embassyId }`, `EMBASSY_COMMANDS`; `embassyStaff(state, mode, pid): number`; `embassyReady(e, round): boolean` (= `round >= e.readyRound`); `treatyExtension(mode, kind): string | null` (extension id whose `effect.treaty === kind`); `embassyIn(list: Embassy[], ownerId, hostId): Embassy | undefined`; `Economy.population.envoys: number`.

- [ ] **Step 1: Write the failing tests** (`describe("embassies")`, A has learned `f1_m`, negotiations A–B stand, advanced diplomacy on, fog off):
  - `builds an embassy on a field of the other realm`: `buildEmbassy {hostId:"B", fieldId:"3,0"}` → gold −500, one embassy `readyRound` = round + 1; `population.envoys` 1 and `idle` one less in `economyOf`.
  - `is finished at once with Diplomatic Ambition` (learn the node that unlocks `ability:diplomatic_ambition`) → `readyRound` = round.
  - refusals with codes: no research `RESEARCH_NEEDED`; no negotiations `NO_NEGOTIATIONS`; field not owned by host `NOT_THEIR_FIELD`; field not visible (fog on, far field) `NOT_VISIBLE`; second embassy `ALREADY`; gold short `NOT_ENOUGH_RESOURCES`; no free population (`population` = army) `NOT_ENOUGH_POPULATION`; advanced diplomacy off `ADVANCED_DIPLOMACY_OFF` (Review Focus 1); own field via `buildBuilding` → `FOREIGN_ONLY`.
  - `builds extensions only in a finished embassy`: before ready `NOT_READY`; after `endRound` `trade_agreement` with `f1_g` learned → gold −100, listed; again `ALREADY`; without `f1_g` → `RESEARCH_NEEDED`; unknown id → `UNKNOWN_EXTENSION`; another realm's embassy → `NOT_YOURS`.
  - `gates treaties behind the matching extension`: A `proposeTreaty trade_agreement` to B without extension → `EMBASSY_NEEDED`; with it → offer created; B may still offer A nothing-gated `non_aggression`; host offer (`hostOffer`) passes; advanced diplomacy off → no gate (0.6.0 behaviour).
  - `lets the host realm expel an embassy`: B `expelEmbassy` → embassy gone, negotiations A–B gone, gold not refunded, events `embassyExpelled` to A and B; A cannot expel (`NOT_YOURS`); a `trade_agreement` treaty in force stays and A's new `trade_agreement` offer → `EMBASSY_NEEDED` (Review Focus 4).
  - `counts embassy staff when recruiting`: recruiting with exactly army + staff population → `NOT_ENOUGH_POPULATION`.
- [ ] **Step 2: Run** the file — Expected: FAIL (unknown commands).
- [ ] **Step 3: Implement** in `embassies.ts`; gate in `treatyBlocker` (after research check, skipped `byHost`, only with advanced diplomacy); `economyOf` subtracts `embassyStaff` from `available` and reports `envoys`, `idle` = total − army − envoys − workers; recruit check adds staff; staff counts from build start. Events: `embassyBuilt` (owner, host; when ready at once), `embassyExtension` (owner), `embassyExpelled` (both).
- [ ] **Step 4: Run** file and full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: embassies, extensions, expulsion and the treaty gate`.

### Task 3: Round, vision, projection

**Files:**
- Modify: `packages/engine/src/embassies.ts` (`runEmbassies`), `round.ts`, `vision.ts`, `project.ts`
- Test: `packages/engine/test/embassies.test.ts`

**Interfaces:**
- Consumes: Task 2.
- Produces: `runEmbassies(state, events)` called in `finishRound` right after `runDiplomacy`; `EmbassyView = Embassy & { ownerName?: never }` (same shape) in `PlayerView.diplomacy.embassies`.

- [ ] **Step 1: Write the failing tests:**
  - `announces a finished embassy at round start`: event `embassyBuilt` to A and B in the round it becomes ready.
  - `loses the embassy when the field changes hands`: set the field's owner to `"A"` (Review Focus 2) → after `endRound` no embassy, event `embassyLost` to A and B; same when B is eliminated.
  - `spy network shows the whole host realm`: fog on, B owns a far field `5,0`; A's finished embassy with `spy_network` (learn `union_1_b`) → `visibleFieldIds(A)` contains every B field; without the extension only the embassy field (and A's own vision).
  - `shows the embassy to owner, host realm, host and onlookers who see the field`: three players (fixture adds C), fog on → C's view has no embassy while the field is unseen, has it with fog off (Review Focus 3); A and B always; game host all.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** `runEmbassies` (ready events where `readyRound === state.round`; removal when `fields[fieldId].ownerId !== hostId` or either realm eliminated), vision additions in `visibleFieldIds` (embassy field always; whole host realm with a ready `visionIntoRealm` extension), projection filter.
- [ ] **Step 4: Run** file and full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: embassies across rounds, spy network and fog`.

### Task 4: Content defaults

**Files:**
- Modify: `packages/shared/src/content-defaults.ts`, `apps/server/src/content/content.ts` (`TUTORIAL_PAGES`)
- Test: `apps/server/test/content.test.ts`, the field-manual test expecting the newest note

**Interfaces:**
- Produces: handbook entry id `embassies`; tutorial page `embassies`; roadmap `embassies` → `done`, target `0.7`; note `{ id: "v0-7-0", version: "0.7.0", date: "2026-12-11" }`.

- [ ] **Step 1: Write the failing tests:** content test expects handbook `embassies`, tutorial `embassies`, roadmap `embassies` done; field-manual test expects newest note 0.7.0.
- [ ] **Step 2: Run** them — Expected: FAIL.
- [ ] **Step 3: Implement** texts in English and German.
- [ ] **Step 4: Run** full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: embassy handbook, tutorial and roadmap`.

### Task 5: Diplomacy page

**Files:**
- Create: `apps/client/src/campaign/EmbassyPanel.tsx`
- Modify: `apps/client/src/campaign/DiplomacyTab.tsx`, `realm-text.ts` (`blockerText` codes), `i18n/en-game.json`, `i18n/de-game.json`
- Test: `apps/client/test/embassies.test.tsx` (new)

**Interfaces:**
- Consumes: `PlayerView.diplomacy.negotiations/embassies`, `treatyExtension`, `embassyIn`, `embassyReady` from `@warforge/engine`.
- Produces: in each realm card (advanced diplomacy on) a region named "Embassy" / "Botschaft".

- [ ] **Step 1: Write the failing tests** (`renderCampaign` with advanced diplomacy on, `openCampaignTab("Diplomacy")`):
  - no negotiations → button "Open negotiations" sends `{type:"openNegotiations", to}`; outgoing offer listed as "Negotiations".
  - negotiations stand, no embassy → "Build embassy" opens a sheet listing the realm's visible fields ("Field 3,0 · Plains" style) with cost "500 Gold"; choosing sends `buildEmbassy`.
  - embassy under construction shows "Ready in round N"; ready embassy lists the five extensions with cost; a researched one has "Build Trade agreement" sending `buildEmbassyExtension`, an unresearched one shows the requirement and no button.
  - treaty select on `trade_agreement` without extension shows the `EMBASSY_NEEDED` text and a disabled propose button; advanced diplomacy off shows no embassy region and no gate.
  - a foreign embassy in my realm is listed "Embassy of Brand" with "Expel" behind a confirm dialog sending `expelEmbassy`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** `EmbassyPanel` (Sheet picker like `AbilitiesTab`, ConfirmDialog for expel), the client mirror of the gate in `blocker()`, offer text for `"negotiations"`, rule texts `NO_NEGOTIATIONS`, `NOT_THEIR_FIELD`, `NOT_VISIBLE`, `NOT_READY`, `UNKNOWN_EXTENSION`, `EMBASSY_NEEDED`, `FOREIGN_ONLY` in both languages.
- [ ] **Step 4: Run** file and full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: embassies on the diplomacy page`.

### Task 6: Atlas flag, field sheet, economy line, event texts

**Files:**
- Modify: `apps/client/src/map/HexMap.tsx`, `map/FieldSheet.tsx`, `campaign/EconomyTab.tsx`, `campaign/event-text.ts`, i18n files
- Test: `apps/client/test/embassies.test.tsx`, `apps/client/test/parchment.test.tsx` untouched

**Interfaces:**
- Consumes: `PlayerView.diplomacy.embassies`, `Economy.population.envoys`.

- [ ] **Step 1: Write the failing tests:** atlas hex of the embassy field contains `[data-testid="embassy-flag"]` (dimmed `opacity` while not ready) in both looks and the terrain icon stays; the field sheet shows "Embassy of Anna"; Economy shows "Envoys: 1" when staff > 0 and nothing when 0; event texts for `embassyBuilt`, `embassyExtension`, `embassyExpelled`, `embassyLost` read in English and German (no `ev_other` fallback).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the flag as a small pole-and-pennant path at the hex's upper right (owner colour; Fantasy ink outline), drawn in `MapLayers` from `view.diplomacy.embassies`; texts.
- [ ] **Step 4: Run** file, `map-perf` and full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: embassy flag, field sheet and economy line`.

### Task 7: Release 0.7.0

**Files:**
- Create: `e2e/embassies.spec.ts`, `docs/superpowers/2026-12-11-stage-7-rulings.md`
- Modify: all `package.json` versions, `package-lock.json` workspace entries, `packages/shared/src/constants.ts` `APP_VERSION`, `apps/android/android/app/build.gradle` versionName, `README.md` (row, "What is in version 0.7.0", migration line)

- [ ] **Step 1: Write** `e2e/embassies.spec.ts` (Test mode, phone, both looks): wizard with advanced diplomacy on → Anna opens negotiations → next round Brand accepts → Anna builds an embassy (sheet) → next round flag on the atlas, extension list visible; screenshots.
- [ ] **Step 2: Run** `npm run e2e` — Expected: all pass. Run `npm run size -w apps/client` — Expected: entry < 500 kB.
- [ ] **Step 3: Bump** to 0.7.0 everywhere; README; rulings doc; `npm run check`.
- [ ] **Step 4: Commit** `release: 0.7.0 Embassies`; final review; push `stage-7`; CI green; republish the preview; offer the merge menu.
