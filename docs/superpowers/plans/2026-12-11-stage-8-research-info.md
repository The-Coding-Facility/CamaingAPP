# Stage 8 — Research info, gold per head, border control (v0.8.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Research entries with kind icons and an info toggle, 5 gold per head, +1 prestige from the capital, border fields gaining control on their own (explained in the field sheet), "Atlas" as the Fantasy map group, and an editing guide PDF — released as 0.8.0.

**Architecture:** Three optional rule values and an optional node `text` in the mode schema (format 6); the engine adds border control in `gainControl`, a `controlGain` helper projected as `FieldView.controlGain`, and two fixed-income lines in `economyOf`. The client reads icons from the unlock kind and renders an inline info block; the guide is Markdown built to PDF by the existing script.

**Tech Stack:** TypeScript strict ESM, zod, Vitest, React 19 + i18next, Playwright, pandoc + Chrome for the PDF.

**Spec:** `docs/superpowers/specs/2026-12-11-stage-8-research-info-design.md`

## Global Constraints

- Code, data and docs in English; UI in `en-game.json` with complete German in `de-game.json` (identical keys).
- New numbers carry `# TEMPORARY`; no other balance changes.
- 0.7.0 edited mode folders must keep loading: new rule values optional with shipped defaults (25, 5, 1).
- Commit only after `npm run check > /tmp/check.log 2>&1` passes; entry chunk < 500 kB.
- Never commit secrets or the owner's docx/screenshots; tags by the owner; keep the repo public.

## Review Focus

1. A field bordering two realms gains control for both, once per round each, however many of their fields touch it (Task 2).
2. A force standing on a border field: 50 % per round; a force on a non-border field: 25 % as before; non-claimable border terrain gains nothing (Task 2).
3. Gold per head with the Fortified City's gold store limit: income stops at the limit like other gold (Task 2).
4. A 0.7.0 `rules.yaml` without the new keys loads and uses 25/5/1 (Task 1).
5. A research node a mode adds without `text`: the info block still shows the data lines and no empty purpose line (Task 4).

---

### Task 1: Mode data format 6

**Files:**
- Modify: `packages/modes/src/schemas.ts`, `packages/modes/src/types.ts`, `modes/crowns-and-blades/rules.yaml`
- Test: `packages/modes/test/stage8.test.ts` (new), format expectations in existing modes tests

**Interfaces:**
- Produces: `rules.control.borderPerRound: number` (default 25), `rules.economy.goldPerPopulation: number` (default 5), `rules.economy.capitalPrestigePerRound: number` (default 1); `ResearchNode.text?: LocalizedText`; `MODE_DATA_FORMAT = 6`.

- [ ] **Step 1: Write the failing tests:** shipped mode has `control.borderPerRound` 25, `goldPerPopulation` 5, `capitalPrestigePerRound` 1; a `rules.yaml` with those three keys removed parses with the same values (Review Focus 4); a node with `text: { en, de }` parses, one with `text: { en }` only is rejected; `MODE_DATA_FORMAT` is 6.
- [ ] **Step 2: Run** `npx vitest run packages/modes` — Expected: FAIL.
- [ ] **Step 3: Implement** schema fields (`.default(...)`), the three keys in `rules.yaml` with comments and `# TEMPORARY`, format 6; update tests expecting format 5.
- [ ] **Step 4: Run** full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: mode format 6 with border control, gold per head and capital prestige`.

### Task 2: Engine — border control, gold per head, capital prestige

**Files:**
- Modify: `packages/engine/src/round.ts` (`gainControl`), `packages/engine/src/economy.ts`, `packages/engine/src/project.ts`, `packages/engine/src/index.ts`; Create: `packages/engine/src/control.ts`
- Test: `packages/engine/test/border-control.test.ts` (new), `packages/engine/test/economy.test.ts`

**Interfaces:**
- Produces: `controlGain(state, mode, pid, fieldId): number` (per-round gain for `pid` on an unclaimed field: border + force, 0 if claimed or not claimable); `FieldView.controlGain?: number` for the viewer on visible unclaimed fields; economy fixed income `gold += population × goldPerPopulation` (flow label `"population"`), `prestige += capitalPrestigePerRound` when a capital exists (flow label `"capital"`).

- [ ] **Step 1: Write the failing tests** (`realmGame` fixture):
  - `border fields gain control without troops`: field `2,0` (borders A's `1,0`) → after `endRound` `controlBy.A` 25; after four rounds 100 and `claimField` works.
  - `a force on a border field doubles the gain`: A's force on `2,0` → 50 after one round.
  - `forces alone on other fields`: A's force on a field not bordering A → 25; a field neither bordering nor occupied → 0.
  - `counts each realm once`: a field bordering two of A's fields and one of B's → A +25, B +25 (Review Focus 1).
  - `non-claimable terrain gains nothing`: set the border field's terrain to a non-claimable one → 0 (Review Focus 2).
  - `controlGain` returns 25 / 50 / 0 for those cases, and `projectFor(A)` carries it on the field.
  - economy: `economyOf` fixed income gold = population × 5 with a `population` gold flow; prestige +1 with a `capital` flow; after `endRound` gold rose by that (less upkeep) and stops at the capital's gold store limit (Review Focus 3); a realm without capital gets no prestige line.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** `control.ts` (coordinate index, neighbors), use it in `gainControl` (border gain per realm once, plus forces as before, capped at 100) and in projection; fixed income in `economyOf`; check that `finishEconomy` caps gold and prestige as before.
- [ ] **Step 4: Run** file, engine tests, full check — Expected: PASS (update expectations of tests that count exact gold/prestige if the new income changes them, with a ledger ruling).
- [ ] **Step 5: Commit** `feat: border control, gold per head and capital prestige`.

### Task 3: Purpose sentences for all research entries

**Files:**
- Modify: `modes/crowns-and-blades/research.yaml`
- Test: `packages/modes/test/stage8.test.ts`

- [ ] **Step 1: Write the failing test:** every node of the shipped tree has `text.en` and `text.de`, each 20–160 characters, none equal to the node name.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Write** one sentence per node (88) in English and German: what it is for in play (not the numbers — those come from the data). Mark the block `# TEMPORARY wording — edit freely`.
- [ ] **Step 4: Run** full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: purpose sentences for every research entry`.

### Task 4: Research icons and info

**Files:**
- Create: `apps/client/src/campaign/research-info.tsx` (icons + info block)
- Modify: `apps/client/src/campaign/ResearchTab.tsx`, i18n files, `theme/tokens.css`
- Test: `apps/client/test/research-info.test.tsx` (new)

**Interfaces:**
- Consumes: `effectLines(mode, loc, t, effect)`, `amountsText`, `nodeName` from `economy-text.ts`.
- Produces: `unlockKind(unlock: string): "building" | "extension" | "capital" | "treaty" | "ability" | "branch" | "faction" | "road" | "other"`; `<KindIcon kind>` (aria-hidden SVG, `data-kind`); `<ResearchInfo mode nodeId node />`.

- [ ] **Step 1: Write the failing tests** (`renderCampaign`, `openCampaignTab("Research")`):
  - every node shows a kind icon: "Farm" entry has `[data-kind="building"]`, "Orchard" `extension`, "Castle" `capital`, "Trade agreement" `treaty`.
  - "About Farm" button (`aria-expanded=false`) opens an info block in the entry: kind "Building", "Unlocks: Farm", the Farm's cost and effect lines, and its purpose sentence; pressing again closes it.
  - an ability entry shows the ability's own text; a treaty entry the treaty text.
  - a node without `text` (mode copy with the text removed) shows the data lines and no empty purpose paragraph (Review Focus 5).
  - German: "Info zu Hof" and "Gebäude".
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** icons (small line drawings like the terrain icons, `currentColor`), the toggle button with `aria-expanded`/`aria-controls`, the info block; texts in both languages.
- [ ] **Step 4: Run** file, research tests, full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: research entries with kind icons and info`.

### Task 5: Field sheet control, economy lines, Atlas in Fantasy

**Files:**
- Modify: `apps/client/src/map/FieldSheet.tsx`, `apps/client/src/campaign/TabBar.tsx`, `e2e/helpers.ts`, `apps/client/test/campaign-harness.tsx`, i18n files
- Test: `apps/client/test/field-control.test.tsx` (new), `apps/client/test/tab-groups.test.tsx`, economy test

**Interfaces:**
- Consumes: `FieldView.controlGain`, `rules.control.claimAt`.

- [ ] **Step 1: Write the failing tests:**
  - field sheet of a border field at 25 %: "You control 25 % of this field", "+25 % per round (borders your land)", "Claimable in 3 rounds"; with a force: "+50 % per round (borders your land, your force stands here)"; a field with gain 0: "Move a force here to gain control" and the claim button's reason "Needs 100 % control"; at 100 %: claim button enabled, no reason line.
  - Economy page lists "Population" under gold income with population × 5 and "Capital" under prestige.
  - Fantasy: the group reads "Atlas" ("Atlas" in German too); Sci-Fi: "Map"/"Karte".
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**; the e2e `openTab` and the harness `openCampaignTab` accept either group label.
- [ ] **Step 4: Run** files and full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: control explained in the field sheet, Atlas group in Fantasy`.

### Task 6: Content and editing guide

**Files:**
- Modify: `packages/shared/src/content-defaults.ts` (handbook `claiming`, new handbook `research-info`, tutorial `atlas`, note `v0-8-0`), `scripts/build-guide.sh` (build every `docs/guides/*.md`)
- Create: `docs/guides/editing-modes.md`, `docs/guides/editing-modes.pdf`
- Test: content tests (newest note 0.8.0), field-manual test

- [ ] **Step 1: Write the failing tests:** newest note 0.8.0; handbook `claiming` mentions 25 % and forces; field manual shows 0.8.0.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** texts; write the guide (locations per platform, how changes apply and errors show, every mode file with its main keys, the four new values, `# TEMPORARY`, restoring a file); build the PDF with `scripts/build-guide.sh`; open it and check pages render.
- [ ] **Step 4: Run** full check — Expected: PASS.
- [ ] **Step 5: Commit** `docs: editing guide; content for 0.8.0`.

### Task 7: Release 0.8.0

**Files:**
- Create: `e2e/stage8.spec.ts`, `docs/superpowers/2026-12-11-stage-8-rulings.md`
- Modify: versions (all `package.json`, lock workspace entries, `APP_VERSION`, Android versionName), `README.md`

- [ ] **Step 1: Write** `e2e/stage8.spec.ts` (Test mode, phone, both looks): Anna taps a border field (0 %, "+25 % per round"), host ends four rounds, the field shows 100 % and Anna claims it; Research shows icons and an open info block; Fantasy group reads "Atlas"; screenshots. Fix existing specs for the Atlas label.
- [ ] **Step 2: Run** `npm run e2e` and `npm run size -w apps/client` — Expected: all pass, entry < 500 kB.
- [ ] **Step 3: Bump** to 0.8.0; README row; rulings doc; `npm run check`.
- [ ] **Step 4: Commit** `release: 0.8.0`; final review; push `stage-8`; CI green; republish preview; send the guide PDF; merge menu.
