# Stage 7 (v0.7.0 "Embassies") — rulings and deferred points

Plan: `docs/superpowers/plans/2026-12-11-stage-7-embassies.md`. Spec: `docs/superpowers/specs/2026-12-11-stage-7-embassies-design.md`.
Owner's decisions: with advanced diplomacy on, treaties that are embassy extensions need the proposer's embassy with
that extension; off, everything stays as in 0.6.0. The played-back rules (negotiations as an offer, embassy on a seen
field, extensions, spy network, expulsion, flag) and the design with approach B were approved.

## Rulings

- Ruling: no plan review stop — the owner approved the design and agreed that the version is built in one go after it — cost if wrong: the owner wanted to read the plan first.
- Task 1: Ruling: the diplomacy page names a negotiations offer "Negotiations" right away, so the client compiles with the widened offer kind — cost if wrong: none.
- Task 2: Ruling: missing research for the embassy or an extension answers RESEARCH_REQUIRED (the building code the build panel already explains) — cost if wrong: none.
- Task 2: Ruling: the view-based rule checks (recruit panel) carry the viewer's embassies, so the client counts embassy staff like the engine — cost if wrong: none.
- Task 2: Ruling: the normal build menu answers FOREIGN_ONLY for buildings whose data says onlyInForeignTerritory (the embassy), replacing the old stage lock — cost if wrong: none.
- Task 3: Ruling: a realm that falls in a round loses its embassies at the next round end (elimination is decided after the embassy check) — cost if wrong: one round of a fallen realm's embassy.
- Task 4: Ruling: no separate embassy tutorial page — tutorials belong to pages; the Diplomacy tutorial now explains negotiations and embassies — cost if wrong: none.
- Task 4: Ruling: with embassies done, the roadmap's "Balance pass" becomes planned/next — cost if wrong: the owner wanted another item next.
- Task 5: Ruling: the embassy section sits inside each realm card on the Diplomacy page; field choices read "Field q,r · terrain" — cost if wrong: none.
- Task 6: Ruling: the flag sits at the left edge of the field (several side by side), dimmed while built; answered negotiation offers read "Negotiations" in the chronicle — cost if wrong: none.
- Task 7: Ruling: the e2e test switches fog of war off so Anna sees Brand's land on a phone-sized map — cost if wrong: none.

## Smaller calls from the design (approved with it)

- After an expulsion, negotiations may be offered again.
- No host tools for embassies; host treaty offers skip the gate.
- Building needs the target field to be visible now (with fog of war off, every field is).
- Embassy staff stays bound when the population shrinks.

## Final review

Self-review of the whole branch (no reviewer agent was started). Review focus: advanced diplomacy off (0.6.0
behaviour, embassy commands refused), owner conquering the embassy field (embassy lost), third realms and fog (no
embassy unless the field is seen), expulsion with a treaty in force (treaty stays, new offer needs an embassy), mutual
negotiation offers (one negotiation) — each pinned by an engine test. No critical or important findings.

## Deferred

- The host's Diplomacy page lists treaties but not embassies (the host sees embassy flags on the atlas).
- Food balance is still open (now "Balance pass", planned next on the roadmap).
