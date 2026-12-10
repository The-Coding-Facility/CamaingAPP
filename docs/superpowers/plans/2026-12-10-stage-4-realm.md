# Stage 4 "Realm & host tools" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship v0.4.0: edicts and rituals, disease, random events and catastrophes, diplomacy, quests, chats,
calendar, events and logs, host tools, notifications and e-mail, inactive host and victory conditions.

**Architecture:** Everything that is part of a campaign lives in the engine's `GameState` (version 4), so the
server and the offline Test mode behave the same. New rules are pure engine modules with their own command
sets; the projection filters what each player may see. The server adds e-mail (new round, battles,
appointment reminders), the inactive-host auto-advance and kicking; the client adds tabs.

**Tech Stack:** TypeScript strict ESM, zod, Vitest, Fastify 5 + node:sqlite, React 19 + Vite + Tailwind v4,
motion, i18next, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-campaign-app-design.md` (§8, §9.16, §9.17, §9.19–9.24, §5.3, §14.4)

## Global Constraints

- Display name only via the existing constant (War-Forge); neutral names only, no protected terms.
- Code, identifiers, data and docs in English; UI texts in `en.json` and `de.json`.
- Undecided values in YAML marked `# TEMPORARY`.
- Engine stays pure and deterministic (seeded RNG in state); commands never mutate their input; rule
  violations throw `RuleError(code)`.
- State migrations: v1/v2/v3 saves open as v4. `MODE_DATA_FORMAT` becomes 4; outdated campaign snapshots
  are refreshed from the installed mode files (existing mechanism).
- Owner's start rules stay: no start army, 400 research points at the start, capital research doubled.
- Fog of war: every new event or view field is limited to the players who may see it.
- No secrets in the repo; repo stays public.

## Review Focus

1. A player must never see another realm's messages, quests, offers or spied data that are not addressed
   to them (projection leaks), including the event log.
2. Treaties must block attacks both ways (planMove onto a partner's field or force) and allies must not
   start battles when they share a field.
3. Inactive host: when every remaining player is ready, the round advances by itself (server and Test
   mode) — also when battles are open (auto-roll) — and never twice.
4. Old saves (v1–v3) and old mode snapshots load without errors and get empty realm data.
5. Ending a campaign (victory) stops all further commands except chat, and the server status becomes
   `ended`.

---

### Task 1: Realm data and state version 4

**Files:**
- Modify: `modes/crowns-and-blades/{edicts,events,rules}.yaml`; Create: `modes/crowns-and-blades/diplomacy.yaml`
- Modify: `packages/modes/src/{schemas,types,load}.ts`, fixture `packages/modes/test/fixtures/minimal/*`
- Modify: `packages/shared/src/settings.ts`, `packages/engine/src/{types,migrate,game}.ts`
- Test: `packages/modes/test/realm-data.test.ts`, `packages/engine/test/migrate.test.ts` (extend or create)

**Interfaces:**
- Produces (modes): `EffectDef = { target?: "none"|"ownField"|"infectedOwnField"|"neighborField"|"realm"|"lostSoldier"; gain?: Record<string, number>; rounds?: number; mods?: Partial<Mods>; action?: "cure"|"infect"|"spawnUnit"|"spy"|"revive"|"merchant"|"blockField"|"unrest"; unit?: { name: string; typeId: string; models: number; points: number }; chancePct?: number; fields?: number; terrain?: string; building?: string }`,
  `Mods = { productionPct; goldIncomePct; marketPct; tacticalHome; roadCostPct; quarantine; extraMove; townProductionPct }` (numbers).
  `EdictsDef = { interventions: Record<id, EdictDef>; rituals: Record<id, EdictDef & { faction: string }>; decrees: Record<id, { name; text; upkeep: Record<res, n>; mods: Partial<Mods> }>; disease: { productionPenaltyPct: number; spreadChancePct: number } }`,
  `EdictDef = { name; text; cost: Record<string, number> /* incl. ap, population, faction_resource */; costGrowthPerUse?: number; cooldown: number; effect: EffectDef; discoveryChancePct?: number }`.
  `EventsDef = { random: { chancePct; enemyTerritoryBonusPct; events: Record<id, { name; text; weight; bad: boolean; requires?: string; effect: EffectDef }> }; catastrophes: Record<id, { name; text; effect: EffectDef }> }`.
  `DiplomacyDef = { arrivalRounds: number; treaties: Record<"non_aggression"|"trade_agreement"|"peace_treaty"|"alliance"|"blood_pact", { name; text; requires: string | null /* research unlock "treaty:<id>" */; advanced: boolean; noAttack: boolean; passage: boolean; sharedVision: boolean; sharedVictory: boolean; noticeRounds: number }> }`.
  `rules.victory = { score: { field; building; prestige; research }; dominationDefaultPct; roundLimitDefault }`.
  `MODE_DATA_FORMAT = 4`; `ModeData.diplomacy: DiplomacyDef`.
- Produces (shared settings, all with zod `.default`): `inactiveHost: boolean (false)`, `dominationPct: number 10–100 (60)`, `roundLimit: number 1–500 (36)`.
- Produces (engine types, state `version: 4`):
  `PlayerState += { edicts: { cooldowns: Record<string, number /*round usable again*/>; uses: Record<string, number>; decrees: string[] }; effects: ActiveEffect[]; team: string | null; history: { round: number; resources: Record<string, number> }[]; spying: { playerId: PlayerId; untilRound: number }[]; fallen: Soldier[] /* last 20 destroyed soldiers, for revive rituals */ }`,
  `ActiveEffect = { source: string; mods: Partial<Mods>; untilRound: number }` (effect counts while `state.round <= untilRound`),
  `FieldState += { infected?: boolean; blockedUntil?: number; unrestUntil?: number }`, `ForceState += { infected?: boolean }`,
  `GameState += { diplomacy: { offers: Offer[]; treaties: Treaty[]; shipments: Shipment[] }; quests: Quest[]; messages: Message[]; appointments: Appointment[]; winners: PlayerId[] }` (types defined here, used by Tasks 4–6).
  `Offer = { id; from: PlayerId; to: PlayerId; kind: TreatyKind | "swap"; give?: Record<string, number>; get?: Record<string, number>; arrivesRound: number; byHost: boolean }`,
  `Treaty = { id; kind: TreatyKind; parties: [PlayerId, PlayerId]; since: number; endsRound: number | null }`,
  `Shipment = { id; from; to; resources: Record<string, number>; arrivesRound: number }`,
  `Quest = { id; name; story; objective; reward: Record<string, number>; penalty: Record<string, number>; participants: PlayerId[]; visibleTo: PlayerId[] | "all"; deadlineRound: number | null; showFromRound: number; status: "open"|"done"|"failed" }`,
  `Message = { id; round; seq: number; from: PlayerId | "host"; channel: "direct"|"proclamation"|"prayer"; to: PlayerId | null; text: string }`,
  `Appointment = { id; title; at: string /*ISO*/; createdBy: PlayerId | "host"; invitees: (PlayerId|"host")[]; responses: Record<string, "pending"|"accepted"|"declined">; battleId: string | null; counterOf: string | null }`.

- [ ] **Step 1: Write failing tests** — `realm-data.test.ts`: loads shipped mode with
  `mode.edicts.interventions.quarantine.effect.mods.quarantine === 1`, `mode.edicts.decrees.tax_reform.mods.goldIncomePct === 15`,
  `mode.events.catastrophes.great_plague.effect` equals `{ action: "infect", fields: 3 }`,
  `mode.diplomacy.treaties.blood_pact.advanced === true`, `mode.diplomacy.treaties.peace_treaty.requires === "treaty:peace_treaty"`,
  `mode.rules.victory.score.field === 10`; a ritual with `faction: nobody` fails with its line number; an
  event `requires: nothing_here` (unknown building/extension) fails. Engine: `migrateState(v3 save)` gives
  `version 4`, empty `diplomacy`/`quests`/`messages`/`appointments`/`winners`, players with empty `edicts`,
  `effects`, `history`, `spying`, `team: null`; `createGame` creates the same empty structures and settings
  defaults (`inactiveHost false`, `dominationPct 60`, `roundLimit 36`).
- [ ] **Step 2: Run** `npx vitest run packages/modes/test/realm-data.test.ts packages/engine/test/migrate.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** the YAML (effects for every intervention, ritual, decree, event and catastrophe,
  all `# TEMPORARY`; rebellion becomes `action: unrest, rounds: 2` with matching text), strict zod schemas,
  cross-checks (ritual faction exists; event `requires` names a building or extension), types, migration and
  `createGame` additions. Ruling recorded: rebellion = unrest (no production 2 rounds) instead of a control
  loss on an owned field.
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: realm data (edicts, events, diplomacy, victory) and state v4`.

### Task 2: Edicts, rituals, decrees and disease

**Files:**
- Create: `packages/engine/src/realm.ts` (mods, disease), `packages/engine/src/edicts.ts` (commands)
- Modify: `packages/engine/src/{economy,commands,round,movement,battle,market or economy-commands}.ts`
- Test: `packages/engine/test/edicts.test.ts`, `packages/engine/test/disease.test.ts`

**Interfaces:**
- Produces: `realmMods(state, mode, pid): Mods` (sums active `effects` and active decrees);
  `fieldOutputPct(state, mode, field): number` (100; infected → `100 - productionPenaltyPct`; infected and
  owner's `quarantine` → 0; `blockedUntil >= round` or `unrestUntil >= round` → 0);
  `infectField(state, fieldId)`, `spreadDisease(state, mode, events)` (each infected field without its owner's
  quarantine infects one random neighbouring passable field with `spreadChancePct`; forces on infected fields
  become infected unless their owner's faction has trait `plague_immune`).
- Produces: `EdictCommand = { type: "issueEdict"; edictId: string; fieldId?: FieldId; targetPlayerId?: PlayerId; soldierId?: string } | { type: "setDecree"; decreeId: string; on: boolean }`;
  `EDICT_COMMANDS`; `edictCost(state, mode, pid, edictId): Record<string, number>` (base + `costGrowthPerUse × uses`);
  `edictBlocker(state, mode, pid, edictId): string | null` (codes `COOLDOWN`, `NOT_YOUR_FACTION`, `NOT_ENOUGH_<RES>`, `NOT_ENOUGH_AP`).
- Effects: `gain` adds resources at once; `mods` + `rounds` push an `ActiveEffect` until `round + rounds - 1`;
  `cure` clears `infected` on an own field; `infect` infects a neighbouring field of an own field;
  `spawnUnit` adds a force with that unit at the capital; `spy` adds `spying` for 2 rounds and with
  `discoveryChancePct` logs `spiesDiscovered` to the target; `revive` takes the chosen (or last) soldier from
  `PlayerState.fallen` back into a new force at the capital (none → `NOTHING_TO_REVIVE`); battles push
  destroyed soldiers to `fallen`.
- Hooks: economy multiplies every part's output by `fieldOutputPct/100` and adds `productionPct`
  (+`townProductionPct` for settlement/capital fields) to `pct`; gold income × `(1 + goldIncomePct/100)`;
  market buy/sell prices moved by `marketPct` in the player's favour; `tacticalHome` added to the defender's
  advantage on own fields in `battleInfo`; road building cost × `(1 + roadCostPct/100)`; infected forces of a
  quarantining owner cannot `planMove` (`QUARANTINE`); `extraMove` allows one extra move per force per round.
- Round: decrees pay upkeep at round end; if unaffordable the decree ends with event `decreeLapsed`;
  `spreadDisease` runs after the economy; expired effects are removed.

- [ ] **Step 1: Write failing tests** — `issueEdict propaganda` costs 200 gold + 1 AP and gives +10 prestige,
  second use the same round throws `COOLDOWN`, usable again after 3 rounds; `special_taxes` gives +300 gold
  and −10 % production for 3 rounds (economy shows `productionPct` effect); `distribute_medicine` cures an
  infected own field and costs 5 more prestige next time; a ritual of another faction throws
  `NOT_YOUR_FACTION`; `spread_plague` (chaos_3) infects a neighbouring field; `conscription` adds a force at
  the capital and removes 10 population; `send_spies` makes the target's capital visible to the spy for 2
  rounds; decree `tax_reform` raises gold income by 15 % and costs 2 prestige per round, lapses at 0 prestige;
  disease: infected field produces 50 %, quarantined infected field 0 % and does not spread, spread with
  seeded RNG reaches a neighbour, chaos_3 forces stay healthy on an infected field.
- [ ] **Step 2: Run** `npx vitest run packages/engine/test/edicts.test.ts packages/engine/test/disease.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement** `realm.ts`, `edicts.ts`, the hooks and the round steps.
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: edicts, rituals, decrees and disease`.

### Task 3: Random events and catastrophes

**Files:**
- Create: `packages/engine/src/events.ts`; Modify: `round.ts`, `host-commands.ts`
- Test: `packages/engine/test/events.test.ts`

**Interfaces:**
- Produces: `rollRandomEvents(state, mode, events)` — only with `settings.randomEvents`; per realm chance
  `chancePct + enemyTerritoryBonusPct × (forces standing on another realm's claimed fields)`; picks a weighted
  event whose `requires` the realm has (building type or extension anywhere in the realm); applies its
  effect to that realm (`gain` never takes a resource below 0; `merchant` offers a type A merchant via
  `offerMerchant(..., "A")`; `blockField` / `unrest` mark the matching or farthest field for `rounds`).
  Event `randomEvent { eventId }` visible to that realm.
- Produces: `triggerCatastrophe(state, mode, id, fieldIds: FieldId[] | undefined, events)` — given fields or
  seeded random claimed fields (`effect.fields`, sandstorm: all fields with `terrain: desert`); infect /
  block fields; event `catastrophe { catastropheId, fieldIds }` visible to the owners of those fields (and
  all with `visibleTo "all"` for the announcement without field ids).
- HostCommand: `{ type: "triggerCatastrophe"; catastropheId: string; fieldIds?: FieldId[] }`.

- [ ] **Step 1: Write failing tests** — with `randomEvents: false` nothing happens; with a forced RNG seed and
  `chancePct 100` (test copy of the mode) `bandit_raid` takes 100 gold but never below 0; `good_harvest` +40
  food; `mine_collapse` never chosen without a deep shaft; `traveling_merchant` creates a type A offer;
  host `great_plague` on three named fields infects them and logs `catastrophe`; `sandstorm` blocks desert
  fields for 1 round (economy output 0 there).
- [ ] **Step 2: Run** `npx vitest run packages/engine/test/events.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**; call `rollRandomEvents` in `finishRound` after the economy.
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: random events and catastrophes`.

### Task 4: Diplomacy

**Files:**
- Create: `packages/engine/src/diplomacy.ts`; Modify: `commands.ts`, `battle.ts`, `vision.ts`, `round.ts`, `host-commands.ts`
- Test: `packages/engine/test/diplomacy.test.ts`

**Interfaces:**
- Produces: `DiplomacyCommand = { type: "proposeTreaty"; to: PlayerId; kind: TreatyKind } | { type: "proposeSwap"; to; give; get } | { type: "answerOffer"; offerId; accept: boolean } | { type: "withdrawOffer"; offerId } | { type: "cancelTreaty"; treatyId } | { type: "sendResources"; to; resources }`;
  `DIPLOMACY_COMMANDS`; `treatyBlocker(state, mode, pid, to, kind): string | null`
  (`ALREADY`, `RESEARCH_NEEDED`, `ADVANCED_DIPLOMACY_OFF`, `SELF`);
  `relation(state, mode, a, b): { noAttack: boolean; passage: boolean; sharedVision: boolean; sharedVictory: boolean }`
  (teams count as all four when `settings.teams` and both have the same `team`);
  `partnersOf(state, mode, pid, key)`.
- Rules: offers arrive after `arrivalRounds` (host-made offers at once); only the recipient answers, only after
  arrival; accepting a treaty creates it (one per kind and pair); `cancelTreaty` sets
  `endsRound = round + noticeRounds` (0 → ends now); swaps and `sendResources` need an active
  `trade_agreement`, take the resources at once and deliver them as a `Shipment` after `arrivalRounds`.
  `noAttack`: `planMove` onto a field owned by or holding forces of that partner throws `TREATY`;
  `passage`: own forces may stand on partner fields without a battle (`resolveMoves`/`createBattle` skip
  pairs with `noAttack` or `passage`); `sharedVision`: `visibleFieldIds` adds the partner's vision; spies
  add the target's claimed fields while `spying` is active.
- Events: `offerArrived` (to recipient), `offerAnswered` (to sender), `treatyMade`/`treatyEnded` (parties),
  `shipmentArrived` (recipient).
- HostCommands: `{ type: "createOffer"; from; to; kind }`, `{ type: "setTeam"; playerId; team: string | null }`.

- [ ] **Step 1: Write failing tests** — an offer is invisible to the recipient's answer until the next round
  (`answerOffer` → `NOT_ARRIVED`), then accept creates the treaty; peace treaty without research →
  `RESEARCH_NEEDED`; blood pact with `advancedDiplomacy false` → `ADVANCED_DIPLOMACY_OFF`; with a non-aggression
  pact `planMove` onto the partner's field throws `TREATY`; allied forces on one field start no battle; alliance
  gives shared vision; `sendResources` without trade agreement → `NO_TRADE_AGREEMENT`, with it the goods arrive
  one round later; cancelling a peace treaty keeps it for its notice rounds; host offer arrives at once;
  `setTeam` puts two players in one team and they share vision.
- [ ] **Step 2: Run** `npx vitest run packages/engine/test/diplomacy.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement**; deliver shipments and end noticed treaties in `finishRound`.
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: diplomacy, treaties, trade and teams`.

### Task 5: Messages, calendar and quests

**Files:**
- Create: `packages/engine/src/social.ts`, `packages/engine/src/quests.ts`; Modify: `commands.ts`, `host-commands.ts`, `round.ts`
- Test: `packages/engine/test/social.test.ts`, `packages/engine/test/quests.test.ts`

**Interfaces:**
- Produces: `SocialCommand = { type: "sendMessage"; channel: "direct"|"proclamation"|"prayer"; to?: PlayerId; text: string (1–1000) } | { type: "proposeAppointment"; title; at; invitees: (PlayerId|"host")[]; battleId?: string } | { type: "answerAppointment"; appointmentId; answer: "accepted"|"declined" } | { type: "counterAppointment"; appointmentId; at } | { type: "deleteAppointment"; appointmentId }`;
  `applySocialCommand(state, actor: PlayerId | "host", cmd, events)` — used by player commands and host
  commands alike; allowed in every phase, including `ended`. The host's prayer answer is a direct message
  from `"host"`. Counter = a new appointment to the same invitees (plus the original creator), `counterOf`
  set, original creator gets `appointmentCountered`. Delete only by creator or host.
- Produces: HostCommands `{ type: "saveQuest"; quest: Omit<Quest, "id"|"status"> & { id?: string } }`,
  `{ type: "resolveQuest"; questId; status: "done"|"failed" }`; done pays `reward` to each participant,
  failed takes `penalty` (not below 0); `finishRound` fails open quests past `deadlineRound`.
  `showFromRound` = round (immediately) or round + 1.

- [ ] **Step 1: Write failing tests** — a direct message is stored with `to`; a prayer goes to `"host"`;
  a proclamation to all; empty text → `EMPTY_MESSAGE`; messages work in `intermission` and `ended`;
  appointment accept/decline/counter flow and delete rights; quest done pays the reward, timeout fails it and
  takes the penalty; a quest not yet shown or not visible stays out of the player's view (checked in Task 6).
- [ ] **Step 2: Run** `npx vitest run packages/engine/test/social.test.ts packages/engine/test/quests.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: messages, calendar and quests`.

### Task 6: Host tools, victory, inactive host and the projection

**Files:**
- Create: `packages/engine/src/victory.ts`, `packages/engine/src/auto-host.ts`
- Modify: `host-commands.ts`, `round.ts`, `project.ts`, `commands.ts`, `index.ts`
- Test: `packages/engine/test/victory.test.ts`, `packages/engine/test/host-tools.test.ts`, `packages/engine/test/project-realm.test.ts`

**Interfaces:**
- HostCommands: `{ type: "setResources"; playerId; resources: Record<string, number> }` (absolute values,
  event `hostChangedResources` to that player), `{ type: "announce"; to: PlayerId[] | "all"; text }`
  (event `hostEvent`), `{ type: "removePlayer"; playerId }` (eliminated, forces disbanded, fields neutral
  and empty, event `playerRemoved` to all), `{ type: "updateSettings"; patch: Partial<Pick<CampaignSettings, "inactiveHost"|"lockManualDice"|"randomEvents"|"visibleBattles">> }`,
  `{ type: "endCampaign"; winners: PlayerId[] }`.
- `checkVictory(state, mode, events)` at the end of `finishRound`: realms without fields and forces become
  `eliminated` (event `eliminated`); annihilation: one realm or one shared-victory group left; domination:
  a realm or group owning ≥ `dominationPct` % of claimable fields; round limit: after round `roundLimit` the
  best `score` wins (ties share). Sets `phase "ended"`, `winners`, event `campaignEnded { winners, reason }`.
  `score(state, mode, pid)` = fields×field + buildings and extensions×building + prestige×prestige + research
  nodes×research.
- Eliminated players: commands other than social ones throw `ELIMINATED`; they still get a full map view
  (spectators).
- `autoResolveBattles(state, mode, events)`: for each open battle each side rolls a D6 + tactical advantage
  (`battleInfo`), the higher wins (tie: defender), outcomes empty; used when the host is inactive.
- `readyToAdvance(state): boolean` — all non-eliminated players ready.
- `history`: `finishRound` appends `{ round, resources }` per player (keep the last 60).
- Projection: `PlayerView += { diplomacy: { offers (own sent + arrived received), treaties (own), shipments (own) }; quests (visible and shown); messages (to me, from me, proclamations; host: all prayers and own); appointments (invited or created; host: all); winners; me.edicts: { cooldowns, uses, decrees, effects, available: { id, kind, cost, blocker }[] }; me.history; me.team; players[].team/eliminated/score (score only when ended or host) }`;
  `FieldView += { infected?: boolean; blocked?: boolean }` for visible fields.

- [ ] **Step 1: Write failing tests** — `setResources` sets gold to 900 and logs only to that player; `announce`
  to one player is invisible to the other; `removePlayer` frees fields and forces; annihilation ends the game
  with the last realm as winner and `phase "ended"` blocks `planMove` (`PHASE`) but not `sendMessage`;
  domination at 60 %; round limit picks the best score; host `endCampaign`; `autoResolveBattles` resolves all
  open battles deterministically; projection: B does not see A's direct message to C, A sees its own
  messages, a quest for A only is hidden from B, an offer is hidden from the recipient's view until it
  arrives, the host sees every prayer.
- [ ] **Step 2: Run** the three test files — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: host tools, victory, inactive host and realm projection`.

### Task 7: API, server and Test-mode backend

**Files:**
- Modify: `packages/shared/src/api.ts`, `apps/server/src/campaigns/routes.ts`, `apps/server/src/db.ts`
  (migration: `memberships.email_notifications INTEGER DEFAULT 0`, table `reminders_sent`),
  `apps/server/src/mail.ts`, create `apps/server/src/campaigns/notify.ts`, `apps/server/src/campaigns/reminders.ts`
- Modify: `apps/client/src/backend/{types,remote,local}.ts`
- Test: `apps/server/test/realm.test.ts`, `apps/client/test/local.test.ts`

**Interfaces:**
- `CommandSchema` and `HostCommandSchema` gain every new command (strict zod).
- Routes: after a host command the server writes `settings_json` from `state.settings`; `removePlayer`
  deletes that membership; when `state.phase === "ended"` the campaign status becomes `ended`.
  `PUT /campaigns/:id/notifications { email: boolean }` (member's own setting, shown in `CampaignDetail.emailNotifications`).
- Inactive host: after any player command, if `settings.inactiveHost` and `readyToAdvance` → the server
  ends the round (auto-resolving open battles with `autoResolveBattles` first) inside the same campaign lock;
  the local backend does the same after `sendCommand`.
- `notify.ts`: after a round change, e-mail members with e-mail notifications on: "Round N has started"
  and, if they fight, "You are in a battle". `reminders.ts`: every 5 minutes (timer started in `buildApp`,
  injectable clock, disabled in tests unless called) e-mails invitees of accepted appointments starting within
  60 minutes, once (`reminders_sent`).
- Backend interface: `setEmailNotifications(id, on)`; local backend: no e-mail, returns false.

- [ ] **Step 1: Write failing tests** — server: a player's `issueEdict` and `sendMessage` work over the API;
  a host `setResources` changes the player's gold; `removePlayer` removes the membership; `updateSettings`
  updates `detail.settings.inactiveHost`; with inactive host the last `setReady` starts the next round;
  e-mail on round change goes only to members who enabled it; a reminder is sent once for an appointment
  in 30 minutes; an ended campaign shows status `ended`. Local: inactive host advances after the last ready;
  host commands for quests and announcements work offline.
- [ ] **Step 2: Run** `npx vitest run apps/server/test/realm.test.ts apps/client/test/local.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: realm API, inactive host, e-mail notifications and reminders`.

### Task 8: Client — Edicts tab and disease on the map

**Files:**
- Create: `apps/client/src/campaign/EdictsTab.tsx`, `apps/client/src/campaign/realm-text.ts`
- Modify: `CampaignScreen.tsx`, `TabBar.tsx`, `map/HexMap.tsx`, `map/FieldSheet.tsx`, `theme/tokens.css`, i18n
- Test: `apps/client/test/edicts.test.tsx`

**Interfaces:** Tab `edicts` (players only) with sub-tabs *Interventions* (incl. own rituals) and *Decrees*;
each card shows cost, cooldown ("Ready again in round N"), the blocker text, and a target picker when the
effect has a target (own field / infected own field / neighbouring field / realm / lost soldier). Decrees
are toggles with upkeep. Infected fields show a plague mark; blocked fields a hatch; the field sheet names
both.

- [ ] **Step 1: Write failing tests** — issuing Propaganda sends `{ type: "issueEdict", edictId: "propaganda" }`;
  a cooling-down edict is disabled with "Ready again in round 4"; Send spies asks for a realm; a decree toggle
  sends `setDecree`; an infected field shows "Infected" in the field sheet.
- [ ] **Step 2: Run** `npx vitest run apps/client/test/edicts.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: edicts tab and disease marks`.

### Task 9: Client — Diplomacy, Messages and Calendar tabs

**Files:**
- Create: `apps/client/src/campaign/{DiplomacyTab,MessagesTab,CalendarTab}.tsx`
- Modify: `CampaignScreen.tsx`, `TabBar.tsx`, `BattleWindow.tsx` (button "Schedule"), i18n
- Test: `apps/client/test/diplomacy.test.tsx`, `apps/client/test/messages.test.tsx`

**Interfaces:** Diplomacy: realms list with relation, "Propose" (kind picker with blocker texts), incoming
offers (accept/decline, "arrives in round N" for sent ones), treaties with cancel (notice), trade (send goods /
propose swap). Host: create offer between two realms, team picker when teams are on. Messages: channels
*Direct* (pick realm), *Proclamation*, *Prayer*; host sees prayers and answers them; note "Diplomacy belongs in
the Diplomacy tab". Calendar: list of appointments by date with accept/decline/counter (date-time input),
red if anyone declined, green if all accepted, delete for creator/host; "Schedule" on a battle prefills
title and invitees.

- [ ] **Step 1: Write failing tests** — proposing a non-aggression pact sends `proposeTreaty`; an arrived offer
  can be accepted; a direct message to Brand sends `sendMessage` with `to`; the host answers a prayer with a
  direct message from the host; an appointment where someone declined is marked declined; counter sends
  `counterAppointment` with the new time.
- [ ] **Step 2: Run** both test files — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: diplomacy, messages and calendar tabs`.

### Task 10: Client — Quests, Events, Logs, notifications and victory

**Files:**
- Create: `apps/client/src/campaign/{QuestsTab,EventsTab,LogsTab,NotificationBell,VictoryBanner}.tsx`,
  `apps/client/src/campaign/event-text.ts` (moves the event formatter out of OverviewTab)
- Modify: `CampaignScreen.tsx`, `OverviewTab.tsx`, `StatusStrip.tsx`, i18n
- Test: `apps/client/test/realm-views.test.tsx`

**Interfaces:** Quests: players see own/public quests (status, deadline); host creates/edits (all fields,
empty ones hidden from players) and marks done/failed. Events: this round's visible events. Logs: filter
chips Economy (history chart of gold/food/research as a small SVG line chart), Expansion, War, Movement,
Construction, Merchant, All. Bell: count of log entries and messages newer than the last seen marker
(stored per campaign and viewer in localStorage); opening Events clears it. Victory banner when
`phase === "ended"` with winners; eliminated players see "You are a spectator".

- [ ] **Step 1: Write failing tests** — the host saves a quest and the player list shows it; the Logs tab
  filtered to War shows only battle entries; the bell shows 2 new entries and clears after opening Events;
  an ended campaign shows "Anna has won".
- [ ] **Step 2: Run** `npx vitest run apps/client/test/realm-views.test.tsx` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: quests, events, logs, notifications and victory banner`.

### Task 11: Client — host tools, wizard and settings

**Files:**
- Modify: `PlayersTab.tsx` (resources editor, announce, remove player, team, catastrophes),
  `SettingsTab.tsx` (inactive host, random events, dice lock toggles for the host; e-mail notifications for
  members on a server), wizard step for victory (domination %, round limit) and inactive host, i18n
- Test: `apps/client/test/host-tools.test.tsx`, `apps/client/test/wizard.test.tsx`

- [ ] **Step 1: Write failing tests** — host sets Anna's gold to 900 (`setResources`), announces to all,
  triggers Great plague on a picked field, removes a player after confirmation, switches inactive host on
  (`updateSettings`); a member toggles e-mail notifications; the wizard sends `dominationPct` and
  `roundLimit` for those victory types.
- [ ] **Step 2: Run** both test files — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: host tools, inactive host and victory settings`.

### Task 12: End-to-end, version 0.4.0 and preview

**Files:**
- Create: `e2e/realm.spec.ts`; Modify: `package.json` versions (all workspaces) → `0.4.0`, `README.md`,
  `docs/superpowers/2026-12-10-stage-4-rulings.md`
- [ ] **Step 1:** e2e in Test mode (both themes, phone and desktop): Anna issues Propaganda, proposes a
  non-aggression pact to Brand, sends Brand a message; host creates a quest for Anna, next round; Brand
  accepts the pact and reads the message; host ends the campaign with Anna as winner → banner.
- [ ] **Step 2:** `npm run build -w apps/client && npm run e2e` — Expected: all pass (previous 14 + 4 new).
- [ ] **Step 3:** version bump, README (features and "Realm" section), rulings document, commit, push, CI green.
- [ ] **Step 4:** republish the Test preview artifact (same slug) as "v0.4.0 Realm".
