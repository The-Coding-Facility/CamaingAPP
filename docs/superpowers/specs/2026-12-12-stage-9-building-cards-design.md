# Stage 9 (v0.9.0) — building cards, construction on the map, Close Borders — design

## Intent

The owner asked for the next version with these changes (their words, condensed):

- See on the map what is being built and how long it still takes, and in the field information under the map.
- A sign for every building type. Under the map, where the field info is, one card per building: a hexagon shows
  which building stands there; inactive → red; under construction → a hammer over it plus the rounds left.
  Tapping a card turns it over: the building's extensions, each in its hexagon with a small sign (signs for all
  extensions too), and under them what they do. Tapping another card turns the previous one back.
- +25 food per round produced by the starting building (the capital).
- A decree available from the start, "Close Borders" / "Grenzen schließen": no more population joins; costs 1 AP and
  1 prestige; takes one round to take effect and one round to lift.

Answers: extensions stay at 2 per building ("there are exceptions with up to three places, e.g. on plains" — read
as the number of cards: plains have 2 building slots plus the settlement, and the Large field adds a slot); Close
Borders is paid once when issued, lifting is free; 0.8.0 was merged into main first. The Tax reform bug found in
0.8.0 (its gold bonus is shown but never paid) is fixed along the way, as offered.

## Goals

- Atlas: a hammer with the rounds left on every visible field with a building or extension under construction
  (the shortest remaining time when there are several).
- Field sheet: a row of building cards (capital/settlement first, then slot buildings in order); front = hexagon with
  the building's sign, red when inactive, hammer + rounds when under construction; back = `maxExtensions` hexagons
  (built extension with its sign, an extension under construction with hammer + rounds, empty slot) and a line per
  built/pending extension saying what it does. One card turned at a time.
- Signs: every building and every extension of Crowns and Blades has an `icon` in `buildings.yaml` naming one of the
  app's glyphs; unknown or missing names fall back to the first letter.
- Capital: +25 food per round (`rules.yaml` → `economy.capitalFoodPerRound`), listed as income.
- Decrees may have a one-time `cost` and a `delay` (rounds until they take effect / until a revoke takes effect).
  Close Borders: cost 1 AP + 1 prestige, delay 1/1, no upkeep, effect `noGrowth` (population growth stops).
- Tax reform's +15 % gold is paid at round end as shown.

## Non-goals

- No change to the number of extensions per building or building slots.
- No other balance changes beyond the +25 food.
- Close Borders stops natural growth only; population from events or edicts is not blocked.

## Anti-goals

- The map must stay fast (the map-perf test): construction marks drawn like flags, no per-frame work.
- Cards must work on a phone (tap targets ≥ 44 px, readable descriptions) and with reduced motion (no animation).
- Decrees without the new keys behave exactly as before (immediate, upkeep only).

## Approaches

- **Signs.** A: a glyph set of ~30 line drawings and an `icon` name per building/extension in `buildings.yaml`
  (chosen — editable, new content gets a sign without code). B: 70 bespoke drawings hard-wired in code (not editable).
- **Cards.** A real flip (CSS 3D turn; reduced motion → instant swap) (chosen — it is what the owner described).
  An expand-below fallback was considered and dropped.
- **Close Borders.** A: generic decree `cost` + `delay` in `edicts.yaml` (chosen — other decrees can use it).
  B: a special case for this decree only.
- **Map hammer.** Drawn in the field's own group at the right edge, like the embassy flag.

The owner spoke about outcomes; the picks were stated as mine.

## Rules

1. Construction mark: a field shows the hammer when one of its buildings has `roundsLeft > 0` or a pending extension
   with rounds left; the number is the smallest such value. Only for fields the viewer sees with buildings.
2. Card states: under construction (hammer, rounds) wins over inactive; inactive = switched off, or (own realm)
   not staffed this round.
3. Capital food: every round, every capital level, through fixed income (flow label `capital`).
4. Decree with `delay.on = n`: issuing pays `cost` at once and records it as pending; it becomes active at the start
   of round (issue round + n). Revoking with `delay.off = n`: stays active until round (revoke round + n). Upkeep is
   paid only while active. A pending decree can be cancelled (no refund). Without `delay` / `cost`: as today.
5. `noGrowth` (decree mod): the realm's population does not grow while active.
6. Tax reform: its `goldIncomePct` is paid at round end on building gold (same base as shown).

## Data, engine, client

- Schemas: building/extension `icon?: string`; decree `cost?`, `delay?: { on, off }`; mod `noGrowth`;
  `economy.capitalFoodPerRound` (default 25). Mode data format 7.
- State: `edicts.pending: { decreeId, on, round }[]` (migration adds `[]`); state version 7.
- Engine: decree issue/revoke with cost and delay, activation at round start, growth check, edict gold paid,
  capital food income, projection of pending decrees for the owner.
- Client: glyph set + `BuildingSign`; Atlas hammer; `BuildingCards` in the field sheet; edicts page shows pending
  decrees ("takes effect in round N" / "ends in round N") and the one-time cost.
- Content: Close Borders texts, handbook entry on building cards, note `v0-9-0`, README, editing guide (icon key,
  decree cost/delay, capital food).

## Left to the builder

The glyph drawings, card dimensions and animation timing, exact texts, file split, test names.
