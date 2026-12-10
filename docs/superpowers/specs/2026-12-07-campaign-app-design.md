# Campaign App ("War-Forge") with the first mode "Crowns and Blades" — Design

Date: 2026-12-07 · Status: **draft, waiting for owner approval**

Sources this design was built from (owner's material, kept outside this repo):

- `systemlayout.docx` (revised game design, ~105 pages incl. research tree images) — **authoritative**
- Trello board "Fantasy" (older notes and ideas) — used where the docx is silent
- 23 screenshots of the owner's earlier prototype ("VorlageBilder") — reference for the app shell (menus,
  wizard, campaign tabs, field manual, admin panel), **not** for game modes or exact styling
- Owner's answers in chat (2026-12-07), quoted as *Owner:* below

Everything a builder needs from those sources is restated in this document.

---

## 1. Intent

Tabletop players (Old World–style fantasy first, later sci-fi games) want a **campaign layer around their
tabletop battles**: a hex map, an economy, armies, rounds, diplomacy and a story run by a host. Battles
themselves are played physically on the table; the app decides *where and between whom* a battle happens,
records the result and applies the consequences.

The owner previously built a prototype ("WAR-FORGE", web only, player keys instead of accounts, modes for
other games). This is a **new build from scratch**: modern animated UI, real accounts, a modular mode system
whose values can be edited as files, self-hosted server, Android + Windows apps, and an offline test version.

## 2. Goals, non-goals, anti-goals

**Goals**

1. Ubuntu server installer, Android APK, Windows installer — all produced automatically by GitHub Actions.
2. Mobile first; also usable in a desktop browser and in the Windows app.
3. Accounts with profiles; main menu: *Start campaign*, *Join campaign*, *Field Manual* (+ *Command* for admins).
4. **Modular game modes.** Each mode lives in its own folder; its values (buildings, terrain, resources, …) are
   plain, commented YAML files the owner edits directly.
5. First mode: **Crowns and Blades** (for Warhammer: The Old World–style games) implementing the full docx rule set,
   enriched with Trello where the docx is silent.
6. Two visual themes, **Fantasy** and **Sci-Fi**, in the existing dark/red color scheme, with motion and animation.
7. Offline version that runs on one device without a server: **Test mode** (one person plays host and all
   players) and **Pass & Play** (device handed around, with a hand-over screen).
8. Code, identifiers, data files and installer files in **English**; UI defaults to English with a **German**
   switch.

**Non-goals (this delivery)**

- App store publishing (Play Store / Microsoft Store), iOS, macOS builds.
- Push notifications via Firebase (in-app bell + e-mail instead).
- Other modes (40k-style, Star Wars-style). The framework supports them; only Crowns and Blades ships.
- Map editor, tournament mode (prototype roadmap items).
- Trello ideas that have no rules yet: satisfaction/unrest, culture, religion, eras/traditions, population types,
  veterans/experience system beyond the injury table.
- Desktop auto-update (the apps show "new version available" and link to the download).

**Anti-goals (failure even if it "works")**

- Any Games Workshop / Lucasfilm trademark or term in the app, data files, repo or store texts
  (faction names, mode names, "Necromunda", "Warpstone", god names, etc.).
- A value tweak that requires a code change or a new app build.
- A typo in a data file that crashes the server (bad files must be rejected with a readable error).
- Players receiving information hidden by fog of war (the server must only send each player their view).
- A UI that is cramped or fiddly on a phone.

## 3. Constraints

- Server: rented Ubuntu LTS VPS (recommended: Hetzner Cloud CX23, 2 vCPU / 4 GB), own domain, HTTPS.
- Small groups: up to 25 players per campaign, a handful of campaigns at a time.
- The development environment cannot download Android/Gradle/Google tooling → **all native builds run in
  GitHub Actions** (`The-Coding-Facility/CamaingAPP`).
- Owner wants to edit values; owner is not expected to write code.
- Licensing: neutral names only ("Undead 1", "Undead 2", …).

## 4. Approaches considered

| | Approach | Trade-offs |
|---|---|---|
| **A** | **One TypeScript codebase**: rules engine shared by server and client; React web client wrapped by Capacitor (Android) and Electron (Windows); Node.js server + SQLite + Caddy; GitHub Actions builds everything | One language, rules exist once, offline mode uses the exact same rules, fully testable in the dev environment. Windows installer ~100 MB (Electron). Web tech instead of native widgets — fine for menus, map and animation. |
| B | Flutter (Dart) for Android/Windows/Web + separate server | Native feel; but Flutter cannot run in the dev environment (blind development), and the rules would exist twice unless the server is also Dart. |
| C | Separate native apps (Kotlin, C#) + server | Three codebases, rules three times. Rejected. |

**Picked: A** (owner handed over the "how"; stated in chat 2026-12-07).

## 5. Architecture

### 5.1 Repository layout (npm workspaces)

```
apps/
  client/        React + Vite web app (all UI). Builds to static files.
  server/        Fastify HTTP API + WebSocket, SQLite (node:sqlite), e-mail, mode loader
  desktop/       Electron shell → Windows NSIS installer (wraps apps/client build)
  android/       Capacitor Android project (wraps apps/client build)
packages/
  engine/        Pure TypeScript rules engine (no I/O). Deterministic, seeded RNG.
  shared/        API contracts (zod schemas), shared types, i18n keys
  modes/         Mode registry: loads + validates mode folders, exposes typed data + mode logic
modes/
  crowns-and-blades/   ← the editable mode folder (see §6)
installer/
  server/        install.sh, update.sh, systemd units, Caddyfile template, config template
docs/
  superpowers/specs/   design docs
  guides/        server setup guide (PDF + Markdown source)
.github/workflows/     ci.yml, release.yml
```

Folder name: the owner asked for "Crowns and Blades"; on disk it is `crowns-and-blades` (no spaces, safe for
scripts and URLs). Display name stays "Crowns and Blades". *(builder call)*

### 5.2 Engine (`packages/engine`)

- `GameState` (plain JSON) + `applyCommand(state, actor, command) → {state, events}` + `endRound(...)` pipeline
  + `projectFor(state, playerId) → PlayerView` (fog of war) + `generateMap(seed, params)`.
- No I/O, no clocks, no `Math.random`: all randomness via a seeded RNG stored in the state → reproducible,
  testable, identical on server and device.
- Generic core: hex grid, players, rounds, AP, fields, ownership/control, resources, buildings, armies,
  battles, modifiers, logs. **Mode logic** plugs in via hooks for the special cases (e.g. rivers freezing).
- **Modifier system** (the heart of data-driven rules): every effect from terrain, buildings, research,
  factions, season, weather, edicts, abilities, events, supply bonuses is a modifier
  `{target, op: add|mul|set, value, scope, condition, duration, source}`. Targets include production per
  resource, building cost, build time, recruit time, AP move cost, growth interval, consumption rate,
  tactical advantage, market prices, vision range, slot count. The UI shows modifier breakdowns
  (*base → buffs → final*, as requested for the Economy view).

### 5.3 Server (`apps/server`)

- Node.js 24 LTS, Fastify, `ws` WebSocket, SQLite via built-in `node:sqlite` behind a small repository layer
  (swappable). No native npm modules → simple install.
- Tables: users, sessions, campaigns, memberships, campaign_state (JSON, current), round_snapshots, battles,
  messages, notifications, appointments, quests, merchant_lists, bug_reports/ideas, manual_entries,
  roadmap_items, update_notes, tutorials, announcements, settings, friends, audit_log.
- Commands are validated by the engine on the server; the server persists and pushes **per-player
  projections** over WebSocket (polling fallback). Dice rolled with the in-app button are rolled server-side.
- Auth: e-mail + password (scrypt), opaque session tokens (hashed in DB) as Bearer tokens, login rate limit.
  First account created by the installer is admin. Password reset via e-mail; without mail configured, admin
  can reset via CLI (`warforge reset-password <email>`).
- E-mail via SMTP (configured in `/etc/warforge/config.yaml`); used for password reset and optional
  notifications (battle, new round, appointment reminder). Without SMTP everything except e-mail works.
- Mode loader reads `/opt/warforge/modes/*`, validates with zod, hot-reloads on file change. Invalid files:
  old version stays active, error shown in admin panel + log.
- Daily SQLite backup (systemd timer, 14 days kept).

### 5.4 Client (`apps/client`)

- React + TypeScript + Vite; Tailwind CSS; `motion` (Framer Motion) for page/element animation; i18next
  (en default, de switch); TanStack Query for server data; Zustand for UI state.
- **Backend abstraction**: `RemoteBackend` (HTTP/WebSocket to a server) and `LocalBackend` (engine in-process,
  IndexedDB storage). Same UI for both.
- Hex map: SVG with pan/pinch-zoom (gesture library), layered (terrain, ownership tint, fog, roads, units,
  selection, movement paths), animated unit movement and fog reveal. Switch to Canvas only if 1000-hex maps are
  too slow on phones. *(builder call)*
- Mobile-first layout: bottom tab bar on phones (5 main tabs + "More" sheet), top tab row on wide screens;
  bottom sheets for field/army details; large touch targets; one-hand reachability.
- **Themes** (approved drafts: canvas "War-Forge style drafts – Fantasy & Sci-Fi", 2026-12-07):
  - **Fantasy = a book**: leather binding around parchment pages, ink-drawn map (terrain as ink washes and
    hatching), wax seals for armies and the Ready button, red rubrics and gold ornaments, Cinzel + EB Garamond.
    Main menu = title page + table of contents; a leather cover opens on app start; sheets unroll like parchment.
    **Switching tabs turns the page** (forward/backward by tab order); a dog-ear corner turns to the next tab.
  - **Sci-Fi = a HUD overlay**: star field, grid, chamfered panels, Chakra Petch + JetBrains Mono.
    **Switching tabs runs a scanner line top → bottom that rebuilds the page**; tapping a field shows a
    target-lock reticle that blinks; tiles and buttons flash on tap ("TARGET ACQUIRED"); title glitch on load.
  - Style inspiration only (classic high-fantasy books, grimdark sci-fi HUDs) — no protected symbols or fonts.
  Shared dark/red palette. Player picks a default
  theme in settings; a campaign's host can set *Fantasy*, *Sci-Fi* or *Player's choice* — inside that campaign
  the host's choice applies for everyone. Respects "reduce motion" (system setting + app toggle).
- Fonts/icons from npm packages with open licenses (fontsource, lucide). No copyrighted art.
- Settings panel (from prototype): display name, language EN/DE, theme, battle mode (keep screen awake), sound
  effects (synthesized via WebAudio), tutorials (normal / always / off), server address, logout.
  Feedback button: report bug / submit idea.

### 5.5 Android (`apps/android`) and Windows (`apps/desktop`)

- Android: Capacitor wraps the client build; APK for direct install. Signing: release keystore from GitHub
  secrets if present, otherwise a debug key (then updates require uninstall — guide explains how to add the
  secrets once). App id `com.thecodingfacility.warforge`.
- Windows: Electron + electron-builder NSIS installer (unsigned → SmartScreen "More info → Run anyway",
  explained in guide).
- Both: first screen lets the user enter/choose a **server address** or **Play locally (no server)**.
- Windows local mode reads an editable copy of the mode folder in `Documents/War-Forge/modes/` (copied on first
  run) so the owner can test value changes offline. Android local mode uses the bundled mode data.

### 5.6 Builds and releases

- `ci.yml` on every push/PR: install, lint, typecheck, unit tests, client build; uploads APK, Windows installer
  and server package as workflow artifacts.
- `release.yml` on tag `v*`: same builds, attached to a GitHub Release.
- Server package `warforge-server-linux-x64.tar.gz` bundles: app, Node.js runtime, Caddy binary, mode folder,
  installer scripts. No other downloads needed on the server.

### 5.7 Server installer (`installer/server`, English only)

`sudo ./install.sh` (interactive, re-runnable):

1. Checks Ubuntu LTS, root, ports 80/443.
2. Asks: domain, admin e-mail + password, SMTP settings (optional, skippable; later `sudo warforge configure-mail`).
3. Creates system user `warforge`; installs to `/opt/warforge`, data in `/var/lib/warforge`, config in
   `/etc/warforge/config.yaml` (commented), modes in `/opt/warforge/modes` (owner-editable).
4. Installs systemd units (`warforge.service`, `warforge-caddy.service`, `warforge-backup.timer`), enables
   UFW (22/80/443), Caddy obtains the HTTPS certificate automatically.
5. Prints the URL and next steps.

CLI `warforge`: `status`, `logs`, `update <package>`, `backup`, `restore <file>`, `configure-mail`,
`reset-password <email>`, `validate-modes`.

Owner deliverable alongside: **Server setup guide (PDF, English)** — Hetzner account, server creation (CX23,
Ubuntu LTS, SSH key), domain DNS records, running the installer, configuring e-mail (SMTP provider, SPF/DKIM
hints), updating, backups, adding Android signing secrets.

## 6. Mode system

### 6.1 Mode folder

```
modes/crowns-and-blades/
  mode.yaml          id, display name {en,de}, version, default theme, which app features are enabled,
                     custom wizard fields, label set
  rules.yaml         AP, movement costs, control, claiming, population, food, recruitment, round pipeline toggles
  terrain.yaml       terrain types (slots, bonuses, combat bonus, passability, season transforms, spawn rules)
  mapgen.yaml        generation defaults + which parameters the wizard shows
  resources.yaml     resources (start amount, max, market start/min/max price, tradable)
  buildings.yaml     buildings + extensions (keywords, cost, upkeep, effects, build time, requirements)
  research.yaml      research tiers, nodes, costs, prerequisites, unlocks
  factions.yaml      factions (neutral names), traits (modifiers), faction resource, unique building, rituals
  seasons.yaml       seasons and their effects
  weather.yaml       weather types, probabilities, effects
  battle.yaml        battlefield sizes, rewards, plunder, injury tables, tactical advantage perks
  merchants.yaml     merchant types and rules
  edicts.yaml        interventions and decrees (costs, cooldowns, effects)
  abilities.yaml     abilities unlocked by research/factions
  events.yaml        random events and catastrophes
  units.yaml         unit types, per-type limits, population cost, supply consumption
  labels.yaml        default terms that hosts may rename per campaign
  logic/             mode-specific TypeScript hooks (compiled into the app; not for owner editing)
```

- Every text has `{ en: ..., de: ... }` inline so one file holds both languages.
- Values the owner has not decided yet carry the comment **`# TEMPORARY`** (owner: "mark as temporary,
  just put in values you think fit").
- Each file starts with a short comment block explaining its fields.
- `warforge validate-modes` and the admin panel show validation errors with file + line.

### 6.2 Versioning and running campaigns

A campaign stores a **snapshot of the mode data** at creation. Edits to the files apply to new campaigns. The
host of a running campaign sees "Mode data updated" and can apply the new values **at the next round start**.

### 6.3 Adding a future mode

Create a new folder with the same files (+ optional `logic/`), register it; it appears in the campaign wizard.
Admin can flag modes as WIP (yellow badge in the wizard, as in the prototype).

## 7. App shell (from the prototype, rebuilt)

- **Start / login**: server address or local play; register (welcome message from admin shown), login,
  password reset.
- **Main menu**: *Start campaign* (create & manage), *Join campaign* (invite code), *Field Manual*,
  *Command* (admins only). Settings button bottom-left, feedback button bottom-right. Version text under title.
  Animated background per theme.
- **Campaign list**: stat cards (active, archived, total, status), active campaigns (open/archive/delete),
  archive, campaigns I joined.
- **Create campaign wizard** (5 steps): 1 Details (name, mode) · 2 Rules (players 1–25, AP per round, max AP,
  victory condition, starting gold, toggles: fog of war, random events, visible battles, random spawn, teams,
  advanced diplomacy, lock manual dice entry, merchant threshold, campaign theme, start variant) · 3 Map key
  (empty = random) · 4 Labels (rename terms; empty = default) · 5 Map generation (mode parameters).
- **Join**: enter invite code → choose faction + color (unique per campaign by default; host can change).
- **Field Manual**: Handbook (searchable Q&A), Roadmap (pin board + timeline), Update notes.
- **Command (admin)**: Users (view/ban/kick), Campaigns (open/archive/delete), Ideas & bugs (done/delete),
  Field Manual management (handbook, roadmap, update notes, per-page tutorials), Administration (version text,
  welcome message, announcements with audience + on/off, mode WIP status, mode validation errors).
- **Social** tab in the settings panel: friends list (add by display name), invite a friend to a campaign.
- **Notifications**: bell with unread count; optional e-mail per campaign.

## 8. Campaign view

Tabs (phone: bottom bar *Overview · Atlas · Armies · Economy · More*; "More" holds the rest):

| Tab | Host | Player |
|---|---|---|
| Overview | players active/total, round, fields claimed/built/full (e.g. 9/4/1), open battles with details, map key, readiness, player status, everyone's research level, resource overview, season + weather (+ forecast) | same, own data only; resource forecast in green/red |
| Players | members, invite code, status, faction/color, host actions (change resources, send event text, edit armies → player notified, kick), trigger catastrophes | — |
| Atlas (map) | whole map, switch between player views | own vision (fog of war); views Normal / Diplomatic / Economic |
| Battles (window, minimizable) | all battles in order, all details, can resolve | battles visible on own map; full details only if involved; otherwise "…not only your realm is at war…" |
| Armies | Army overview of all players (roster, edit) | Army manager: units/hordes/armies, *Merge*, *Split*, *Recruit*, *Orders* tab (pending moves, recruitment progress) |
| Economy | list of all players + resources, click → player view | *Realm economy* (resources, forecast, drill-down sources/sinks) and *Local economy* (fields, buildings, extensions, production; build from here) |
| Research | everyone's progress | research tree, spend research points |
| Edicts | — | *Interventions* and *Decrees* tabs |
| Diplomacy | create offers between players, alliance overview, treaties | offers, treaties |
| Market | world market prices | buy/sell, merchant window after won battles |
| Quests | create/edit quests | own + public quests |
| Communication | answers prayers as host | direct messages, *Proclamation* (all-chat), *Prayer* (to host) |
| Calendar | proposals, calendar, battles to drag in | same |
| Events | this round's events | same (only what the player can see) |
| Logs | all | Economy, Expansion, War, Movement, Construction, Merchant purchases, Event log |
| Settings | campaign info, map key, e-mail notifications, inactive host, labels on/off, visible resources, theme, manual-dice lock, apply new mode data, end campaign | info, e-mail notifications |
| Test mode | testers/admins only: act as any player, auto-ready, random battle results, fast-forward | — |

Main action button "Ready" (player) / "Next round" (host). With **inactive host** enabled, the round advances
when all players are ready and catastrophes/neutral fights resolve automatically.

Campaign lifecycle: *setup* (members join, factions chosen, host presses **Start**) → *active* → *ended*
(victory or host ends it) → *archived*. The host may additionally take a player seat in their own campaign
(that is what *inactive host* is for: the campaign then runs without host decisions).

## 9. Crowns and Blades — rules

All numbers below are the defaults written into the YAML files. *(T)* = marked `# TEMPORARY`.

### 9.1 Terms (EN ↔ DE)

Prestige ↔ Ansehen · Population ↔ Bevölkerung · Population cap ↔ Max. Bevölkerungslimit · Field/Hex ↔ Hexfeld ·
Allegiance ↔ Gesonnenheit · Stage ↔ Stadium · Building slot ↔ Bauplatz · Extension ↔ Erweiterung ·
Capital ↔ Hauptgebäude · Settlement ↔ Siedlung · Unit ↔ Einheit/Trupp · Horde ↔ Horde · Army ↔ Armee ·
Tactical advantage ↔ Taktischer Vorteil · Staffed ↔ Bewirtschaftet · p.r. (per round) ↔ p.t. · p.a. (per year) ↔ p.a. ·
Atlas ↔ Atlas · Field Manual ↔ Feldhandbuch · Command ↔ Oberkommando.

### 9.2 Fields

Each hex: **name** (unique, e.g. `K-251`), **allegiance** (neutral / claimed / allied / enemy — relative to the
viewer), **terrain**, **control %**, **stage** (natural / claimed / built / fully built), **slots** (from
terrain), **road** (yes/no), buildings, local modifiers, production.

- **Control**: each round an own unit stands on a field: +25 %. At 100 % the field can be **claimed**
  (cost 5 prestige + 1 AP *(T)*). An enemy-claimed field stands at −100 %.
- **Claiming** builds a **Settlement** (needs no slot). Only claimed fields can be built on.
- Up to 2 extensions per building (unless stated). *Fully built* = all slots and extensions used.
- Popup on tap shows name, allegiance, terrain, control, stage, road; "details" opens buildings, extensions,
  regional and global modifiers, production; settlement/capital open their own panel.

### 9.3 Terrain (docx; Trello only where docx silent)

| Terrain | Slots | Effects | Combat | Notes |
|---|---|---|---|---|
| Plains | 2 + 1 bonus slot (no extensions) | — | — | |
| Forest | 2 | +1 round build time, buildings cost no wood | — | |
| Jungle | 1 | +2 rounds build time, no wood/planks cost; slower movement if not owned *(Trello)* | Tactical adv. +1 attacker | fully built → becomes Forest |
| Swamp | 1 | farm buildings ×2 food; slower movement if not owned *(Trello)* | +1 defender | |
| Desert | 2 + 1 bonus slot | farm buildings ×0.5 food | — | |
| Quicksand | 1 | build time ×2; military recruited here −1 round | +1 defender | spawns only touching ≥2 desert fields |
| Mountains | 1 | build time ×2; mines + extensions ×2 output; slower movement if not owned *(Trello)* | +1 defender | |
| High mountains | 0 | impassable, unbuildable | — | nothing spawns here |
| River | 0 | impassable | — | each river ≥5 connected river/ford fields; winter → Frozen river |
| Frozen river | 1 | −1 round build time | +2 defender | spring/summer/autumn → River; buildings on it are destroyed |
| Ford (Engstelle) | 1 | farm buildings ×2 food; passable | +1 defender | at least one per river |
| Ruins | 1 | buildings cost no stone and −25 % resources (stacks); *Search for treasure* action 1 AP, yield shrinks each search *(Trello, T)* | — | |

"Slower movement if not owned" = +1 AP per move into it *(T)*.

### 9.4 Map generation

Parameters (wizard step 5, defaults in `mapgen.yaml`): hex count 2–1000 (default 50), terrain weights
(plains 30, forest 15, jungle 5, swamp 7, desert 8, quicksand 2, mountains 10, high mountains 4, ruins 4 %
*(T)*), river count, ruins on/off, neutral camps on/off + chance *(T)*, catastrophes on/off + chance (10 %).
Constraints: rivers ≥5 connected with ≥1 ford; quicksand touches ≥2 desert; nothing spawns on high mountains;
player starts spread evenly (or random if *random spawn*), each on plains with a **Fortified City** capital,
start field claimed. **Map key** `MAP-XXXX-XXXX-XXXX-XXXX` encodes seed + parameters: same key + same player
count = same map.

**Start variants** (Trello "different starts"): *Castle* (default) or *Wagon*: capital wagon can move for 2 rounds,
then settles as Fortified City; +50 % starting gold *(T)*.

### 9.5 Rounds and AP

- Settings: AP per round (default 3), max AP (default 6). Unused AP carry over up to max.
- **Army move** (one adjacent field): 1st move of that army this round 1 AP, 2nd 2 AP, 3rd 3 AP … Each army
  counts separately. On roads, follow-up moves cost 1 AP each. Summer: from the 2nd move ×2. Winter: the 1st move
  already costs as a 2nd (2 AP). Thunderstorm: ×2. Moves are planned one at a time and confirmed.
- Other AP uses: claim field 1 AP *(T)*, interventions 1 AP *(T)*, search ruins 1 AP *(T)*, attacker retreat 1 AP.
  Building and recruiting cost resources only (0 AP) *(T)*.
- Negative gold: armies cannot move.

**End-of-round pipeline** (host presses *Next round*, or all ready with inactive host):

1. Lock orders. Resolve planned moves: where hostile forces meet or a force enters an enemy-claimed field →
   **battle**. Peaceful moves are applied **after** battles.
2. **Intermission**: battles listed smallest → largest (sum of army points). Players can retreat (defender free,
   attacker 1 AP from leftover AP *(docx: 1 AP)*). Results are entered; host can resolve any battle.
3. Apply battle outcomes (losses, injuries, rewards, plunder, merchants, field changes).
4. Apply peaceful moves; control +25 % where own units stand.
5. Production and upkeep (p.r.); harvest (p.a.) in the first autumn round; supply consumption and supply
   bonuses; food consumption; starvation effects.
6. Construction, recruitment, research, merging progress; completions.
7. Population growth / shrink, over-cap handling.
8. Advance season and weather (forecast one round ahead); terrain transforms (rivers ↔ frozen).
9. Random events, catastrophes, quest timers, edict cooldowns, disease spread.
10. World market drift.
11. AP refresh, notifications, event log, round snapshot → new round.

### 9.6 Seasons (3 rounds each, year = 12 rounds, game starts in the first spring round)

Spring: population +1 every round (instead of every 2). Summer: from an army's 2nd move AP ×2. Autumn: harvest
of all p.a. food in the first autumn round. Winter: an army's 1st move costs 2 AP; rivers freeze (walkable,
still unbuildable → Frozen river rules).

### 9.7 Weather (rolled each round, announced one round ahead in capital + overview)

| % | Weather | Map | Battle |
|---|---|---|---|
| 70 | Calm | — | — |
| 15 | Rain | +1 food per food building at next harvest | −1 to hit |
| 5 | Thunderstorm | moves cost double AP | −1 to hit |
| 5 | Sandstorm | −5 food per food building at next harvest | — |
| 5 | Arcane storm | — | every casting roll −2 |

### 9.8 Population

- Growth +1 every 2 rounds (spring: every round) up to the **cap**. Cap = capital level base + settlements (+5)
  + housing (+10) + industrial quarter (+6) *(Trello values, T)*. When the cap rises, the growth timer starts then.
- Staffed buildings ("Staffed" keyword) consume workers; toggle per building; unstaffed buildings produce
  nothing and free their workers.
- Army cost: character 1; unit 4 per started 10 models (33 models → 12) *(docx)*.
- Over the cap (e.g. housing lost): remove, in order, idle population → workers from production buildings →
  random units (never characters).
- Food: 1 per population per round *(Trello)*. Without food: population shrinks 1 per round *(T)* instead of
  growing; all armies tactical advantage −2; no recruitment; after 5 rounds in a row −20 gold per 10
  population per round.

### 9.9 Resources and world market

Population, Gold, Food, Wood, Planks, Furniture, Charcoal, Parchment, Stone, Sculptures, Gold ore, Iron ore,
Iron ingots, Arrows, Armor, Weapons, Ironware, Herbs, Potions, Prestige (max 200), Gems (max 100), Plunder
(max 200), Faction resource, Research points.

- Gold max depends on capital level (Castle's treasury: unlimited *(Trello)*); others unlimited unless stated.
- Market: each tradable resource has start / min / max price (e.g. food 10 / 5 / 30 *(Trello start; min/max T)*;
  all others *(T)*). Buying raises, selling lowers the price by 2 % per unit, clamped; prices drift 10 %
  back toward start each round *(T)*. Population, gold, prestige (except via abilities), faction resource:
  not tradable. Sale-only goods: furniture, sculptures, ironware, gems, plunder.
- Supply goods (arrows, armor, weapons, herbs) per round when an army is supplied *(docx)*:

| Good | Character | Unit (per model) | Siege engine | Bonus after 3 rounds in a row |
|---|---|---|---|---|
| Arrows | 4 | 2 | 15 | "Supplied with arrows" |
| Armor | 15 | 8 | 4 | "Supplied with armor" |
| Weapons | 15 | 8 | 8 | "Supplied with weapons" |
| Herbs | 15 | 8 | 4 | "Herbal treatment" (wound reroll) |

  Potions: an army supplied 3 rounds before a battle heals wounds twice as fast; interrupting supply while
  wounded doubles the remaining time. Bonus effects on the tabletop are shown as text in the battle window.
- Food outside own influence must be carried by carts (recruitable at a farm) *(Trello, T)*.

### 9.10 Buildings

Docx has full values only for the Farm; all other numbers come from Trello or are *(T)*. Each building lists
keywords, cost, upkeep, effect, build time, research requirement. Extensions as listed.

| Building | Extensions |
|---|---|
| **Capital** (no slot) | levels: Fortified City → Castle (treasury: unlimited gold) → Great Castle (engineering office: foundational research) → branch by applied research: **War**: Fortress → War Fortress → Citadel · **Economy**: Residence → Château → Royal Palace · **Union**: Principality Seat → Royal Court → Imperial Residence. Upgrades cost gold, stone, prestige *(T)* |
| **Settlement** (from claiming, no slot): −10 food p.r., +5 pop cap | Housing (−20 food p.r., +10 cap), Market, Storage yard, Industrial quarter (+25 % production in the hex, +6 cap) |
| **Farm**: 500 gold, 200 wood; 4 pop; 60 food p.a. *(docx)* | Orchard (100 g, 100 wood; 20 food p.a.), Large field (200 g; 2 pop; 60 food p.a.), Windmill (100 g, 50 stone, 50 wood; 1 pop; +25 % all farm output in this hex), Livestock (100 g, 100 wood; 2 food p.r.; 40 food p.a., 4 prestige p.a.) *(docx)* |
| **Lumber camp**: 4 pop | Charcoal kiln (charcoal), Paper maker (parchment), Sawmill (planks) |
| **Mine**: 4 pop | Quarry, Iron mine, Gold mine, Rail network (−1 worker per mine building), Gem mine (+gems, +prestige), Deep shaft (more ore, risk of collapse event) |
| **Smithy**: 4 pop; −1 wood −3 iron ore → +3 iron p.r. | Weaponsmith, Armorer, Fletcher, Mint (−1 wood −1 gold ore → +250 gold p.r.), Blast furnace (−1 wood −1 ore → +2 iron) |
| **Outpost**: 2 pop; recruitment site | Drill ground (+infantry limit), Stables (+cavalry), Siege works (+siege engines), Monster pens (+monsters), Watchtower (vision 4, deployment bonus), Palisades (+1 tactical adv. defender) |
| **Mage guild**: 2 pop | Library (+spell/mage limit), Herb garden (+healing rate, herbs), Archaeological expedition team (+2 magic items, may find enemy items after battle), Temple (+prestige), Alchemy lab (potions), Sleeping chamber *(T: +healing)* |
| **Academy** (T1–T4) | University (+research points), Cartographers (+1 army vision), Military academy (characters start with "forged" bonus), Engineering school (siege engines −20 % cost) *(Trello ideas, T)* |
| **Tavern** | Inn (+prestige), Mercenary camp (recruit mercenaries, −1 round), Rumor mill (reveals enemy armies within 2 fields), Brewery (+gold) *(T)* |
| **Manufactory** | Light (furniture from wood, sculptures from stone), Heavy (ironware from iron) |
| **Embassy** (no slot; only in another player's territory after "negotiations opened") | Spy network, Trade agreement, Peace treaty, Alliance, Blood pact |
| **Laboratories** (research tier II "Science") | Test lab, Questionable lab, Long-term study lab, Test-subject breeding — research points / random effects *(T)* |
| **Grand building site** | +1 slot in this hex *(T)* |
| **Faction building** | one per faction (see 9.15) |
| **Roads** | per field; built/demolished freely for stone + wood *(T)*; enable cheaper follow-up moves |

Ruin, forest, jungle, quicksand and mountain modifiers apply on top (9.3).

### 9.11 Research (docx images, exact costs)

Research points come from the capital (base 10 p.r. *(T)*), Academy/University, Library, merchants (type C).

**Foundational I** (requires Fortified City)

| Group | Node (cost) |
|---|---|
| Agriculture | A Farm 100 · B Large field 75 · C Orchard 50 · D Mill 50 |
| Administration | E Housing 25 · F Market 75 · G Trade agreement 25 · H Peace treaty 25 |
| Economy | I Mine 100 · J Quarry 25 · K Lumber camp 50 · L Sawmill 50 |
| Construction | M Embassy 50 · N Castle 200 · O Outpost 100 · P Watchtower 25 |

**Foundational II** (requires Castle)

| Group | Node (cost) |
|---|---|
| Metallurgy | A Smithy & tools 300 · B Iron mine 150 · C Rail network 100 · D Mint 300 |
| Architecture | E Great Castle 500 · F Mage guild 150 · G Academy 500 · H Roads 100 |
| Economy II | I Charcoal kiln 100 · J Blast furnace 150 · K Livestock 250 · L Storage yard 100 |
| Science | M Test lab 200 · N Questionable lab 400 · O Long-term study lab 200 · P Test-subject breeding 100 |
| Folk economy | Q Inn 100 · R Tavern 200 · S Rumor mill 200 · T Brewery 150 |
| Military | U Drill ground 150 · V Stables 200 · W Monster pens 200 |

**Foundational III** (requires Great Castle)

| Group | Node (cost) |
|---|---|
| Industry | A Industrial quarter 150 · B Manufactory 500 · C Light manufactory 150 · D Heavy manufactory 200 |
| Science II | E Library 200 · F Archaeological expedition team 400 · G Faction building 500 · H Faction abilities 1000 |
| Military II | I Weaponsmith 250 · J Armorer 250 · K Fletcher 250 · L Siege works 300 |
| High culture | M Grand building site 500 · N Temple 150 · O Blood pact 150 · P Palisades 150 |
| Magic | Q Herb garden 400 · R Alchemy lab 200 · S Sleeping chamber 750 |
| Economy III | T Deep shaft 400 · U Gem mine 500 · V Paper maker 250 |
| Applied sciences (choose **one**) | W Art of War 1200 · X Economic Miracle 1200 · Y Union Power 1200 |

Choosing W / X / Y unlocks the capital branch (Fortress / Residence / Principality Seat).

**Applied** (one branch per player)

| Branch | I (requires) | II (requires) |
|---|---|---|
| Art of War | Military III (Fortress): A Mass-produced weapons 1000 · B Mass-produced armor 1000 · C Mass-produced arrows 1000 · D War Fortress 1500 | Military IV (War Fortress): A Last Will 1000 · B Forced March 1000 · C Iron Supply 500 · D Citadel 2000 |
| Economic Miracle | Economy IV (Residence): A Diversion 1000 · B Royal Interest 1000 · C Emergency Rations 1000 · D Château 1500 | Economy V (Château): A Market Influence 1000 · B Support of the Working Class 1000 · C Heavy Goods 500 · D Royal Palace 2000 |
| Union Power | Administration II (Principality Seat): A Supply Diversion 1000 · B Spy Network 1000 · C Diplomatic Ambition 1000 · D Royal Court 1500 | Administration III (Royal Court): A Ceasefire 1000 · B Spread Rumors 1000 · C Knowledge is Power 500 · D Imperial Residence 2000 |

Research completes at the next round start. *(builder call)*

### 9.12 Abilities (Trello descriptions)

Last Will (a dying mage rolls 2D6; doubles except double 1 → may cast one more spell) · Forced March (15 prestige:
an army — not a unit/horde — moves one extra field once per round) · Iron Supply (buy iron on the market with
research points) · Heavy Goods (buy sale goods with research points) · Knowledge is Power (buy prestige with
research points) · Market Influence (all sell prices +4 gold permanently) · Spread Rumors (bar a faction from the
market for 2 rounds; 50 prestige, cooldown 4) · Ceasefire (a faction may not enter your fields for 3 rounds; 50
prestige, cooldown 8) · Support of the Working Class (resource buildings need 1 worker less, min 1) · Spy Network
(spies spread vision into neighboring realms *(T)*) · Diplomatic Ambition (−1 round build time for diplomatic
buildings) · Emergency Rations (food penalties start 2 rounds later) · Royal Interest *(T: +10 % gold income)* ·
Supply Diversion (troops heal in enemy land as in own) · Diversion (part of gold spent on the market by others
flows to you *(T: 10 %)*). Mass-produced weapons/armor/arrows: supply costs −50 % *(T)*.

### 9.13 Armies, recruitment, units

- **Shapes on the map**: single unit/character = circle; horde (units, no character) = triangle; army (units +
  ≥1 character) = square. Horde vs army is determined automatically.
- **Merge** (pick a field, pick units) takes 1 round; **Split** removes units from a horde/army. Fields where
  merge/split is possible are highlighted green.
- **Recruit** at capital or outposts: map highlights own outposts green (busy = yellow; multiple outposts on one
  field allow parallel recruitment). Recruitment time (*Recruitment* section of docx, confirmed by owner):
  **< 100 gold → 1 round; +1 round per further 100 gold** (350 gold → 4 rounds). Cancel → full refund.
- **Recruit form**: class (Character / Unit). Character: name (unique per player), hero type (free text), type,
  gold price, equipment, skills. Unit: name (unique per player), model count (numbers only), type, gold price,
  equipment, skills. Types: Infantry, Cavalry, Monster, Mage, Siege engine; per-player limits per type from
  buildings (base limits *(T)*). Equipment: merchant items and/or custom (name + description), reusable from
  other characters; skills likewise. Gold = points.
- **No start army** *(owner, 2026-12-10)*: realms begin without forces and recruit their first troops at the
  capital. Realms also start with **400 research points**, and every capital level yields **twice** its listed
  research per round.
- A unit that ended a battle below half strength is unavailable for 2 rounds *(Trello, T)*.
- Defender reinforcement: on an own claimed field all own units within 3 fields (on own claimed fields) join the
  defense; a second attack within 3 rounds widens this to 6 *(Trello, T)*.

### 9.14 Battles

- Created by the round pipeline (9.5), by random events or by the host. Points = gold value of the forces.
- **Attacker/defender**: on a neutral field the side with fewer points defends (tie → random); several hostile
  forces → the smallest defends, all others attack, one winner takes the field. On a claimed field the owner
  defends.
- **Battlefield** by total points: <500: 30″×30″, 2 terrain · 500–750: 30″×44″, 4 · 751–2250: 44″×60″, 8 ·
  >2250: 44″×90″, 12. Plus a suggested **battlefield template** from a host-editable list *(Trello "later")*.
- **Tactical advantage** (net of all modifiers, shown per side): 1 choose table side · 2 choose who deploys first ·
  3 place one small extra terrain piece (not in enemy deployment zone) · >3 one reroll.
- Battle window shows field + terrain, involved players, forces with all per-unit data (injuries, equipment,
  notes, supply bonuses), weather/terrain effects.
- **Result entry**: both sides enter winner/draw and per unit: destroyed / below half / survived, characters fallen
  or wounded. Mismatch → host decides. Host may always enter or correct results.
- **Dice**: every roll (injury tables etc.) has a **Roll** button (server-side dice) and a manual field.
  The host can **lock manual entry** in campaign settings (owner requirement).
- **Fallen character** (D3): 1 unconscious (no effect) · 2 flesh wound · 3 mortal wound. On 2 or 3 roll 2D6:
  2 dead · 3 forged in pain (returns the round after next, +1 experience, max 1) · 4 eye injury (BS −1, 3 rounds) ·
  5 hand injury (WS −1) · 6 foot injury (M −2) · 7 open fracture (S −1) · 8 head injury (I −1) · 9 shock (Ld −1) ·
  10 bleeding (−25 % wounds) · 11 severe bleeding (−50 %) · 12 barely survived (−75 %). Durations 5–12: 3 rounds *(T)*;
  healing rate modifiers and potions apply.
- **Fallen unit** (D6) *(docx gives no table → T)*: 1–2 destroyed · 3–4 survives at half strength, unavailable 2
  rounds · 5–6 regroups at full strength after 1 round.
- **Rewards**: both sides 10 gold per destroyed enemy unit; winner +10 gold and +5 prestige; plunder to winner:
  20 per killed character, 10 per killed unit, 5 per decimated unit; **merchant** for the winner if total points
  ≥ 800 (host-configurable).
- Winning on an enemy-claimed field: winner chooses **Take over** (control set to 0 %, then claim as usual) or
  **Plunder** (buildings on that field destroyed, plunder += 25 % of their build cost) *(Trello idea, T)*.
- Injuries are recorded per character under "Wounds".
- **Neutral camps** (if enabled in map generation): attacking one creates a battle against a neutral force of
  set points *(T)*, played by the host or another player; the winner gets plunder. With inactive host the
  result is rolled automatically.

### 9.15 Factions (neutral names; traits *(T)* from Trello one-liners)

| Faction (EN / DE) | Faction resource | Traits *(T)* |
|---|---|---|
| Chaos 1 | Devotion | food consumed at half rate *(docx)*; prestige +1 per battle |
| Chaos 2 | Fate | mage guild −25 % cost; spend fate for rerolls |
| Chaos 3 | Pestilence | ritual *Spread plague* to a neighbor field; own armies immune |
| Chaos 4 | Skulls | +1 tactical advantage when attacking; skulls from kills |
| Elves 1 / Elfen 1 | Captives | raids produce captives → convertible to population |
| Elves 2 / Elfen 2 | Aether | market prices ±10 % in their favor; +research |
| Elves 3 / Elfen 3 | Verdance | forest/jungle fields count as farms; max claimed fields limited *(T: 12)* |
| Humans 1 / Menschen 1 | Soul energy | recruitment −1 round (min 1), soul energy from battles |
| Humans 2 / Menschen 2 | Steeds | farms +25 %; cavalry recruitment −1 round |
| Humans 3 / Menschen 3 | Trade charters | balanced; market fees −20 % |
| Orcs / Orks | Fury | plunder ×2; production −25 %; ritual *Rally* (all armies +1 move, then exhausted) |
| Rats / Ratten | Tainted stone | population grows every round; food consumption +25 %; random unrest events |
| Beastfolk 1 / Tiermenschen 1 | Geomantic energy | temple cities: temples +prestige; energy per claimed field |
| Undead 1 / Untote 1 | Bones | no food; population via bones; unique building *Black Pyramid* (Mass grave / Tomb of a king); rituals *Raise legion* (revive a destroyed unit), *Endless legions* (revive an army), *Sandstorm* (−2 to hit) *(Trello)* |
| Undead 2 / Untote 2 | Corpses | no food; corpses from battles |
| Dwarfs / Zwerge | Runes | mines/smithies +25 %; growth every 3 rounds; farms −25 % |

Factions are unique per campaign by default (host may allow duplicates).

### 9.16 Edicts (Realm edicts) — two tabs

- **Interventions** (one-off, cooldown, 1 AP *(T)*): Quarantine (infected fields stop producing, infected armies
  can't move, no spread), Distribute medicine (removes disease; prestige cost rising per use), Special taxes
  (+gold, −10 % production 3 rounds), Harvest aid (gold → food), Conscription (instant recruits, −population),
  Send spies (vision on a realm 2 rounds; discovery chance), Propaganda (+prestige), Road building (cheaper roads
  for 3 rounds), plus faction **rituals** (9.15). Costs/cooldowns *(T)*.
- **Decrees** (lasting until revoked, upkeep in prestige p.r. *(T)*): Tax reform (+gold, −prestige), Trade
  promotion (better market prices), Martial law (+tactical advantage at home, −production).
- **Disease**: fields/armies can be infected (plague catastrophes, Chaos 3); infected fields −50 % production;
  spreads to one neighbor with 25 % per round *(T)*.

### 9.17 Diplomacy

Offers between players (host can also create): Non-aggression pact, Trade agreement (send/swap resources,
arrives after 1 round), Peace treaty (no attacks), Alliance (move through each other's fields, shared vision),
Blood pact (shared victory and vision; act as one team). Offers take 1 round to arrive ("the diplomat needs a
round"). Requirements: Trade agreement / Peace treaty / Blood pact research; *advanced diplomacy* toggle enables
embassies, spy network and blood pact. Teams toggle: host assigns teams.

### 9.18 Merchants (appear to the winner of a battle ≥ threshold)

- Type A: up to 4 resources (food, wood, iron ore, iron, gold ore, stone, herbs, charcoal, planks) at half market
  price, each max 10 purchases.
- Type B: host item list (name, cost, probability, description, equippable for). Import/export via a template
  file (CSV/YAML); editable any time; changes apply at round start.
- Type C: 2 offers from prestige / research points at half market price.
- Random type; only the winner may buy; draws and losers get none. Purchases are logged.

### 9.19 Prestige

Max 200. Sources: claimed fields (+1 p.r. per 5 claimed fields *(T)*), buildings (e.g. livestock), won battles (+5).
Uses: claiming (5), capital upgrades, actions (e.g. Forced March), interventions, faction abilities.

### 9.20 Vision (fog of war; can be disabled)

Unit/horde 1 field · army or character 2 · claimed fields 1 · built fields 2 · watchtower 4 · modifiers apply.
Atlas views: **Normal** (players in team colors; claimed = light tint, built = strong tint) · **Diplomatic**
(own fields light green, allied dark green, neutral grey, unexplored black, enemy red) · **Economic** (only own
claimed fields: claimed red, built yellow, fully built green, capital always green).

### 9.21 Quests

Host creates quests: participants, name, story, objective, reward, penalty, time limit (rounds), visibility
(which players / all), *immediately* (else shown at next round start). Empty fields are hidden from players.
Quests auto-fail on timeout; host can correct. **Start missions**: host may offer a set of quests each player
chooses one from at game start *(Trello "later")*.

### 9.22 Communication, calendar, events, logs

- Chats: direct messages per player, *Proclamation* (everyone), *Prayer* (to the host; host answers as host).
  Note shown: diplomacy should go through the Diplomacy tab (delays matter).
- Calendar: proposals (accept / decline / counter-proposal → new proposal to the same invitees; creator
  notified), personal appointments with members (red if someone declined, green if all accepted; deletable by
  host and creator), open battles that can be dragged into the calendar (participants auto-invited).
- Events: everything that happened at the start of this round, limited to what the player can see.
- Logs: Economy (per round income/spend, history chart), Expansion (claims per round), War (battles won/lost),
  Movement, Construction, Merchant purchases, full Event log by round.

### 9.23 Random events and catastrophes

`events.yaml`: random events per round (if enabled) with weighted chance, e.g. bandit raid, good harvest, mine
collapse (deep shaft), traveling merchant, rebellion in a far field, plus catastrophes Earthquake, Sandstorm, Small
plague, Great plague (host can trigger manually) *(T)*. Chance of bad events grows the longer an army stays in
enemy territory *(Trello)*.

### 9.24 Victory conditions

Annihilation (last realm standing) · Domination (X % of fields claimed) · Round limit (highest score: fields,
buildings, prestige, research) · Host-decided (via quests). Eliminated players stay as spectators.

## 10. Offline version

Inside the Android and Windows apps: **Play locally (no server)**.

- **Test mode**: one person is host and all players; a player switcher shows each view; auto-ready, fast-forward
  rounds, random battle results, edit any value. Saves on the device.
- **Pass & Play**: 2–8 players on one device; after each player ends a turn a full-screen hand-over screen
  ("Pass to Player 2") hides the previous view; optional 4-digit PIN per player. Host actions on a host turn.
- No accounts, no e-mail; same engine and mode data.

## 11. Reconciliation docx ↔ Trello (docx wins unless stated)

| Topic | docx | Trello | Used |
|---|---|---|---|
| Recruitment time | "Army system": <200 g = 2 rounds; "Recruitment": <100 g = 1 round, +1/100 g | +1 round per 200 g / per 100 g | **Recruitment section** (owner confirmed) |
| Army population cost | character 1, unit 4 per 10 | character 2, siege 4, unit 5 per 10 | docx |
| Merchant threshold | 800 (host-changeable) | 900 | docx |
| Plains slots | 2 + 1 bonus without extensions | 3 | docx |
| Retreat cost | 1 AP (attacker) | defender free, attacker 1 AP | both agree on attacker; defender free |
| Weather | calm/rain/thunderstorm/sandstorm/arcane storm with % | different effects | docx (+ Trello's one-round warning) |
| Food consumption | not stated | 1 per inhabitant per round | Trello |
| Settlement tiers by count | — | village/town/city slot counts | not used (slots come from terrain) |
| "Fields may not be built player-to-player" | — | unclear note | not used |
| Interventions/decrees | tab text cut off ("two tabs") | 3 categories | 2 tabs; rituals inside Interventions |
| Research | images (authoritative) | older brainstorm tree | images |
| Troop "D6" table | heading only | none | temporary table (9.14) |

## 12. Builder calls already made (owner can override)

App display name stays **War-Forge** (one config value; trademark check recommended before public release) ·
folder `crowns-and-blades` · YAML · SVG map · node:sqlite · Electron for Windows · debug-key fallback for APK ·
research completes at next round start · building/recruiting cost 0 AP · player picks faction at join ·
friends list included · all *(T)* values.

## 13. Left to the builder

Exact visual design within the agreed direction (shown to the owner as clickable drafts before UI work),
component structure, API shapes, DB schema details, animation details, wording of help texts, exact temporary
numbers not listed here.

## 14. Delivery stages (each ends with installable builds via GitHub Actions)

1. **Foundation**: monorepo, CI/release pipeline, engine core (map generation, fields, terrain, rounds, AP,
   movement, control, claiming, seasons, weather), mode loader + all Crowns and Blades YAML files, accounts,
   main menu, wizard, join, Atlas, Overview, local Test mode; server installer + **setup guide PDF** (Hetzner,
   domain, e-mail).
2. **Economy**: population, resources, buildings + extensions, production, research, market, economy views.
3. **Military**: armies, merge/split, recruitment, supply, battles + intermission, dice, injuries, rewards,
   merchants, tactical advantage, battle window.
4. **Realm & host tools**: edicts, disease, diplomacy, quests, chats, calendar, events, logs, host actions,
   catastrophes, notifications, e-mail, inactive host, victory conditions.
5. **Shell & polish**: Field Manual, Command (admin), tutorials, friends, Pass & Play, German translation
   complete, animation polish, sound, performance on phones.

## 15. Testing

- Engine: unit tests for every rule with docx examples (33 models → 12 pop; 350 gold → 4 rounds; season/weather
  AP costs; harvest timing; over-cap order; battle ordering; defender selection; vision ranges; map constraints).
- Mode files: schema validation tests; every shipped file must validate.
- Server: API integration tests on an in-memory database; projection tests (no hidden data leaks).
- Client: component tests for critical flows; Playwright smoke run (login → create campaign → move army → next
  round) in Chrome, phone and desktop viewport, with screenshots.
- CI must be green before a stage is delivered.
