# Stage 3 (Military, v0.3.0) — rulings made during implementation

Decisions taken where the spec and plan left a choice, each with what it costs if wrong. Collected from the execution ledger.

## Rulings

- Setup: Ruling: branch stage-3 from main 2992102 in the existing clone; the owner asked to finish the next version → plan written and executed without a separate review stop — cost if wrong: plan details the owner would have changed.
- Task 1: Ruling: start forces moved from rules.yaml to units.yaml with full soldier templates (TEMPORARY: Captain 80, Spearmen 20 models 120, Archers 10 models 90); game.ts maps them to counts until T2 — cost: none
- Task 1: Ruling: characters count against the `character` limit, units against their own type; base limits TEMPORARY (character 3, infantry 4, cavalry 1, others 0) — cost if wrong: balance only
- Task 1: Ruling: population of a unit = 4 per full 10 models, at least 4 (docx example 33 → 12; "per started 10" would give 16) — cost if wrong: small population difference
- Task 1: Ruling: potions are a fifth supply good with TEMPORARY amounts (character 1, 0.1 per model) because the spec names the effect but no cost — cost: balance only
- Task 1: Ruling: faction trait effects are data (`effects` in factions.yaml); stage 3 applies food/farm/production/industry/growth/recruit/advantage/prestige/plunder/faction-resource effects, rituals and market traits wait for stage 4 — cost if wrong: those traits do nothing yet
- Task 1: Ruling: merchant type B uses an example item list from merchants.yaml until the host can edit his own list (stage 4 host tools) — cost: hosts cannot change items yet
- Task 2: Ruling: start force TEMPORARY is Captain (80) + Spearmen 10 models (80) + Archers 10 models (90) = 9 population of 20, so a farm can still be staffed — cost: balance only
- Task 2: Ruling: v0.2 forces migrate to soldiers named "<force>: Character n" / "<force>: Unit n" with the start-roster template's type, models and points — cost if wrong: old test saves get generic names
- Task 2: Ruling: running recruitments already hold their population; faction growth interval replaces both the normal and the spring interval — cost: balance only
- Task 2: Ruling: "industry" trait (+25 % dwarfs) applies to mines and smithies — spec "mines/smithies +25 %" — cost: none
- Task 3: Ruling: recruitment sites are the capital and every finished, switched-on outpost (effect recruitment); one running recruitment per site — spec "multiple outposts on one field allow parallel recruitment" — cost: none
- Task 3: Ruling: recruitment and healing modifiers from buildings (mercenary camp recruitTimeDelta, healingRateBonusPct) count for the whole realm and ignore staffing, like the population cap — cost: balance only
- Task 3: Ruling: split is immediate and refused while the force has planned moves; merge works on soldiers of one field and happens at the end of the round; merging forces cannot move — cost: none
- Task 3: Ruling: supply costs round up per force and good; a switched-off or unpaid good resets its streak; mass-produced abilities halve arrows/armor/weapons — cost: balance only
- Task 3: Ruling: new forces from recruitment are named after the soldier and get no supply — cost: none
- Task 4: Ruling: a force takes part in at most one battle per round (clashes handled in march order); two forces marching into each other's fields fight one battle at the first field — cost if wrong: a rare second battle is folded into the first
- Task 4: Ruling: an attack on an enemy-claimed field without any defenders is still a battle (defender side empty, 0 points) so the winner's choice (take over / plunder) runs through the same flow — cost: one extra confirmation for the attacker
- Task 4: Ruling: reinforcements are the owner's forces standing on own claimed fields within range (hex distance), they fight but do not move; a camp only fights when exactly one player attacks it — cost if wrong: small
- Task 4: Ruling: hunger penalty −2 stored as battle.hungerAdvantage; advantage net = own score minus the strongest opponent's score — cost: none
- Task 4: Ruling: battles of a round are cleared when the round finishes (their events stay in the log) — cost: no battle history screen yet
- Task 5: Ruling: each player reports the winner plus outcomes of their own soldiers; all player sides agreeing decides, otherwise the host decides (host may decide any time before resolution); against a neutral camp the attacker's report alone decides — cost if wrong: an attacker can claim a camp win until the host corrects it
- Task 5: Ruling: unit D6 table by position (1st destroyed, 2nd half models + 2 rounds out, 3rd 1 round out); "destroyed" counts for the 10-gold reward whatever the D6 says; unavailable rounds are stored +1 because the round's own end counts one down — cost: none
- Task 5: Ruling: take over removes the field's owner, settlement and capital (buildings otherwise stay); plunder destroys every building except a capital and gives 25 % of the summed build cost; the winner's attacking forces move in either way, beaten defenders on the field move to a free neighbor or are lost — cost if wrong: harsh capital loss on take over (victory rules come in stage 4)
- Task 5: Ruling: a battle won because everyone else retreated gives no winner rewards and no merchant; camp wins give TEMPORARY plunder 40 and remove the camp — cost: balance only
- Task 5: Ruling: merchant generation moved from Task 6 into Task 5 (resolution needs it); herb/arrow/armor/weapon bonuses are tabletop text only, potions are the one supply bonus with a game effect — spec "bonus effects on the tabletop are shown as text" — cost: none
- Task 6: Ruling: onlookers see a battle (place and players) when its field is visible to them or the campaign setting "visible battles" is on; involved players see every report so mismatches are visible at the table — cost if wrong: small
- Task 6: Ruling: merchant tests passed at once because offer generation was built in Task 5 (ledgered there); merchant prices use the current market price (C: base price) × factor, at least 1 — cost: none
- Task 7: Ruling: next-round in the intermission is the host's 'finish round'; a round paused for battles is saved without a round snapshot (snapshots stay 'state at round start') — cost: none
- Task 8: Ruling: rounds out of action are stored exactly with the round they started (outSince) instead of +1, so the Armies tab shows the true number — replaces the Task 5 "+1" ruling — cost: none
- Task 8: Ruling: recruit form reuses equipment from the armory and from own soldiers, skills from own soldiers; split/merge share one selection bar with a name field — cost: layout only
- Task 8: Ruling: host edits send the whole editable soldier (name, hero type, type, models, price, notes, rounds out, equipment, skills, wounds) — cost: none
- Task 9: Ruling: the battle window is a sheet opened from a "Battles · n open" bar above the tabs (minimize = close, the bar stays); battles are sorted by total points, onlookers' battles last — cost: placement only
- Task 9: Ruling: terrain tactical advantage (terrain.yaml) was missing from Task 4's battle info and was added here with a RED→GREEN test — cost: none
- Task 9: Ruling: players can buy from merchants in the orders phase and the intermission; the host's main button reads "Finish round" and stays disabled while a battle is open — cost: none

## Fixed in the final review

- battle/take-over events visible to every player through the fog of war — project-military 'keeps a far-away battle out of the event log unless battles are visible to all' RED→GREEN, suite 350/350

## Deferred minors

- on a neutral field the smaller side defends even when it marched in; if it wins it stays where it came from and the field stays empty
- the recruit form is long on phones (two add-gear forms always open)

Final review: self-review by the implementer (no separate reviewer).
