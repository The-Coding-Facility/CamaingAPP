# Stage 13 (v0.13.0) — rulings and deferred points

Plan: `docs/superpowers/plans/2026-12-16-stage-13.md`. Spec: `docs/superpowers/specs/2026-12-16-stage-13-faction-types-design.md`.
Owner's request (2026-12-16): faction types for every gang archetype of a published gang skirmish game, under neutral
names, replacing the placeholder type; Burning Worlds 0.2.0 with 0.1.1 no longer selectable; 6 rounds per building;
special abilities per faction (e.g. the police levy taxes). Built on 0.12.0 (main ab238da), branch `v0-13-0`.

## Rulings

- Ruling: no plan review stop — the owner said "leg bitte los" after the design in the chat, as in earlier stages — cost if wrong: owner corrects mid-way
- Ruling: build time 6 rounds applies to every building and the hideout upgrade — owner did not object to this reading in the design message — cost if wrong: change numbers in buildings.yaml/rules.yaml
- Task 1: Ruling: plunder in a mode without a plunder resource was silently dropped (Burning Worlds since 0.11.0); new battle.plunderResource (default plunder) lets 0.2.0 pay it as Credits — the archived 0.1.0 keeps the default and plays unchanged — cost if wrong: BW 0.2.0 battles pay Credits loot
- Task 1: Ruling: the summed effects in the player view are called me.bonuses (PlayerState already has an effects list) — cost if wrong: none
- Task 2: Ruling: a typed faction keeps its own traits from factions.yaml after the type's four abilities (none in 0.2.0) — cost if wrong: none
- Task 2: Ruling: the join screen shows the chosen faction's abilities in one box under the list instead of inside every card (15 factions × 4 abilities would not fit a phone) — cost if wrong: one tap to compare factions
- Task 3: Ruling: new effect key creditsPct (+% Credits from hideout and buildings) — productionPct only raises 'produces' outputs, which Burning Worlds buildings do not use — cost if wrong: none
- Task 3: Ruling: the 0.11.0 game test now runs on the archived Burning Worlds 0.1.0 (proves 0.1.0 still plays unchanged); a new 0.2.0 campaign test covers taxes, special resource, 6-round building and type research — cost if wrong: none
- Task 3: Ruling: research and ability costs/values: type research costs 10/20/30/40 of the special resource; resources earned +1 per territory, +2–3 per round, +2–3 per kill or +2–3 per battle (all TEMPORARY) — cost if wrong: balance pass
- Final: Ruling: CI failed on new ShellCheck rules (SC2336 cp -r, SC2337 grep -q in a pipe) from a newer shellcheck-py on the runner, not from this change; fixed the scripts (cp -R, grep with <<<) instead of pinning ShellCheck — cost if wrong: a future ShellCheck release can flag new rules again

## Deferred minors

- campaigns created in 0.12.0 with the placeholder faction type cannot be re-built from the mode files after a future mode-data format change (the type is gone); no format change happens in 0.13.0, so they keep running
- type research entries show the "!" kind icon (they unlock nothing, they give bonuses)
- the faction card repeats the name as "Faction type: …" when a ready faction is named like its type

## Final review

Self-review of the whole branch against the plan's Review Focus (no subagent): special-resource research never charges
Credits and the other way round; build bonuses never go below 1 round; created factions drop the replaced factions'
research groups; Burning Worlds 0.1.0 still loads and plays unchanged (its 0.11.0 game test now runs on the archive);
`anyFactionItems` works in the engine and in the picker. Checks: 948 unit tests, lint, typecheck, client and server
builds, bundle size 448 kB of 500 kB, 40 end-to-end tests including the new phone-screen spec `e2e/stage13.spec.ts`.
