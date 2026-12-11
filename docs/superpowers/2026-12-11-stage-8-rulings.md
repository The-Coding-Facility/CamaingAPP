# Stage 8 (v0.8.0) — rulings and deferred points

Plan: `docs/superpowers/plans/2026-12-11-stage-8-research-info.md`. Spec: `docs/superpowers/specs/2026-12-11-stage-8-research-info-design.md`.
Owner's requests: research icons with an "i" (data plus a purpose sentence), 5 gold per head, +1 prestige from the
capital, "Atlas" for the Fantasy map group; border fields gaining control on their own with the field sheet showing
the control; no balancing, instead a guide (PDF) to where everything can be edited.

## Rulings

- Ruling: no plan review stop — the owner approved the design after I said the version would be built in one go — cost if wrong: the owner wanted to read the plan.
- Ruling: border control restores what the Field Manual already promised ("Fields next to your land gain control each round") but the engine never did — cost if wrong: none.
- Task 2: Ruling: gold per head is not raised by Royal Interest or the Tax reform decree (the round pays Royal Interest on building gold only); two tests that counted exact gold now include the head gold — cost if wrong: those were meant to boost head gold too.
- Task 2: Ruling: forces still gain control on fields that cannot be claimed (as before); only the border gain needs claimable terrain — cost if wrong: none.
- Task 3: Ruling: the tree has 88 entries, not 87 as the design said; all 88 have a purpose sentence — cost if wrong: none.
- Task 4: Ruling: a path entry (Art of War etc.) shows the path icon although it also unlocks a capital level; its info lists both — cost if wrong: none.
- Task 5: Ruling: the economy test for the new income lines passed at once (the lines come from the engine through the existing list); kept as a regression test — cost if wrong: none.
- Task 5: Ruling: the control note shows on unclaimed, claimable, visible fields where the viewer can act — cost if wrong: the host or a spectator sees only the bar.
- Task 6: Ruling: the guide script builds every guide in docs/guides (or the ones named) — cost if wrong: none.
- Ruling (design): the guide is in English like the server guide (project rule); new rule values are optional with the shipped defaults so edited 0.7.0 files keep loading — cost if wrong: the owner wanted a German guide.

## Final review

Self-review of the whole branch (no reviewer agent was started). Review focus: a field bordering two realms
(both gain, once each), a force on a border vs. a non-border field (50 % / 25 %) and non-claimable border terrain (0),
gold per head against the Fortified City's gold store, a 0.7.0 `rules.yaml` without the new keys, a research entry
without a purpose sentence — each pinned by a test. No critical or important findings in the new work.

## Deferred

- Found, not caused by this version: the Tax reform decree's +15 % gold shows on the Economy page but is never paid at round end — the decree costs 2 prestige per round for nothing. A small fix for the next version.
- Balance stays on the roadmap for after the first real campaigns.
