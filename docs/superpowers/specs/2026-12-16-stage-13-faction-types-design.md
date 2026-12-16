# Stage 13 (v0.13.0) — Burning Worlds 0.2.0: faction types

## Intent

The owner gave a list of 16 gang archetypes from a published gang skirmish game and asked for a Burning Worlds faction
type for each, replacing the placeholder type, under neutral names (no licensed names anywhere in the repo). Burning
Worlds becomes 0.2.0; 0.1.1 is no longer selectable (0.1.0 stays). Buildings take 6 rounds, which leaves room for
abilities and research that make building faster. Factions may have special abilities, e.g. the "police" type levies
taxes on territories. At the end the owner gets a list of which neutral type stands for which archetype (in the chat
only).

## Decisions (agreed in the conversation, 2026-12-16)

- 15 faction types; the 16th line ("Hangers-On, Brutes, Vehicles") is an add-on for any gang, not a type.
- Names (en / de): Foundry Kin / Gießerei-Sippe · Furnace Brutes / Hochofen-Hünen · Venom Sisters / Giftschwestern ·
  Technocrats / Technokraten · Ember Zealots / Glutzeloten · Shade Whisperers / Schattenflüsterer · Spire Wardens /
  Turmwächter · Butcher Cult / Schlächterkult · Hollow Choir / Hohler Chor · Brood Miners / Brutschürfer · Bounty
  Seekers / Kopfgeldjäger · Exiles / Verstoßene · Chain Giants / Kettenriesen · Desert Idiots / Wüstenidioten ·
  Deepdelvers / Tiefgräber (owner renamed "Strahlen-Technokraten" → "Technokraten" and "Dünenreiter" → "Wüstenidioten").
- Every type: a role text, one special resource earned in a type-specific way, 4 abilities active from the start, and
  4 research entries paid with the special resource that grant further bonuses. Abilities and research either have an
  effect the app applies, or are a rule for the table (marked "At the table").
- Gang 1–8 are replaced by 15 ready factions, one per type (same name), so the mode is playable without the faction
  creator. Created factions still replace them.
- All buildings of Burning Worlds take 6 rounds, and so does a hideout upgrade (terrain still adds its delta).
  Build-time bonuses never go below 1 round.
- Version numbers: app 0.13.0, Burning Worlds 0.2.0. Running 0.1.1 campaigns keep their snapshot.
- All numbers TEMPORARY.

## New effects the app applies (keys for `effects` of abilities, traits and research entries)

| Key | Effect |
|---|---|
| `creditsPerField` | + N Credits per own territory every round (taxes) |
| `buildRoundsDelta` | building and hideout-upgrade rounds + N (negative = faster, at least 1) |
| `apPerRound` | + N action points every round |
| `controlGainPct` | control on free territories builds up N % faster |
| `tacticalAdvantageDefence` | + N tactical advantage when defending (the attack key exists) |
| `plunderPct` | + N % plunder from won battles |
| `factionResourcePerRound` | + N special resource every round |
| `factionResourcePerField` | + N special resource per own territory every round |
| `anyFactionItems` | may buy every item of the price list, whatever its Fraction column says |

Existing keys used too: `productionPct`, `recruitRoundsDelta`, `tacticalAdvantageAttack`, `factionResourcePerKill`,
`factionResourcePerBattle`.

Research entries get optional `effects` (summed with the faction's traits once researched) and optional `currency`
(the resource that pays them; faction-type research is paid with `faction_resource`).

## Shape in the mode files

- `faction-types.yaml`: 15 types; research entries gain `effects`.
- `factions.yaml`: 15 factions with `type: <type id>`; the loader fills resource name, traits and the faction's own
  research group from the type (one function, shared with created factions).
- `resources.yaml`: `faction_resource` (named per faction).
- The app shows a faction's abilities: on the overview ("Your faction") and with each faction in the wizard and the
  join screen (mode summary carries the ability texts); the faction creator shows each type's role text.

## Non-goals

- No hireable add-ons (hangers-on, brutes, vehicles) yet.
- No new rules for Crowns and Blades or Starfall.

## Left to the builder

Exact ability and research texts and values (TEMPORARY), the special resource names, costs of the 4 research entries.
