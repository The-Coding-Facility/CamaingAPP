# Stage 11 (v0.11.0) — rulings and deferred points

Plan: `docs/superpowers/plans/2026-12-15-stage-11-burning-worlds.md`. Spec: `docs/superpowers/specs/2026-12-15-stage-11-burning-worlds-design.md`.
Owner's request: a game mode "Burning Worlds" for a gang skirmish game, without licensed names — no diplomacy, Credits as
the only resource, no building extensions (only buildings), one building per field, nothing like villages, placeholder
faction abilities. Answers: hex territories, research paid with Credits, a hideout with upgrade levels, random events,
start missions and weather (no merchants after battles). Built on 0.10.1 (branch `starfall-look`).

## Rulings

- Ruling: no plan review stop — the owner answered the four open questions and leaves the rest to the builder, as for 0.10.0 — cost if wrong: the owner may have wanted to read the plan first
- Task 1: Ruling: pruning of absent resources happens at the end of every entry point (createGame, applyCommand, applyHostCommand, endRound) instead of guarding every producer — one rule, no leak can be missed; explicit guards only where logic depends on it (population check, growth, workers, view) — cost if wrong: a resource that is absent but read mid-command counts as 0
- Task 1: Ruling: minimal test fixture claim prestige 5 → 0 — the fixture has no prestige, the new loader check makes that unplayable state an error — cost if wrong: none (fixture only)
- Task 2: Ruling: with enabled: false the rest of diplomacy.yaml / merchants.yaml may be left out; the loader fills harmless tables so engine types stay non-optional — cost if wrong: none visible; the filled tables are never offered
- Task 3: Ruling: new engine rule rules.start.territory (BW: 2) — with one slot per territory and the hideout filling its own, a gang could build nothing in round 1 — cost if wrong: owner may prefer a bare hideout start (set 0)
- Task 3: Ruling: hex starts with fewer than 2 passable neighbours get a ford / open land (found: BW seed 2026 and C&B seed 5 boxed a realm in); the C&B map-key stability hash was updated because that key had exactly such a start — cost if wrong: one map key yields one different field than 0.10
- Task 3: Ruling: mode.yaml order (C&B 1, Starfall 2, BW 3) — alphabetical listing made Burning Worlds the wizard default — cost if wrong: none
- Task 3: Ruling: hideout (capital) uses the territory slot (slot: true), so one building per territory holds for the hideout too — cost if wrong: owner may want a building beside the hideout
- Task 4: Ruling: the mode summary gains diplomacy/merchants flags (absent = true) so the wizard can hide merchant threshold and advanced diplomacy — cost if wrong: none
- Task 5: Ruling: the mode gold name replaces "gold" in effect, treasury and recruit texts when it is not "Gold" (Starfall now says Credits there too) — cost if wrong: none
- Task 5: Ruling: "Build here" is hidden on a field with no free slot, no slot-less building and no building with extensions — Burning Worlds territories with their building are full — cost if wrong: none
- Task 5: Ruling: hex fields, build panel and research unlocks use the mode labels (Territory, Hideout; C&B en unchanged, C&B de research unlock now "Hauptgebäude: …" instead of "Hauptstadt: …") — cost if wrong: one German wording in C&B

## Final review

Self-review (no subagent; the owner did not ask for one).

- Final: fixed host createOffer accepted treaties with diplomacy off — burning-worlds-game "refuses diplomacy, also when the host proposes a treaty" RED→GREEN, suite 833/833

## Deferred minors

- the join screen shows an empty line where a faction resource would be (Burning Worlds gangs have none)
- error texts NOT_ENOUGH_GOLD / NEGATIVE_GOLD and the wizard label "Starting gold" still say gold in modes whose gold is called Credits
- the map view switch "Diplomatic" stays in Burning Worlds (it shows who owns what)
