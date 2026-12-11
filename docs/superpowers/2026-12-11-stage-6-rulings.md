# Stage 6 (v0.6.0 "Abilities") — rulings and deferred points

Plan: `docs/superpowers/plans/2026-12-11-stage-6-abilities.md`. Spec: `docs/superpowers/specs/2026-12-11-stage-6-abilities-design.md`.
Owner's requests: campaign menu in groups, research path as one decision (Foundations open to all), an older-looking
parchment map in Fantasy, plus abilities as real rules and start missions. Start research points stay at 400; realms
already start without troops.

## Rulings

- Ruling: no plan review stop — the owner approved the design and asked for the version (as in stages 2–5) — cost if wrong: the owner wanted to review the plan.
- Ruling: Diplomatic Ambition shortens the embassy's build time as approved, but embassies are not buildable yet (stage-locked since stage 2), so the ability has no effect until embassies come; the roadmap lists "Embassies" as next — cost if wrong: one researched ability without effect for now.
- Task 1: Ruling: the Windows app keeps edited mode copies on update; a copy that no longer loads (old `rules.yaml` without the new section) falls back to the shipped mode of the same folder instead of disappearing — cost if wrong: a player's broken edit is replaced by the shipped rules (a warning is logged).
- Task 1: Ruling: the counting-number test got 5 s instead of 2 s (it timed out once under full-suite load) — cost if wrong: none (test only).
- Task 2: Ruling: a Forced March step is free and does not count as a move (the next move costs what it would have cost); cancelling it gives the free step back; once per realm per round — cost if wrong: the extra field is cheaper or dearer than meant.
- Task 2: Ruling: bans count the casting round: Spread Rumors 2 rounds = this and the next round, Ceasefire 3 rounds; a ceasefire also halts marches planned before it, without a battle — cost if wrong: one round more or less.
- Task 3: Ruling: "enemy land" for slower healing = land of a realm without a no-attack treaty (allies' and pact partners' land heals normally) — cost if wrong: armies in allied land heal faster than meant.
- Task 3: Ruling: Diversion pays its holders out of the market (the buyer pays the normal price), only on gold purchases; several holders split the share — cost if wrong: gold enters the game instead of moving between realms.
- Task 3: Ruling: research-point purchases move market prices like gold purchases; prestige has a fixed price of 10 research points — cost if wrong: prices.
- Task 4: Ruling: the start-missions setting is optional (old campaigns mean "off") — cost if wrong: none.
- Task 4: Ruling: a mission's deadline counts the round of choosing as its first round; mission texts show in the reader's language — cost if wrong: one round more or less.
- Task 5: Ruling: servers set up with 0.5.0 have no record of their defaults, so only missing entries are added there; deletions made under 0.5.0 were not recorded and those entries come back once — cost if wrong: an admin deletes an entry again.
- Task 5: Ruling: the roadmap gains "Embassies" (planned, next) — cost if wrong: none.
- Task 6: Ruling: the menu sits at the top on phones too (the owner's chosen layout); the old bottom bar and "More" sheet are gone; ⚙ is a sixth, icon-only group "Campaign" with Players and Settings; a group with one page shows no second row — cost if wrong: thumbs reach less on big phones.
- Task 8: Ruling: with Knowledge is Power, prestige appears as a market row bought only with research points (fixed price, no trend); a barred realm sees the market but cannot trade — cost if wrong: none.
- Task 9: Ruling: the wizard stores the missions NOT offered, so "all ticked" means all, also missions added to the mode later; the choice shows on Overview and in Quests until made, the host's overview is in Quests — cost if wrong: none.
- Task 10: Ruling: paper grain, stains and folds are a cached CSS background on the layer that pans with the map; only the ink hex outlines use an SVG filter, once for the whole map — cost if wrong: grain looks slightly soft when zoomed far in.
- Task 10: Ruling: Last Will is a table helper roll in the battle window (nothing stored), shown only to the fallen mage's owner; a mage is unit type "mage" — cost if wrong: the host cannot roll it for a player; a mode with another mage type gets no offer.
- Task 11: Ruling: the e2e checks that the path decision is offered and locked behind a Great Castle in a fresh campaign; the confirm step is covered by `research-path.test.tsx` — cost if wrong: none.
- Task 11: Ruling: two phone fixes found in the screenshots — the campaign title was squeezed to nothing (the header buttons now move below the title when needed) and a group's row kept the previous group's scroll position (each group gets its own row; the page shown scrolls into sight) — cost if wrong: one more header line on phones.

- Follow-up (owner's request after the review): Ruling: a small terrain icon sits in the middle of every field that has been seen (explored fields dimmed with the field); the capital's crown, a settlement or a battle keep the middle and hide it, an army on the field pushes it up; a terrain a mode adds without a drawing shows the first letter of its name — cost if wrong: on fields with a crown, settlement or battle the terrain shows only by its colour.

## Final review

Self-review of the whole branch (no reviewer agent was started in this session). Checked the plan's review focus:
rumor bans block only `trade` (merchants are not the world market), ceasefire halts marches planned before it,
Forced March is refused for units, hordes, without research or prestige and resets at round end, missions are
hidden from other players (host sees all), v4 saves load with empty ability and mission state. No critical or
important findings.

## Deferred

- Minor (deferred): on servers first set up with 0.5.0, admin deletions of default entries were not recorded and unedited defaults are not updated there (only missing entries are added).
- Diplomatic Ambition waits for embassies.
- Food balance is still open (as after 0.5.0).
