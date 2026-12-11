# Stage 7 (v0.7.0 "Embassies") — design

## Intent

The roadmap's next item. The owner asked for "the next version"; the embassy has sat locked in the mode data since
stage 2, and the 0.6.0 ability Diplomatic Ambition waits for it. Sources, in order of authority: the system layout
docx (its embassy table is empty), the Trello card "Botschaft" (board Fantasy), the main design spec §9.17, the
mode data (`buildings.yaml` → `embassy`), and the owner's answers in this conversation.

- Trello: only buildable in another player's territory, only after "negotiations opened", needs no building slot;
  spy network (with diplomacy), trade agreement, peace treaty, alliance and blood pact as its parts.
- Spec §9.17: the *advanced diplomacy* setting enables embassies, the spy network and the blood pact.
- Owner: with advanced diplomacy **on**, a treaty that is an embassy extension needs the proposer's embassy in the
  other realm with that extension built; with it **off**, treaties work exactly as in 0.6.0. Rules played back and
  approved: negotiations as an offer, embassy on a seen field of that realm, extensions, spy network, expulsion,
  flag on the atlas.

## Goals

- Opening negotiations, building an embassy, building its extensions, expelling an embassy — all as engine
  commands with clear refusals, playable in Test mode, Pass & Play and on the server.
- Treaties gated by embassy extensions when advanced diplomacy is on.
- Spy network extension: full vision of the host realm's fields.
- Diplomatic Ambition takes effect (embassy build time −1, minimum 0).
- Visible on the atlas (flag), in the field panel and on the Diplomacy page; handbook, tutorial, roadmap, note.

## Non-goals

- No sabotage or other spy actions; no embassy combat or capture.
- No change for campaigns without advanced diplomacy (except that the embassy stays locked with a stated reason).
- No balance pass (food, upkeep, prices stay as they are; all new numbers `# TEMPORARY`).

## Anti-goals

- The economy (production, worker assignment, building lists) must not change for anyone without an embassy.
- A third realm must not learn about an embassy it cannot see.
- No path where a treaty that needs an embassy can be offered without one, apart from the host's own offers.

## Approaches

- **A — the embassy as a normal building on the foreign field** (an owner on the building instance). Reuses the
  build menu and extension UI, but production, upkeep, vision, demolition, conquest and the atlas views all assume a
  field's buildings belong to its owner; every one of them would need to learn otherwise. High risk for the economy.
- **B — embassies and negotiations as their own diplomacy records, drawn as a flag on the field (chosen).** Own
  commands, costs and extensions read from `buildings.yaml` → `embassy`; staff counted against free population like
  armies. The economy code stays untouched; the price is a dedicated UI on the Diplomacy page.
- C — an embassy without a field (pure diplomacy state). Rejected: the Trello card and the owner want it on a field.

The owner spoke about outcomes and left the how to me; B was stated as my pick.

## Rules (all numbers TEMPORARY, from the mode data)

1. **Negotiations.** With advanced diplomacy on, a realm may offer "Open negotiations" to another realm. It travels
   like every offer (`arrivalRounds`, 1) and must be accepted. While negotiations stand between two realms, each may
   build one embassy in the other. Offering again while they stand, or while an offer is on its way, is refused.
2. **Building.** The proposer picks one field owned by the other realm that it can currently see. Cost
   `embassy.cost` (500 gold), staff `embassy.upkeep.population` (1), build time `embassy.buildTime` (1) through
   `buildRounds` with terrain modifiers and Diplomatic Ambition (−1, min 0; 0 = finished at once). Needs the research
   that unlocks `building:embassy` (f1_m). One embassy per owner per host realm. The normal build menu refuses the
   embassy on own fields (`FOREIGN_ONLY`) instead of `STAGE_LOCKED`.
3. **Staff.** Each embassy (also while under construction) binds its staff from the owner's population, counted next
   to the army; a realm without free population cannot build one (`NOT_ENOUGH_POPULATION`).
4. **Extensions.** The owner builds the five extensions of `embassy.extensions` in a finished embassy: cost from the
   data, each once, needs its `requires` research. Finished at once (no build time in the data).
5. **Treaty gate.** With advanced diplomacy on, proposing a treaty kind that an embassy extension grants
   (`effect.treaty`) needs the proposer's finished embassy in the target realm with that extension
   (`EMBASSY_NEEDED`). Accepting needs nothing. The non-aggression pact needs no embassy. The host's offers skip the
   gate. Advanced diplomacy off: no gate, embassies stay locked (`ADVANCED_DIPLOMACY_OFF`).
6. **Spy network.** A finished embassy with the extension carrying `effect.visionIntoRealm` shows its owner every
   field of the host realm and what stands on them. Every embassy also shows its own field to its owner.
7. **Expulsion.** The host realm may close a foreign embassy in its territory: it disappears, nothing is refunded,
   negotiations between the two end. Treaties already in force stay (cancelling is its own step). The other
   direction's embassy, if any, stays.
8. **Loss.** At round end an embassy whose field no longer belongs to the host realm, or whose host or owner is
   eliminated, disappears; both realms get a notice.
9. **Knowledge.** Owner and host realm always see the embassy; a third realm sees it only while it sees the field;
   the game host sees all. Negotiations are seen by the two parties and the host.
10. **Events.** Negotiations offered/accepted/declined (as offers today), embassy finished (owner and host realm),
    extension built (owner), expelled (both), lost (both).

## Data and engine

- `GameState.version` 6; `diplomacy.negotiations: { parties: [PlayerId, PlayerId]; since: number }[]`;
  `diplomacy.embassies: { id; ownerId; hostId; fieldId; builtRound; readyRound; extensions: string[] }[]`;
  migration adds both lists empty.
- Offer kind gains `"negotiations"`.
- New commands `buildEmbassy {hostId, fieldId}`, `buildEmbassyExtension {embassyId, extensionId}`,
  `expelEmbassy {embassyId}`; `proposeNegotiations {to}` (or `proposeTreaty` with the new kind — builder's call).
- Rule logic in a new engine file; `treatyBlocker` gains the gate; vision gains embassy and spy-network sight;
  `economyOf` / population checks count embassy staff; round processing removes lost embassies.
- `projectFor` filters embassies and negotiations by rule 9.
- Mode data: `embassy` keeps its numbers; no format change unless the builder needs one.

## Client

- **Hof → Diplomatie**, per realm (only with advanced diplomacy on): negotiations status and offer button; "Build
  embassy" opening a sheet that lists that realm's fields you see (terrain, coordinates); the embassy card with its
  state (under construction / ready), its extensions with cost, requirement and build button; treaty buttons show
  "embassy with extension needed" when gated. Foreign embassies in my realm, each with "Expel" behind a confirm.
- **Atlas:** a small flag in the owner's colour on the embassy field (Fantasy: ink), under construction dimmed; the
  field panel names "Embassy of <realm>".
- **Economy:** the population breakdown names the embassy staff.
- Texts in English and complete German; rule codes explained in both.

## Content and release

- Handbook entry "Embassies", tutorial page, roadmap "embassies" done (0.7), note `v0-7-0`, README row.
- Version 0.7.0 everywhere, e2e spec (Test mode, both looks, phone), rulings doc, preview republish, merge menu.

## Smaller calls (mine, from the builder check)

- After an expulsion, negotiations may be offered again like the first time.
- No host tools for embassies in 0.7.0; the host can still make treaty offers that skip the gate.
- Building needs the target field to be *visible* now (with fog of war off, every field is).
- Embassy staff stays bound even if the owner's population later shrinks; free population just cannot go below 0.

## Left to the builder

Command names, file split, exact texts, flag drawing, sheet layout, whether negotiations reuse `proposeTreaty`.
