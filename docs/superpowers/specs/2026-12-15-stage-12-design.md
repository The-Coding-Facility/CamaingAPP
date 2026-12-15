# Stage 12 (v0.12.0) — mode versions, field window, purchase approval, price list, neutral armies, Burned, faction configuration

## Intent

The owner's list (2026-12-15), with his answers. One big version.

**All modes**
1. **Mode versions.** From now on every new version of a mode stays selectable: a host can start "Burning Worlds v0.1.0"
   and "Burning Worlds v0.1.1". Not retroactive (only versions from now on are kept).
2. **Field window.** Build buildings, build extensions and upgrade the capital directly in the field sheet at the bottom
   of the map (no separate build window). An **"i" for fields** shows what the terrain does.
3. **Purchase approval** (wizard checkbox). Recruiting and changing a soldier's points or equipment need the host's
   approval before the player can press Ready. The host can choose a deputy who approves in campaigns that run without
   host ("so a player cannot buy an expensive squad and type price 1").
4. **Price list** (wizard step, all modes): "Standard" or "Custom" columns, download as a text file, fill in, upload.
   When recruiting or changing a soldier, equipment is picked from the list; the app sums the costs and takes them.
   The list can be changed during a campaign: it takes effect at the next round change; everybody gets a chat message.
5. **Neutral armies and bases** (like a 4X game's neutral units): bot-controlled armies roam the map at random and fight
   realms; neutral bases. On/off and chance in the world settings. Control only builds up on a field without base and
   without neutral army. Battles are played at the table (like neutral camps today).

**Burning Worlds**
6. A first question: **Standard** or **Burned**. Burned has only Desert, Dune (type Desert), City, Ruin (type City); the
   generator has a City/Desert ratio (100 % Desert = only Desert and Dunes). Cities are round: single fields or a field
   with its ring(s), never chains.
7. Wizard steps between Map and Players: **Faction configuration** (New / Load configuration), **Faction creator**
   (New faction: name + faction type; a type brings one special resource, 4 research entries and 4 unique abilities),
   and the **Price list**. "Save configuration" writes factions and price list into one file. Faction types come in the
   next update: now one **placeholder type**. (Faction configuration is Burning Worlds only.)

Price list format (owner's sample, kept verbatim):

```
Materials:
Fraction, Name, SR, LR, Str, AP, L, Costs, Traits/Keywords
-, Sword, ...
keywords,
keywords, Discription
```

Custom: two questions first — faction column? keyword section? — then `Fraction,Costume-Field 1,Costs, Traits/Keywords`
(both yes) down to `Costume-Field 1,Costs` (both no). Own columns are added by writing them, comma-separated, into the
header line. The first item row is always the sample "Sword". "Fraction" holds "-" or the faction allowed to buy it.

## Decisions left to the builder (told to the owner, open to correction)

- Approval: host approves, rejects (Credits back, recruit/change undone) or corrects the price (difference charged or
  refunded; refused when the player cannot pay). The deputy decides like the host; the deputy's own requests are decided
  by the host or, in a campaign without host, by any other player.
- A neutral army standing in a realm's territory blocks that territory's income until driven out; it attacks forces it
  walks into. A won battle removes the army (or the base).
- Burned terrain: Desert open; Dune slow unless owned; City +25 % Credits; Ruin +1 for the defender. No lava channels.
- Created factions replace Gang 1–8 in that campaign; without created factions the gangs stay.
- Price list items carry their cost per item; a soldier's points include its listed equipment.

## Approaches

- **Mode versions:** (a) one folder per version (`modes/<id>/versions/<version>/`), the newest in `modes/<id>/`;
  campaigns store `<id>@<version>`; chosen. (b) git tags at runtime — impossible offline. (c) only the snapshot campaigns
  already keep — does not let a host *start* an old version.
- **Faction configuration:** merged into the campaign's mode snapshot at creation (factions, type resources, faction
  research groups, abilities as traits); the engine only learns faction-restricted research groups. Chosen over
  campaign-level overlays read at run time (every reader of mode data would need them).
- **Neutral armies:** a separate list in the game state (not forces of a fake player) so ownership, vision, victory and
  readiness code stays untouched; battles reuse the neutral-camp side.
- **Price list:** campaign state (so it can change between rounds), parsed and written by one shared module used by the
  wizard, the client and the engine.
