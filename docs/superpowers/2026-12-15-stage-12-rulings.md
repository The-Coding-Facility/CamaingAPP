# Stage 12 (v0.12.0) — rulings and deferred points

Plan: `docs/superpowers/plans/2026-12-15-stage-12.md`. Spec: `docs/superpowers/specs/2026-12-15-stage-12-design.md`.
Owner's request (2026-12-15): playable mode versions; build directly in the field window and an "i" per field; host
approval of purchases with a deputy; a price list for all modes (template, upload, equipment purchases, changes at the
round change); neutral armies and bases; for Burning Worlds the Burned map and a faction configuration with a
placeholder faction type. One big version, built on 0.11.0 (main fd7c8c3), branch `v0-12-0`.

## Rulings

- Ruling: no design approval stop — the owner asked "questions before you start?", answered them, and got the builder calls in a message — cost if wrong: owner corrects mid-way
- Task 1: Ruling: archived version folders are never editable copies — installers always replace versions/ with the shipped ones; the Windows app always takes archived versions from the app — cost if wrong: an admin edit inside versions/ is lost on update
- Task 2: Ruling: unavailable buildings in the field window hide behind "Show N unavailable" so the window stays short; the economy page keeps the full build window — cost if wrong: one more tap to see why something cannot be built
- Task 3: Ruling: players get a new "upgradeSoldier" command (extra points + equipment, paid in gold) — before 0.12 only the host could edit soldiers, and "editing" needed something to approve — cost if wrong: one more player action than asked
- Task 3: Ruling: switching approval off during a campaign approves everything waiting — cost if wrong: a pending cheap recruit counts as typed
- Task 4: Ruling: wizard step 'priceList' sits after 'map' and before 'players' for every mode — spec wants the list in all modes; BW's faction steps (Task 7) go before it — cost if wrong: step order changes again in Task 7
- Task 5: Ruling: neutral values live in each mode's battle.yaml as 'neutrals:' (schema default when missing) — the owner edits them like neutralCamp; Crowns/Starfall keep their version numbers because nothing changes unless a host switches neutrals on — cost if wrong: a version bump + archive for those two modes
- Task 5: Ruling: the Burning Worlds 0.1.0 archive (Task 6) must be copied from the 0.11.0 release (git show fd7c8c3:modes/burning-worlds/…), not from the working tree, which now has the neutrals block — cost if wrong: archive differs slightly from what was released
- Task 5: Ruling: armies move after the realms' marches (step 1), always one random step when a free neighbour exists; they may enter realm land (blocking that field's income) and attack only combat forces; wagons/convoys are passed by — cost if wrong: tuning of the roaming rules
- Task 5: Ruling: several realms marching onto one neutral army/base all attack it together (neutral defends alone) — cost if wrong: rare edge case at the table
- Task 6: Ruling: Burned's Ruin is the existing 'ruins' terrain (Ruins/Ruinen, defender +1) instead of a new id — one terrain, same rule — cost if wrong: rename the terrain
- Task 6: Ruling: the Standard/Burned question sits in the wizard's first step, under the mode choice (it is the first BW-specific question); the map step then shows a desert-share slider (steps of 5 %) instead of rivers, ruins and terrain mix — cost if wrong: move the radios
- Task 6: Ruling: city clusters keep at least one open field between them (that is what makes them never chain), so low desert shares stop short of their target; 0 % desert still leaves desert gaps — cost if wrong: cluster rule tuning
- Task 6: Ruling: the map key keeps the variant in the two reserved bits and the desert share in the first weight slot; old keys read as standard maps — cost if wrong: none for existing keys
- Task 7: Ruling: created factions get ids faction_1 …; their 4 research entries are an own group in the first research tier (only that faction sees and researches it); abilities become traits 'Name: text'; the special resource is the shared faction_resource id, named per faction — cost if wrong: ids are stored in campaigns once created
- Task 7: Ruling: the configuration file is JSON (kind war-forge-factions, version 1) with the price list inside in its text form; 'Save configuration' sits on the Price list step (the last of the three) — cost if wrong: file format change
- Task 7: Ruling: no mode-data format bump in 0.12.0 — new mode fields are optional or only read when the campaign setting exists, so running campaigns keep their snapshots (a refresh would move old Burning Worlds campaigns to 0.1.1) — cost if wrong: an old snapshot missing battle.neutrals could only matter with neutrals on, which old campaigns cannot have
- Task 7: Ruling: the server and the test-mode backend apply the created factions when they take the snapshot, and again when a snapshot is refreshed after an app update; invite previews list the campaign's own factions — cost if wrong: none
- Task 8: Ruling: test mode — after factions are created, a player whose faction is no longer on offer gets the next created faction (found by a new test; the players step showed created factions but kept gang ids) — cost if wrong: none

## Deferred minors

- a player who retreats from a neutral army's attack leaves the army on its old field — it only takes the field after a reported win
- a map key that names a map variant is accepted by the wizard for a mode without variants; the error only shows when the campaign is created
- the editing guide's sections 1–6 still describe the 20 files without the optional faction-types.yaml (section 8 and 9 name it)

## Final review

Self-review of the whole branch against the plan's Review Focus (no subagent): pending approvals block Ready and the
host-less advance; a price list update applies once at the round change with one chat message; neutral armies never
enter impassable fields, bases or other armies, and a won battle removes them; a campaign on an older mode version keeps
it after a format refresh (server and test mode); a created faction's research is shown to and researchable by that
faction only. Checks: 920 unit tests, lint, typecheck, client and server builds, bundle size 448 kB of 500 kB, 38
end-to-end tests including the new phone-screen spec `e2e/stage12.spec.ts`, and the server install test with archived
mode versions.
