# Stage 2 (Economy, v0.2.0) — rulings made during implementation

Decisions taken where the spec and plan left a choice, each with what it costs if wrong. Collected from the execution ledger.

## Rulings

- Setup: Ruling: branch stage-2 from main in the existing clone; the owner asked to finish the next version → plan written and executed without a separate review stop — cost if wrong: plan details the user would have changed.
- Task 1: Ruling: capital levels got an explicit `after` (the level they are built from) in buildings.yaml — needed to decide "capital level reached" for research tiers and upgrades — cost if wrong: none.
- Task 1: Ruling: effect objects stay open (unknown keys allowed if simple values) — later stages add effect keys without schema churn — cost if wrong: a typo in an effect key is not reported.
- Task 1: Ruling: upkeep may use `population`, `foodPerRound`, `goldPerRound` besides resource ids — matches the existing YAML — cost if wrong: none.
- Task 2: Ruling: GameState.version 2 + `seq` (building ids "b<n>") + `market`; v0.1 saves are migrated on every engine entry (applyCommand, endRound, projectFor) and missing resources get the mode's start value — cost if wrong: none.
- Task 2: Ruling: population cap counts finished, switched-on parts even when understaffed (avoids a cap↔workers loop); food/gold upkeep is paid by switched-on parts even when understaffed; production only by staffed parts — cost if wrong: small balance difference.
- Task 2: Ruling: production bonus % applies to `produces` and `foodPerYear`; windmill only to farm parts of its own building; deep shaft only to its mine; rail network and Working Class each −1 worker (min 1); Royal Interest +10 % of gold income as its own line — cost if wrong: balance only.
- Task 2: Ruling: armies cost no population until stage 3 (`army: 0`) — cost if wrong: none.
- Task 3: Ruling: grand building site is `slot: false` (it adds a slot instead of using one); one per field; faction building one per player — cost if wrong: none.
- Task 3: Ruling: extension build time also gets the terrain delta/multiplier; demolishing gives nothing back; capital/settlement cannot be demolished — cost if wrong: balance only.
- Task 3: Ruling: market prices are kept unrounded in the state, each unit costs the rounded price; Market Influence +4 gold per sold unit; Diversion/Iron Supply/Heavy Goods/Knowledge is Power (cross-player or research-point purchases) wait for stage 4 abilities — cost if wrong: those abilities do nothing yet.
- Task 3: Ruling: shared `buildBlocker` / `extendBlocker` / `researchState` serve both the command and the client's build/research panels (one source of truth) — cost if wrong: none.
- Task 4: Ruling: the harvest arrives at the end of the first round of the harvest season (round 7, 19, …); population growth uses the season of the round being ended — cost if wrong: harvest one round earlier/later.
- Task 4: Ruling: hunger penalties: population −1 from the first hungry round, gold penalty from the 6th hungry round in a row ("after 5 rounds"), Emergency Rations delays both by 2 rounds; the gold penalty counts the population after shrinking — cost if wrong: balance only.
- Task 4: Ruling: a building whose inputs are not all in stock does nothing that round (no partial output); new buildings and research work from the round after they finish — cost if wrong: none.
- Task 5: Ruling: foreign visible fields show only finished buildings (typeId, level, extensions); buildings under construction stay hidden — construction is private per spec Review Focus — cost if wrong: players see less of rival fields than intended
- Task 5: Ruling: me.capitalLevel (string|null) instead of me.capital {level, upgrade?}; upgrade already in me.capitalUpgrade — avoids duplicate data — cost: trivial rename
- Task 6: Ruling: ModeData.format (=2); campaign snapshots without it (v0.1) are replaced by the installed mode files on first load (server + Test mode) — the v0.1 snapshot lacks rules.economy, so the new engine cannot run on it; spec §6.2 'apply at next round start' prompt is not built yet — cost if wrong: a host who edited YAML since creating a v0.1 campaign gets those edits immediately
- Task 7: Ruling: build panel reasons come from engine view-rules (viewBuildBlocker/viewExtendBlocker/viewResearchState/viewSlots) that run the engine's own checks on a state rebuilt from the player's view — no second copy of the rules in the client — cost if wrong: a check that needs data the view hides would disagree with the server (server still refuses with 422)
- Task 7: Ruling: More sheet lives inside TabBar.tsx instead of a separate MoreSheet.tsx; extras hidden by CSS below 900px — cost: file layout only
- Task 7: Ruling: staffing switch shown only for parts that need workers (upkeep.population > 0); capital/settlement cannot be demolished from the UI — cost if wrong: a non-staffed consumer cannot be switched off from the UI (command still exists)
- Task 7: Ruling: host Economy row tap opens that seat's view in Test mode, otherwise expands the other resources — spec §8 wording
- Task 8: Ruling: capital upgrade UI (not listed in any plan task) added to the capital row of the Economy tab, with engine capitalUpgradeBlocker shared by command and view — the spec's level chain needs a way to upgrade — cost: placement only
- Task 8: Ruling: market trend shown neutrally (▲/▼ %), not red/green — rising prices are good for sellers and bad for buyers — cost: cosmetic
- Task 8: Ruling: host Research tab = table of research count and points per realm; host Market tab = price list without trade controls — spec §8 "everyone's progress" / "world market prices"
- Final: Ruling: hunger effects on armies (tactical advantage −2, no recruitment), food carts, army supply goods and army population cost left for stage 3 (armies) — no armies to apply them to yet — cost if wrong: none until stage 3
- Final: Ruling: research-point purchases (Iron Supply, Heavy Goods, Knowledge is Power), Diversion and Spread Rumors left for stage 4 — they act across players/market bans — cost if wrong: these abilities do nothing yet when researched
- Final: Ruling: start balance not changed — with docx/Trello values (1 food per person per round, farm 60 food per year, farm research 100 RP at 10 RP/round, no gold income at start) a realm runs out of food around round 9; values are the user's call — cost if wrong: test games starve early until rules.yaml/buildings.yaml values are adjusted

## Fixed in the final review

- foreign field stage revealed construction (isBuilt counted buildings with roundsLeft) — project-economy 'does not reveal a rival's building site through the field stage' RED→GREEN, suite 278/278
- weather harvest effects (rain +1 / sandstorm -5 per food building) were shown but not applied — round-economy 'adds the weather of the year to the next harvest' RED→GREEN, suite 279/279

Final review: self-review by the implementer (no separate reviewer).
