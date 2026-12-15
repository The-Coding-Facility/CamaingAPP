# Stage 10 (v0.10.0) — rulings and deferred points

Plan: `docs/superpowers/plans/2026-12-14-stage-10-starfall.md`. Spec: `docs/superpowers/specs/2026-12-14-stage-10-starfall-design.md`.
Owner's requests: the wagon start plus the small leftover points, and a second game mode "Starfall" for far-future
armies without any licensed names — a campaign over planets to conquer (each world is one field), armies recruited and
supplied by food ships (own ships per realm, carried by armies; no automatic supply in enemy land, otherwise yes),
battles on arrival at a hostile planet, its own buildings (agri complex +food, industry complex +industry, spaceport
+movement, research station research, relic shrine +2 morale) and planet actions (operations, fortification, spy
network, recruiting). One update; every further decision handed to the builder ("Mache alles so wie du denkst").

## Rulings

- Ruling: no plan review stop — the owner handed every decision to the builder ("Mache alles so wie du denkst") and asked for one update — cost if wrong: the owner wanted to read the design first.
- Task 1: Ruling: mode data format goes to 8 already in Task 1 (the map settings gained topology/routes/ruinsTerrain/wizardLabels) — older snapshots refresh from the files as before — none
- Task 1: Ruling: the wizard gets the mode's terrain names and own words for map settings through the mode summary (topology, terrainNames, mapgenLabels) — needed so Starfall's wizard does not show forest/swamp sliders — none
- Task 1: Ruling: routes maps: planets ≥ minSpacing hexes apart on a growing lattice; network = Euclidean MST + `nearest` routes + `rivers` extra routes, never crossing and never passing within 0.6 of another planet; garrisons ≥ 2 jumps from starts with twice the camp chance — design left the details to the builder — cost if wrong: maps look denser/sparser
- Task 2: Ruling: until founding, a wagon realm lives under the first capital level's population cap and treasury limit (else round end cut its population to 0 and disbanded its troops) — found by the battle test — cost if wrong: none
- Task 2: Ruling: wagons are never harmed: they cannot enter foreign land or foreign forces, an enemy may stand on their field, founding needs a field without foreign forces; founding refuses neutral camps — design said "never fight" — cost if wrong: a realm could shelter behind its wagon in rounds 1–2
- Task 2: Ruling: the auto-founding happens first thing at the end of the last wagon round, so the new capital already produces in that round — none
- Task 3: Ruling: on a neutral field the defender's allies (anyone not hostile to it) stay out of the battle instead of being placed on one side with it — a battle side is one realm; this keeps allies from fighting each other — cost if wrong: allies cannot help a friend on a neutral field
- Task 3: Ruling: the host is reminded of appointments he accepted or proposed, without a separate e-mail switch (hosts have none) — cost if wrong: a host gets a mail he did not want
- Task 4: Ruling: no new `tacticalDefense` effect — the existing `tacticalAdvantageDefender` building effect already does it; vision uses the existing `visionRange` effect name (was only read for the watchtower) — avoids two names for one rule — none
- Task 4: Ruling: morale advantage = floor(own morale / advantagePer) per side, then net against the strongest opponent like every other advantage (design said "per 5 points of difference") — the battle window already nets the sides — cost if wrong: small rounding differences
- Task 4: Ruling: operations are a new mode file `operations.yaml` (Crowns and Blades: `{}`); results: resources, population (up to the cap), slots, morale, cure, reveal; the Excavation "ancient item" becomes a morale chance (no item system for operations) — cost if wrong: one reward differs from the design table
- Task 5: Ruling: ships are ordered and paid in the round and launched at its end (empty), then loaded by the refill step from the realm's food — "appear next round, loaded" — none
- Task 5: Ruling: cargo docks raise the capacity of every ship of the realm (`cargoBonus`, realm-wide), orbital shipyards lower the cost on their planet (`shipCostPct`) — simplest readable rule — cost if wrong: ships are fuller than the owner expects
- Task 5: Ruling: a convoy is lost to hostile soldiers on its field at round end wherever that is (also on own planets an enemy holds) — cost if wrong: none
- Task 6: Ruling: the four new signs (rocket, satellite, atom, planet) are added to the client glyph table here instead of Task 8 — Task 6's icon test needs them — none
- Task 6: Ruling: operations.yaml gets load cross-checks (resources, planet types, research nodes) like every other file — a typo would otherwise only fail during play — none
- Task 6: Ruling: new building effect `onePerField: true` (spaceport, fortification, spy network) — stacked slot-less fortifications would make a planet unbeatable — cost if wrong: hosts who want stacking remove one line
- Task 6: Ruling: the repo-wide denylist now also blocks the source game's words; planet types read "Megacity world" (not the source term), resources are fuel/medical — licence safety — none
- Task 6: Ruling: the owner's eight planet actions/buildings (agri, industry, spaceport, research station, relic shrine, fortification, spy network, garrison) need no research; extensions do — the build menu is there from round 1 — cost if wrong: a shallower tree than expected
- Task 6: Ruling: Starfall starts with 300 industry and 100 fuel so a spaceport and an agri complex fit in round 1 — TEMPORARY balance
- Task 7: Ruling: invite tries are counted per user on previews and joins alike (30 per 10 minutes, 429 TOO_MANY_LOOKUPS) — guessing works through both routes — cost if wrong: a host who mistypes 30 codes waits 10 minutes
- Task 7: Ruling: passwords go through `--password-stdin` (first line of stdin) for create-admin, reset-password and configure-mail; `--password` still works for scripts — ps shows argv — none
- Task 7: Ruling: update.sh hands over to the new package's update.sh when it differs, so improvements of an update script apply to the update that ships them (from 0.10.0 on; the 0.9.0 script still runs the 0.10.0 update once) — cost if wrong: one extra extraction
- Task 7: Ruling: found while testing — two backups in the same second collided (update right after a backup); the second now gets "-2" — none
- Task 7: Ruling: the installer test uses a small node wrapper script instead of a symlink in the fake package, so it also works where tar refuses links — none
- Task 8: Ruling: fieldLabel takes the localiser too — fieldLabel(t, loc, mode, field, labels?) — the mode's own word for a field needs the language — none
- Task 8: Ruling: sentences with a field in them keep their q,r strings on hex maps and get "{{where}}" twins on routes maps (buildTitleAt, battleTitleAt); battle.field and realm.embassy.field are built from fieldLabel and their strings removed — Crowns and Blades texts stay word for word — none
- Task 8: Ruling: edict targets "neighbouring field" follow routes too (EdictsTab) — the same adjacency as moves — none
- Task 8: Ruling: a route between two spaceports is drawn as a fast lane (gold, dotted); planet names are printed under explored planets — readable star map — none
- Task 9: Ruling: the client checks operations, ships and founding with engine view rules (viewOperationBlocker, viewShipsBlocker, viewFoundBlocker) instead of re-implementing them — one rule source — none
- Task 9: Ruling: the view shows the battle-record part of morale (inherited moraleRecord) and battleInfo carries each side's morale part — the screen can show sources — none
- Task 9: Ruling: forces the game names itself (wagon, food ships) are shown with the mode's word in the viewer's language (forceName) — the engine stores English names — none
- Task 9: Ruling: rule errors NOT_ENOUGH_<resource> for resources without their own text read "Not enough resources." — fuel, ore etc. — none
- Task 10: Ruling: in-campaign feedback names the tab ("campaign/armies") instead of just "campaign" — the admin sees where it came from — none
- Task 10: Ruling: the gear form opens with "Add equipment"/"Add skill" and is confirmed with "Add" (Cancel closes it); the e2e recruit step follows — cost if wrong: one more tap when adding gear
- Task 10: Ruling: rules.ALREADY is worded for decrees and treaties alike ("That is already in force or on its way."), NOT_ACTIVE gets its own text — the code is shared — none
- Task 11: Ruling: the e2e job lives in ci.yml, not in the shared build.yml, so tagged releases do not wait for it; Chrome is installed only when the runner lacks it — cost if wrong: releases are not gated by e2e (the push before the tag is)
- Task 12: Ruling: the operations list on a planet opens on demand ("Operations (8)"); a running operation shows either way — eight entries made the field sheet very long on a phone — cost if wrong: one more tap
- Task 12: Ruling: the guide PDF keeps an example sentence with its code block (CSS `p:has(+ pre)`) — a heading was split from its example — none

- Final: Ruling: the CI e2e job timed out because "localhost" was IPv6 on the runner; the preview server now binds to 127.0.0.1 — none

## Final review

Self-review of the whole branch (no reviewer subagent). No Critical or Important findings.

## Deferred points

- Campaign-specific labels from wizard step 4 are only used by the wizard itself (wagon option); the screens use the mode's words — gap since 0.1.0.
- A server updated from 0.9.0 runs the old update script once, so its systemd units and the warforge command are refreshed from the next update on (the old command keeps working: `--password` is still accepted).
- Starfall's numbers (costs, food ships, morale, operations) are first guesses marked TEMPORARY; no balance pass yet.
- Unexplored planets show as plain dots without routes until explored; there is no galaxy overview beyond what a realm has seen.
