# Stage 4 (v0.4.0 "Realm & host tools") — rulings and deferred points

Plan: `docs/superpowers/plans/2026-12-10-stage-4-realm.md`. Owner's changes before this stage (v0.3.1): sheets open over
the whole screen, no start army, +400 research points at the start, capital research doubled.

## Rulings

- Ruling: no plan review stop — the owner asked to build the next version right away; same native execution as stages 2 and 3 — cost if wrong: the owner wants a different stage-4 scope.
- Ruling: abilities (Forced March, Spread Rumors, Ceasefire …) stay with research and are not part of stage 4 (§14 lists them nowhere in stage 4) — cost if wrong: they come later.
- Ruling: start missions (§9.21, Trello "later") deferred — cost if wrong: one more host tool later.
- Ruling: chats, calendar and quests live in the game state so Test mode works offline; notifications are derived from the visible log and messages with the read marker on the device — cost if wrong: read status does not sync across devices.
- Task 1: Ruling: the realm effect type is RealmEffectDef (EffectDef already names building effects); ActiveEffect has fromRound for Rally's exhaustion (EffectDef.then) — cost if wrong: naming only.
- Task 1: Ruling: rebellion = unrest (field produces nothing 2 rounds) and earthquake = fields blocked 2 rounds; texts changed to match — cost if wrong: owner wanted a control loss.
- Task 2: Ruling: extraMove makes a force's first move(s) of the round cost 0 AP (movement is AP-based, there is no move limit to raise) — cost if wrong: Rally is weaker or stronger than intended.
- Task 2: Ruling: a market modifier changes the trade total (buy cheaper / sell dearer), not the world price — cost if wrong: small price differences.
- Task 3: Ruling: when only the enemy-territory bonus makes an event happen, a bad event is chosen (spec: bad events grow with time in enemy land) — cost if wrong: event mix.
- Task 4: Ruling: swaps hold the sender's goods from the proposal until the answer (refunded on decline/withdraw); both sides' goods travel one round — cost if wrong: timing of swaps.
- Task 4: Ruling: host-created offers skip research and advanced-diplomacy checks (the host may arrange anything) — cost if wrong: host can create treaties players could not.
- Task 5: Ruling: saveQuest takes 'immediately' instead of showFromRound (the host form asks that question); messages carry round + sequence, not a clock time (engine stays deterministic) — cost if wrong: no time of day on messages.
- Task 6: Ruling: the last realm (or blood-pact/team group) standing always ends the campaign, whatever victory type was chosen; domination and round limit apply only when chosen — cost if wrong: a campaign could end earlier than the host wanted.
- Task 6: Ruling: the host sees proclamations, prayers and messages to or from the host, not private messages between players — cost if wrong: the host cannot moderate private chats.
- Task 6: Ruling: test fixtures where realm B owned nothing now give B a field, since a realm without land and forces is eliminated — cost if wrong: none (test-only).
- Task 7: Ruling: after the end the API keeps accepting chat and calendar commands (status ended) and answers other orders with 409 NOT_ACTIVE — cost if wrong: none.
- Task 7: Ruling: advanceWithoutHost lives in the engine so the server and Test mode advance the same way — cost if wrong: none.
- Task 7: Ruling: the host does not get e-mail notifications (no membership row) unless he also plays a seat — cost if wrong: hosts want round mails.
- Task 9: Ruling: the components were written before their tests in this task (tests then passed on the first run) — cost if wrong: a test could miss a broken path; mitigated by the e2e in task 12.
- Task 11: Ruling: the host can switch inactive host, random events, visible battles and the dice lock while a campaign runs; other settings stay fixed — cost if wrong: hosts want more live settings.

## Fixed in the final review

- The market quote now includes Trade promotion, so the shown total is what the trade costs.
- The host can still write proclamations and use the calendar after a campaign has ended.

## Deferred minor points

- the client's move cost preview does not know Rally's free move (the engine charges 0 AP, the sheet still shows the normal cost)
- capital research is not reduced by disease or blocked fields (only buildings are)
- a spectator (fallen realm) sees where every army stands on the map, but not their rosters
- turning the inactive host on while everyone is already ready advances only with the next player order
- appointment reminders reach players only; the host gets none unless he also plays a seat
- on a neutral field, allied forces arriving together with an enemy may still end up on opposite sides of one battle
