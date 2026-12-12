# Stage 9 — Building cards, construction on the map, Close Borders (v0.9.0) Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Building cards with signs that turn over to show extensions, a construction hammer on the Atlas, +25 food from the capital, the Close Borders decree with one-time cost and delays, and the Tax reform gold actually paid — released as 0.9.0.

**Architecture:** Mode data gains `icon` names, decree `cost`/`delay`, the `noGrowth` modifier and `capitalFoodPerRound` (format 7). The engine adds pending decrees (state v7), activation at round start, the growth stop, capital food and the edict gold payment. The client gets a glyph set, building cards in the field sheet, a hammer mark in `HexMap`, and pending-decree texts.

**Tech Stack:** TypeScript strict ESM, zod, Vitest, React 19 + i18next + motion, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-12-stage-9-building-cards-design.md`

## Global Constraints

- Code, data and docs in English; UI in `en-game.json` with complete German in `de-game.json` (identical keys).
- New numbers carry `# TEMPORARY`; the only balance change is +25 food from the capital.
- 0.8.0 edited mode folders keep loading: every new key optional (`capitalFoodPerRound` default 25, `icon` optional).
- Decrees without `cost`/`delay` behave exactly as before.
- Commit only after `npm run check > /tmp/check.log 2>&1` passes; entry chunk < 500 kB; map-perf test green.
- Never commit secrets or the owner's docx/screenshots; tags by the owner; keep the repo public.

## Review Focus

1. Revoking Close Borders the round it was issued (still pending): the pending entry is dropped, no refund, it never takes effect (Task 2).
2. Issuing Close Borders again while a revoke is pending: refused as `ALREADY` until the revoke has taken effect (Task 2).
3. A decree with upkeep and a delay: no upkeep is paid while pending (Task 2).
4. Another realm's field under construction: no hammer and no construction card for that viewer (construction stays secret, as today) (Task 4/5).
5. A building whose `icon` names no known glyph: its card shows the first letter of its name (Task 3).

---

### Task 1: Mode data format 7

**Files:**
- Modify: `packages/modes/src/schemas.ts`, `packages/modes/src/types.ts`, `modes/crowns-and-blades/{rules,edicts,buildings}.yaml`
- Test: `packages/modes/test/stage9.test.ts` (new); format expectations in `stage8.test.ts`

**Interfaces:**
- Produces: `BuildingDef.icon?: string`, `ExtensionDef.icon?: string`; decree `cost?: Record<string, number>` (may include `ap`), `delay?: { on: number; off: number }`; `Mods.noGrowth?: number` (1 = on); `rules.economy.capitalFoodPerRound` (default 25); decree `close_borders` (cost `{ ap: 1, prestige: 1 }`, delay `{ on: 1, off: 1 }`, upkeep `{}`, mods `{ noGrowth: 1 }`); `MODE_DATA_FORMAT = 7`.

- [ ] **Step 1: Write the failing tests:** shipped `capitalFoodPerRound` 25; `close_borders` with the values above and names "Close Borders"/"Grenzen schließen"; every building and extension of the shipped mode has an `icon`; a rules file without `capitalFoodPerRound` loads with 25; format 7.
- [ ] **Step 2: Run** `npx vitest run packages/modes` — Expected: FAIL.
- [ ] **Step 3: Implement** the schema keys, the YAML (icons from the Task 3 glyph list: name per building/extension), comments in the file headers, format 7; update `stage8.test.ts` format expectation to "≥ 6".
- [ ] **Step 4: Run** full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: mode format 7 with icons, decree cost and delay, capital food`.

### Task 2: Engine — pending decrees, Close Borders, capital food, edict gold

**Files:**
- Modify: `packages/engine/src/types.ts`, `game.ts`, `migrate.ts`, `edicts.ts`, `round.ts`, `round-economy.ts`, `economy.ts`, `project.ts`
- Test: `packages/engine/test/decrees.test.ts` (new), economy/round-economy tests, version expectations (6 → 7)

**Interfaces:**
- Produces: `PlayerState.edicts.pending: { decreeId: string; on: boolean; round: number }[]` (round = when it takes effect); `GameState.version` 7; `runPendingDecrees(state, events)` at round start before `payDecrees`; `decreeBlocker(state, mode, pid, decreeId, on): string | null`; `MeView.edicts.pending`; events `decreeIssued`/`decreeRevoked` (when the change takes effect, as today) and `decreePending` (when issued/revoked with a delay).

- [ ] **Step 1: Write the failing tests** (`realmGame`):
  - `close borders costs once and takes effect a round later`: `setDecree close_borders on` → AP −1, prestige −1, `pending` has `{ on: true, round: r + 1 }`, not in `decrees`; after `endRound` active, pending empty; no upkeep paid.
  - `stops growth while active`: with growth due (`growthTimer` at threshold), population unchanged after `endRound` while active; grows again once lifted.
  - `lifting takes a round and costs nothing`: revoke → still in `decrees`, pending `{ on: false }`, resources unchanged; after `endRound` gone.
  - `cancelling a pending issue`: issue then revoke in the same round → pending empty, no refund, never active (Review Focus 1).
  - `refuses issuing while a revoke is pending`: `ALREADY` (Review Focus 2); `NOT_ENOUGH_AP` / `NOT_ENOUGH_PRESTIGE` when short.
  - `pays no upkeep while pending` for a test decree with upkeep and delay (Review Focus 3).
  - `immediate decrees unchanged`: `tax_reform` on/off acts at once as before.
  - `tax reform gold is paid`: gold after `endRound` with Tax reform = without + floor(building gold × 15 %) (the `edicts` flow amount).
  - `capital food`: `economyOf` fixed income food += 25 with a `capital` food flow; v6 save migrates to v7 with `pending: []`.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**; the edict gold is added in `produce` from the same base the Economy page shows; `grow` skips when the realm's mods have `noGrowth`.
- [ ] **Step 4: Run** file, engine tests, full check — Expected: PASS (update exact-gold/food expectations with a ledger ruling where the new income changes them).
- [ ] **Step 5: Commit** `feat: decrees with cost and delay, Close Borders, capital food, tax reform paid`.

### Task 3: Glyph set and building signs

**Files:**
- Create: `apps/client/src/map/glyphs.tsx`
- Test: `apps/client/test/glyphs.test.tsx` (new)

**Interfaces:**
- Produces: `GLYPHS: Record<string, string>` (path data on a 16×16 grid, ~30 names, e.g. `crown, house, wheat, tree, pick, anvil, tower, flask, book, mug, gear, scroll, coin, gem, sword, shield, arrow, horse, hammer, wall, eye, herb, potion, star, saw, fire, rail, paper, chest, banner, skull, cart`); `<Glyph name size? />` (aria-hidden SVG, `data-glyph`); `<BuildingSign mode typeId extensionId? />` (glyph from `icon`, else first letter of the localized name in a `<text>`).

- [ ] **Step 1: Write the failing tests:** every `icon` used in the shipped `buildings.yaml` exists in `GLYPHS`; `BuildingSign` for `farm` renders `[data-glyph="wheat"]` (or whatever Task 1 assigned); for a building with an unknown icon name renders a `<text>` with the first letter (Review Focus 5).
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** the drawings (stroke `currentColor`, 1.3 width, like the research kind icons).
- [ ] **Step 4: Run** full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: glyph set for buildings and extensions`.

### Task 4: Construction hammer on the Atlas

**Files:**
- Modify: `apps/client/src/map/HexMap.tsx`
- Test: `apps/client/test/construction-map.test.tsx` (new)

**Interfaces:**
- Consumes: `BuildingView.roundsLeft`, `pendingExtensions`.
- Produces: `constructionRounds(field: FieldView): number | null` (smallest rounds left over buildings and pending extensions) exported from `HexMap.tsx` or a small helper file.

- [ ] **Step 1: Write the failing tests:** own field with a farm `roundsLeft: 2` → hex has `[data-testid="construction"]` with text "2"; a pending extension with 1 round and a building with 3 → "1"; finished field → none; another realm's field under construction (viewer p2) → none (Review Focus 4); both looks.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** a small hammer path + number at the hex's right edge inside the field's group (Fantasy ink, Sci-Fi light).
- [ ] **Step 4: Run** file, map-perf, full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: construction hammer on the Atlas`.

### Task 5: Building cards in the field sheet

**Files:**
- Create: `apps/client/src/map/BuildingCards.tsx`
- Modify: `apps/client/src/map/FieldSheet.tsx`, `theme/tokens.css`, i18n files
- Test: `apps/client/test/building-cards.test.tsx` (new)

**Interfaces:**
- Consumes: `BuildingSign`, `Glyph` (Task 3), `effectLines`, `me.economy.units` (`UnitStatus.active`, `on`), `mode.rules.economy.maxExtensions`.

- [ ] **Step 1: Write the failing tests** (own capital field with capital + farm (farm has `orchard`, pending `large_field` 1 round) + a lumber camp switched off + a smithy `roundsLeft: 2`):
  - a list "Buildings" with one button per building in order capital, farm, lumber camp, smithy; each front shows the building's sign in a hexagon; the lumber camp card is marked inactive (`data-state="inactive"`) and its name says "inactive"; the smithy has `data-state="building"` and shows "2".
  - tapping the farm card sets `aria-pressed=true` and shows the back: 2 extension hexagons — Orchard (sign), Large field with hammer and "1" — and the lines "Orchard: …" and "Large field (1 round): …" with their effect text; a farm with one extension shows one empty hexagon ("Free slot").
  - tapping the smithy turns the farm back (`aria-pressed=false`); tapping the farm again turns it back.
  - with reduced motion no transform transition (class `wf-card-instant`).
  - another realm's visible field shows only finished buildings, none inactive (Review Focus 4).
  - German texts: "Gebäude", "Freier Platz".
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement** cards (front/back faces, `rotateY(180deg)` flip, one open card in state), placed in the field sheet above the action buttons.
- [ ] **Step 4: Run** file and full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: building cards with extensions in the field sheet`.

### Task 6: Decrees page, content, guide

**Files:**
- Modify: `apps/client/src/campaign/EdictsTab.tsx`, `campaign/event-text.ts`, i18n files, `packages/shared/src/content-defaults.ts`, `docs/guides/editing-modes.md` (+ rebuilt PDF)
- Test: `apps/client/test/edicts.test.tsx` (extend), content tests

- [ ] **Step 1: Write the failing tests:** Close Borders shows its one-time cost "1 AP · 1 Prestige" and "takes effect next round"; after issuing (pending in view) the card reads "Takes effect in round N" and the button "Cancel"; an active delayed decree being lifted reads "Ends in round N"; `decreePending` event text in both languages; newest note 0.9.0; handbook `building-cards` entry.
- [ ] **Step 2: Run** — Expected: FAIL.
- [ ] **Step 3: Implement**; guide sections for `icon`, decree `cost`/`delay`, `noGrowth`, `capitalFoodPerRound`; rebuild the PDF with `scripts/build-guide.sh editing-modes`.
- [ ] **Step 4: Run** full check — Expected: PASS.
- [ ] **Step 5: Commit** `feat: delayed decrees on the edicts page; content and guide for 0.9.0`.

### Task 7: Release 0.9.0

**Files:**
- Create: `e2e/stage9.spec.ts`, `docs/superpowers/2026-12-12-stage-9-rulings.md`
- Modify: versions (all `package.json`, lock workspace entries, `APP_VERSION`, Android versionName), `README.md`

- [ ] **Step 1: Write** `e2e/stage9.spec.ts` (Test mode, phone, both looks): Anna builds a farm on her capital field → hammer on the Atlas and a construction card; tap the capital card → it turns; issue Close Borders → "Takes effect in round 2"; screenshots.
- [ ] **Step 2: Run** `npm run e2e` and `npm run size -w apps/client` — Expected: all pass, entry < 500 kB.
- [ ] **Step 3: Bump** to 0.9.0; README row; rulings doc; `npm run check`.
- [ ] **Step 4: Commit** `release: 0.9.0`; final review; push `stage-9`; CI green; republish preview; send the updated guide; merge menu.
