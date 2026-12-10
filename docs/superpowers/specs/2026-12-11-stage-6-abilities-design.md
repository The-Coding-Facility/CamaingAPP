# Stage 6 (v0.6.0 "Abilities & start missions") — design

Approved by the owner in chat on 2026-12-10 ("Das passt erstmal so"). Builds on the main spec
`2026-12-07-campaign-app-design.md` (§9.12 abilities, §9.21 start missions) and the roadmap items "Abilities"
and "Start missions".

## Intent

The owner played the 0.5.0 preview and asked for four changes plus the next roadmap items:

1. The campaign's top bar has grown to 15 tabs and is hard to read → group it.
2. Start research stays at 400 points and realms start without troops (both already true since 0.3.1; nothing to
   change, old Test campaigns keep the army they were created with).
3. Art of War, Economic Miracle and Union Power are one decision: a realm picks one of the three; Foundations stay
   open to everyone. (The engine already refuses a second pick; the Research tab does not show it as a decision.)
4. The Fantasy map looks too clean; it should look like old parchment.
5. Abilities from research become real rules.
6. Start missions: secret goals each realm picks at the start.

## Decisions (owner's choices and approved proposals)

### Campaign menu (owner's choice)
Five groups on top, the selected group's sub-tabs below, a ⚙ button on the right:

| Group | Sub-tabs |
|---|---|
| Situation (Lage) | Overview · Events · Chronicle |
| Map (Karte) | Atlas |
| Army (Heer) | Armies |
| Realm (Reich) | Economy · Research · Abilities (new) · Market · Edicts |
| Court (Hof) | Diplomacy · Messages · Calendar · Quests |
| ⚙ | Players (host only) · Settings |

Each group remembers its last sub-tab; a notification jumps straight to its sub-tab. Before the campaign starts
only Players/Overview and Settings exist (no groups needed).

### Research decision
A "Choose your path" section shows Art of War, Economic Miracle and Union Power as three cards. Choosing asks for
confirmation ("final"). Afterwards the other two are greyed out and marked "not chosen", and their branch tiers
are collapsed with the same mark. Start research 400 and no start army stay.

### Parchment map (Fantasy only)
Paper grain and stains, darkened worn edges (vignette), slightly irregular ink hex outlines, muted sepia terrain
colours, a compass rose. Sci-Fi map unchanged. Performance: the texture is drawn once (SVG filter/pattern inside
the memoised map layer), not per hex.

### Abilities (mode file `abilities.yaml` already lists them; costs/cooldowns from §9.12)
- **Active** (new Abilities sub-tab; prestige cost; cooldown in rounds):
  - Forced March — 15 prestige, cooldown 1: one army (a force with at least one character and one unit) gets one
    free move this round.
  - Spread Rumors — 50 prestige, cooldown 4: a chosen realm cannot trade on the world market for 2 rounds.
  - Ceasefire — 50 prestige, cooldown 8: a chosen realm's forces may not enter the user's fields for 3 rounds.
- **Passive**:
  - Iron Supply / Heavy Goods / Knowledge is Power — iron / sale goods / prestige can be bought on the market
    with research points instead of gold, 1 research point per gold *(TEMPORARY)*.
  - Spy Network — the realm sees fields of other realms up to 2 fields beyond its own land *(TEMPORARY)*.
  - Diplomatic Ambition — the embassy builds 1 round faster (minimum 0).
  - Diversion — 10 % of the gold other realms spend buying on the market flows to the holder(s) *(TEMPORARY 10 %;
    several holders share it equally, rounded down)*.
  - Supply Diversion — new rule: wounds heal at half speed while the force stands in another realm's land
    *(TEMPORARY)*; with this ability they heal at full speed there.
  - Last Will — when a mage falls in the battle window, a 2D6 roll is offered with the explanation (doubles except
    double 1 → one more spell). The app only rolls and explains; the effect happens on the table.
- Already implemented (stage 2/3): Market Influence, Support of the Working Class, Emergency Rations, Royal
  Interest, mass-produced weapons/armor/arrows. They are listed as passive in the Abilities sub-tab.

### Start missions
- The mode ships about 10 missions in a new file `missions.yaml` (name, story, objective, reward, penalty,
  optional deadline in rounds), texts *(TEMPORARY)*, editable like every mode file.
- Wizard: the host switches start missions on, ticks which missions are offered (all by default) and how many each
  player chooses from (2–4, default 3).
- When the campaign starts each player gets that many random missions (different per player where possible) and
  picks one secretly. Only the player and the host see it. Until a player has picked, a card on Overview and in
  Quests asks for the choice.
- A picked mission becomes a quest for that player (visible to the player only); the host marks it done or
  failed like any quest; reward/penalty and deadline work as for quests.
- Writing own missions in the app comes later; until then the host edits `missions.yaml`.

## Non-goals
- No change to start research, start army, or other balance numbers.
- No in-app editor for missions; no automatic mission checks (the host judges, as for quests).
- No new Sci-Fi map look.

## Constraints
- Engine stays pure and deterministic; new state fields go through `migrateState` (state version 5); saved
  campaigns of 0.1–0.5 open in 0.6.
- Mode data format 5 (new `missions.yaml`, schema strict); `# TEMPORARY` on undecided numbers.
- English UI with complete German; first download stays under 500 kB.
- Projection: a player never sees other realms' missions, offered missions or ceasefire/rumor targets beyond what
  affects them.

## Approaches considered
- Menu: groups with sub-tabs (chosen) · bottom bar · side menu.
- Research decision: only UI (chosen; engine already exclusive) · new engine rule (not needed).
- Missions: YAML pool + wizard selection (chosen) · host types every mission in the app (later) · fully automatic
  checks (non-goal).

## Left to the builder
Icons, exact colours and texture details of the parchment, wording of texts, where exactly cards sit.
