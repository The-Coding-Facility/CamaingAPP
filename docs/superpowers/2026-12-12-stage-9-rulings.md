# Stage 9 (v0.9.0) — rulings and deferred points

Plan: `docs/superpowers/plans/2026-12-12-stage-9-building-cards.md`. Spec: `docs/superpowers/specs/2026-12-12-stage-9-building-cards-design.md`.
Owner's requests: what is being built and how long it takes, on the map and under it; building cards in hexagons
(red when inactive, a hammer with the rounds left while built) that turn to show the extensions with their own signs
and what they do, one card at a time; +25 food from the capital; the start decree Close Borders (no new population,
1 AP and 1 prestige once, a round to take effect and a round to lift). Extensions stay at 2 slots.

## Rulings

- Ruling: no plan review stop — the owner approved the design ("Ja bitte") after I said the version would be built in one go — cost if wrong: the owner wanted to read the plan.
- Task 1: Ruling: 49 distinct sign names (67 assignments incl. the header comment, some shared) instead of the plan's ~30 — every building and extension gets a fitting sign; shared names reuse one glyph — cost if wrong: a few more glyph paths to draw in Task 3
- Task 1: Ruling: NO_MODS in engine realm.ts gained noGrowth: 0 — required by the Mods type once the schema adds the key — none
- Task 2: Ruling: pending decrees take effect right after the round number advances (next to expireRealmEffects), so a decree issued in round r is active during r+1 and pays its first upkeep at the end of r+1 — matches spec rule 4 ("active at the start of round issue+n") — cost if wrong: one round of upkeep earlier/later
- Task 2: Ruling: setDecree now refuses a second issue (ALREADY) and revoking an inactive decree (NOT_ACTIVE) instead of a silent no-op; revoking a pending issue cancels it (event decreeRevoked with cancelled:true) — needed so a costed decree cannot be paid twice — cost if wrong: a stale client button shows an error instead of nothing
- Task 2: Ruling: a decree that lapses for unpaid upkeep also drops its pending revoke — otherwise the revoke would fire on a decree that is gone — none
- Task 2: Ruling: round-economy food expectations get + CF (25); the starvation test runs with a mode copy without capital food so it still starves; client tests "negative net in red" set population 45 so food stays negative; economy start test food net −20 → +5 — the new capital food changes those numbers — none
- Task 3: Ruling: BuildingSign renders its own small <svg> (glyph or first letter, '?' for an unknown building) so it works both in HTML and nested inside the hexagon SVG — the plan left the element open — none
- Task 4: Ruling: the 'other realm' and 'finished field' tests pass before the feature (they guard absence) — kept as regression guards; the projection already strips other realms' construction — none
- Task 5: Ruling: card texts live in their own i18n section `buildingCards.*` (not `campaign.cards`) — the test harness treats `campaign` as flat strings — none
- Task 5: Ruling: a building whose type has no extensions (capital, road …) shows "Has no extensions." plus its own effect lines on the back; free slots are summed in one line ("Free slot" / "2 free slots") — the plan did not cover these — cost if wrong: wording only
- Task 5: Ruling: extension hexagons use the same states as the building (red when that extension is switched off or unstaffed, hammer + rounds while pending) — follows the user's rule for buildings — none
- Task 6: Ruling: the delay line is two sentences ("Takes effect next round. Lifting it takes a round.") built from separate on/off plural keys; upkeep is hidden when a decree has none; proclaim is disabled with the shortage named when the one-time cost cannot be paid; a waiting revoke shows a disabled "Revoke" — the plan fixed only the main texts — cost if wrong: wording only
- Task 6: Ruling: the edicts handbook entry gains a Close Borders sentence; no roadmap item was added for 0.9.0 — keeps the roadmap about larger stages — none
- Task 7: Ruling: Close Borders' own text no longer repeats the delay; the decree card shows cost and delay from the data — the e2e screenshot showed the delay twice — cost if wrong: none.
- Task 7: Ruling: building cards are 168 px high (the plan named no size) — enough for two extension lines on a phone; longer texts scroll on the back — cost if wrong: looks only.

## Final review

Self-review by the author (no separate reviewer was used): the five Review Focus cases each have a test; full check
688/688, e2e 31/31 on a phone in both looks, entry chunk 448.1 kB.

## Deferred

- Minor: a decree refused as ALREADY (only reachable from an outdated screen) shows the treaty wording "There already is such a treaty or offer."
- Minor: NOT_ACTIVE (revoking a decree that already lapsed, from an outdated screen) has no text and shows the code.
