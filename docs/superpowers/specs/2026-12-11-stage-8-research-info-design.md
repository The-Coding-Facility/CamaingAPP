# Stage 8 (v0.8.0) — research info, gold per head, border control — design

## Intent

The owner asked for the next version with four changes, and while answering about balance found that fields could
not be claimed at all in practice. Owner's words and answers:

- Research tree: small icons for what an entry is (building, research improvement, ability …) and a small "i" to tap
  that shows a short description of what it does and what it is for. Answer: data plus a short purpose sentence per
  entry, written by me, editable in YAML.
- "For each population you get 5 gold per round."
- "The capital produces +1 prestige per round."
- "Rename the map section to Atlas in Fantasy."
- Claiming: realms start without troops (0.4.0) and control only grows under troops, so nothing could be claimed.
  Answer: border fields gain control by themselves — unclaimed fields next to own land get 25 % control per round
  without troops, a force on them doubles it (claimable after 4 rounds, with a force after 2); the field details must
  show how much of the field one controls.
- Balance: none in this version ("already done by the last small changes"). Instead: tell me again where I can edit
  everything, as a PDF.

## Goals

- Research entries show a kind icon and an info toggle with: kind, what it unlocks, cost/upkeep/effect from the data,
  and a purpose sentence (English and German).
- Gold income of 5 per head of population per round; +1 prestige per round from the capital; both visible as
  income lines on the Economy page.
- Border control as above, explained in the field details (control %, gain per round, rounds until claimable, why the
  claim button is locked).
- Fantasy: the menu group "Map"/"Karte" reads "Atlas".
- An editing guide (where every value lives, how to edit it on server, Windows app and in the repo) as Markdown and
  PDF, built like the server guide.

## Non-goals

- No other balance changes; no new numbers apart from the four values above.
- No change to how forces gain control on non-border fields (25 % per round, as now).
- No in-app YAML editor.

## Anti-goals

- Campaigns or edited mode folders from 0.7.0 must not break: new values are optional with the shipped defaults.
- The research tree must stay readable on a phone: icons small, info closed by default.

## Approaches

- **Info display.** A: inline expansion under the entry on tapping "i" (chosen — several can be open, the tree stays
  in view, no overlay on a phone). B: a bottom sheet like other dialogs (covers the tree).
- **Purpose sentences.** A: an optional `text` per node in `research.yaml` (chosen — the owner can edit it; the guide
  explains it). B: in the app's translation files (not editable by the owner).
- **Guide.** A: Markdown in `docs/guides/` built to PDF by the existing `scripts/build-guide.sh` pipeline (chosen —
  same look as the server guide, stays with the code). B: a one-off PDF outside the repo (goes stale).
- **Rules values.** Plain values in `rules.yaml` (no real alternative worth weighing).

The owner spoke about outcomes; the picks were stated as mine.

## Rules (values TEMPORARY, in `rules.yaml`)

1. `economy.goldPerPopulation: 5` — at the economy step each realm gains this much gold per head of its whole
   population (workers, soldiers and idle alike). The capital's gold store limit still applies.
2. `economy.capitalPrestigePerRound: 1` — a realm with a capital gains this much prestige per round, every capital
   level; the prestige maximum still applies.
3. `control.borderPerRound: 25` — at round end every unclaimed, claimable field that borders a field of realm R gains
   this much control for R (once per round, however many of R's fields border it). A force of R standing there adds
   `control.perRound` (25) as before, so 50 % per round. Several realms can gain on the same field; the first to reach
   `claimAt` (100) and claim it gets it. Non-border fields: forces only, as now.
4. Claiming itself is unchanged (100 % control, 5 prestige, 1 AP).

## Data, engine, view

- Schemas: `control.borderPerRound`, `economy.goldPerPopulation`, `economy.capitalPrestigePerRound` optional with
  the shipped values as defaults; research nodes gain optional `text: { en, de }`. Mode data format 6 with the usual
  snapshot upgrade.
- Engine: control gain in `gainControl`; income in the economy (fixed income lines `population` → gold and
  `capital` → prestige, so the Economy page lists them); a helper giving a realm's control gain per round on a field;
  `FieldView.controlGain` for the viewer on unclaimed fields.
- Client: Research tab icons + info toggle; field sheet text; Economy income lines; Fantasy group label.
- Content: all 87 nodes get a purpose sentence in English and German; handbook entry on claiming updated; note
  `v0-8-0`; README row; roadmap unchanged (balance stays planned for after real games).

## Guide (my calls)

- `docs/guides/editing-modes.md` + `.pdf`, in English like the server guide (project rule: docs in English).
- Contents: where the files are (server `/opt/warforge/modes/…`, Windows app `Documents\War-Forge\modes\…`, the repo
  `modes/crowns-and-blades/`; Test mode in the browser preview cannot be edited), how changes take effect and how
  errors are reported, one section per file with what it controls and the most important keys, the values the owner
  named (gold per head, capital prestige, border control, claim cost, food per head, starting gold, research costs,
  building costs), the `# TEMPORARY` convention, and how to restore a file.

## Left to the builder

Icon drawings, exact wording of the info lines, how the effect lines are reused from the build panel, file split,
test names.
