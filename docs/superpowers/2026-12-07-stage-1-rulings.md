# Stage 1 — decisions made during implementation

Every decision taken on the owner's behalf while executing the stage-1 plan, in order, each with what it costs if wrong.

## Rulings

- Setup: Ruling: work on branch `stage-1` in the existing clone instead of a separate git worktree — repo is fresh, nothing else checked out — cost if wrong: none.
- - T10→T11 (buildApp deps.modes: ModesService created in T11): Ruling: T10 declares the ModesService interface in modes-service.ts with a stub factory; T11 replaces the stub with the real loader — keeps T10 testable alone — cost if wrong: none.
- Task 1: Ruling: `vitest.config.ts` with `test.projects` instead of `vitest.workspace.ts` — workspace files are deprecated in the installed Vitest 5 — cost if wrong: none.
- Task 1: Ruling: `typecheck` runs `tsc -p` per tsconfig (root now, apps added later) instead of `tsc -b` — packages export TS source, no composite builds needed — cost if wrong: slower typecheck only.
- Task 1: Ruling: harness todos grouped per plan section (6 items) instead of 21 — ledger keeps per-task record — cost if wrong: coarser progress widget.
- Task 3: Ruling: loader also cross-checks weather chances = 100, terrain transform targets and ap.max ≥ ap.perRound (with tests) — owner edits files by hand, early readable errors — cost if wrong: none.
- Task 4: Ruling: prestige and research points have no world-market price (market: null); merchants price them in merchants.yaml (task 5) — spec says prestige is not tradable on the market — cost if wrong: one YAML line.
- Task 5: Ruling: research.yaml generated once from a script (kept out of repo) for exact transcription; owner edits the YAML directly from now on — cost if wrong: none.
- Task 6: Ruling: spawn candidates are passable non-ford, non-seasonal fields, then forced to the allowStart terrain (plains); MAP_TOO_SMALL RuleError when players exceed candidates (extra test) — guarantees a start for every player — cost if wrong: maps where plains are rare get plains patches at starts.
- Task 7: Ruling: `randomSpawn: true` shuffles which player gets which spread-out start instead of placing starts anywhere — keeps fair distances — cost if wrong: hosts wanting fully random starts get spread ones.
- Task 7: Ruling: PlayerView.players.claimed is null for other players (own + host only); ForceView also carries characters/units/movesThisRound for own forces — spec shows field counts only to self/host; UI needs own composition — cost if wrong: none.
- Task 7: Ruling: start forces are named with the English text of rules.yaml — ForceState.name is a string per plan — cost if wrong: German users see "Vanguard" until renaming arrives (stage 3).
- Task 8: Ruling: ENEMY_TERRITORY is only raised for what the actor can see (hidden forces are resolved at round end as blocked moves) — avoids leaking hidden positions through errors — cost if wrong: none.
- Task 8: Ruling: cancelMove recomputes the refund with moveCost at the step's move index instead of storing per-step costs — state is unchanged within a round, so the cost is identical — cost if wrong: a refund mismatch if weather/season could change mid-round (they cannot).
- Task 9: Ruling: a march into a field that holds a foreign force (even one hidden when planned) stops one field short, with an extra test — battles arrive in stage 3 — cost if wrong: none.
- Task 10: Ruling: added tests for input validation, unknown-e-mail reset and /health beyond the brief; reset confirm also ends all sessions of the user — safer after a password change — cost if wrong: users re-login on other devices.
- Task 11: Ruling: GET /campaigns/:id/view gives the host the host view; `?as=player` shows the host's own player view when the host also joined; CampaignDetail gained `myPlayerId` — host may take a player seat (spec §8 lifecycle) — cost if wrong: none.
- Task 11: Ruling: a missing map key is generated server-side from mode defaults; the client wizard sends a key built from step 5 — keeps the server authoritative on seeds — cost if wrong: none.
- Task 11: Ruling: mode logic hooks registered via `modes/logic.ts` imported by the modes service (server) — one place to add future modes — cost if wrong: none.
- Task 12: Ruling: added `src/start.ts` (startServer with `--config`, creates the data folder) because the bundled server ignored `--config` and crashed on a missing data dir — installer passes --config — cost if wrong: none.
- Task 12: Ruling: tsup `removeNodeProtocol: false` so `node:sqlite` survives bundling — cost if wrong: none.
- Task 12: Ruling: campaigns test pins map key MAP-20000-00GS2-HWYAE-G4M88 — random maps made the move test flaky (no plain neighbour) — cost if wrong: none.
- Task 13: Ruling: Tailwind v4 via @tailwindcss/vite (CSS-first, `@import "tailwindcss"` in tokens.css) instead of tailwind.config.ts + postcss.config.js — v4 is current and needs no config files — cost if wrong: none.
- Task 13: Ruling: client has its own tsconfig (DOM lib, react-jsx); root `typecheck` runs both — cost if wrong: none.
- Task 13: Ruling: press feedback (Sci-Fi lock brackets + red zap, Fantasy ink blot) applied globally to buttons/links by ThemeProvider via a `wf-lock` class — the user asked for "blink when clicking", one place covers every screen — cost if wrong: none.
- Task 13: Ruling: settings store also holds `backendKind` ("remote" | "local") — needed to restore the start-screen choice — cost if wrong: none.
- Task 13: Ruling: checkServer adds https:// when the scheme is missing and requires a dotted host/localhost/IP — friendlier server entry on phones — cost if wrong: none.
- Task 14: Ruling: `modeSummary` moved from the server routes to `@warforge/engine` (summary.ts) — server and Test mode need the same wizard data — cost if wrong: none.
- Task 14: Ruling: local campaigns get player ids p1…pN and `playerCount` = number of local players; local records also store `status` and `updatedAt` (archive + sorting) — cost if wrong: none.
- Task 14: Ruling: plain IndexedDB wrapper instead of an extra `idb` dependency — cost if wrong: none.
- Task 15: Ruling: error texts use the existing `errors.unreachable|notWarforge|invalidUrl` keys instead of `start.error.*` — one set of error texts for all screens — cost if wrong: none.
- Task 15: Ruling: Backend gained `confirmReset(token, password)` — the e-mail link needs a screen to set the new password — cost if wrong: none.
- Task 15: Ruling: display name is shown read-only in Settings in stage 1 (no profile-edit API yet); editing comes with profiles in stage 5 — cost if wrong: one more small endpoint later.
- Task 15: Ruling: `APP_VERSION` constant in @warforge/shared used by server /health and client menus — cost if wrong: none.
- Task 15: Ruling: language follows the settings store via a subscription in initI18n (no separate sync component) — cost if wrong: none.
- Task 15: Ruling: "Join campaign" is disabled in Test mode with the badge "Needs a server" — local campaigns cannot be joined from other devices — cost if wrong: none.
- Task 16: Ruling: added `GET /api/v1/campaigns/invite/:code` (InvitePreview: name, mode, taken factions/colors) + `Backend.previewInvite` — the join screen must show taken factions before joining (spec §7) — cost if wrong: none.
- Task 16: Ruling: Test mode wizard puts the Players step last (after Map) — remote and local share steps 1–5 — cost if wrong: none.
- Task 16: Ruling: "Wagon" start is listed but disabled ("later update"); engine only supports castle in stage 1 — cost if wrong: none.
- Task 16: Ruling: invite code input maps I/L→1 and O→0 (Crockford) and inserts the dash automatically — cost if wrong: none.
- Task 17: Ruling: added `GET /api/v1/campaigns/:id/mode` + `Backend.getModeData` — the Atlas needs terrain colours/names and the engine's own move-cost rule for "Move here (n AP)"; the snapshot is game data, members only — cost if wrong: none.
- Task 17: Ruling: `fieldFill` takes an optional 5th parameter `terrainColors` (normal view needs terrain colours); Fantasy draws unexplored land as blank parchment except in the Diplomatic view (black per spec) — cost if wrong: none.
- Task 17: Ruling: move cost in the client is computed by calling the engine's `moveCost` on a minimal state built from the player's view (unknown road = no road) — no duplicated rule logic — cost if wrong: a shown cost can differ from the server's only when the player cannot see a road; the server stays authoritative.
- Task 17: Ruling: Field sheet is an inline card under the map (as in the approved drafts), not a modal — cost if wrong: none.
- Task 17: Ruling: remote host with an own seat gets the same View-as switch (Host / My seat) as Test mode — cost if wrong: none.
- Task 18: Ruling: preload `getModeFiles()` is synchronous (ipcRenderer.sendSync) instead of a Promise — the Test-mode backend loads modes synchronously at start-up; one small read — cost if wrong: none.
- Task 18: Ruling: server registers @fastify/cors (origin reflected, bearer tokens only, no cookies) — the Android app (https://localhost) and Windows app (app://warforge) call the API cross-origin and would otherwise be blocked — cost if wrong: none (test added).
- Task 18: Ruling: Capacitor pinned to 8.6.3 (cli/core/android) — npm resolved cli 8 next to core 9; mixed majors break sync; 8 runs on local Node 22 and CI Node 24 — cost if wrong: a later upgrade to 9.
- Task 18: Ruling: Android `cleartext: true` + `allowMixedContent: true` so a plain-http test server on the LAN works; the guide recommends HTTPS (installer sets up Caddy) — cost if wrong: weaker transport only if the user chooses http.
- Task 18: Ruling: Caddy pinned to 2.10.2 in package-server.sh; app icons/splash drawn for War-Forge (shield + crossed strokes), replacing the Capacitor defaults — cost if wrong: none.
- Task 19: Ruling: CLI gained `configure-mail` (writes the mail block with the yaml library, keeps comments/other keys) and `test-mail` — SMTP passwords with quotes would break a sed-filled YAML; the guide and `warforge configure-mail` use it — cost if wrong: none.
- Task 19: Ruling: CLI flags without a value (e.g. --disable) are switches — cost if wrong: none.
- Task 19: Ruling: Caddy runs as user warforge with CAP_NET_BIND_SERVICE, certificates in /var/lib/warforge/caddy; empty domain → plain http on :80 with the server IP (interactive only; --non-interactive requires WF_DOMAIN) — cost if wrong: none.
- Task 19: Ruling: package contains installer/ (without test-install.sh) plus a top-level `install.sh` shortcut; update.sh backs up, swaps bin/app/installer, keeps modes, rolls back if /health fails — cost if wrong: none.
- Task 19: Ruling: UFW also gets enabled if inactive (after allowing 22/80/443) — Hetzner images ship it inactive; SSH on a non-default port would need a manual rule (noted in the guide) — cost if wrong: a locked-out SSH on custom ports, mitigated by the guide note and the Hetzner console.
- Task 19: Ruling: CI `check` job also runs shellcheck and installer/server/test-install.sh — cost if wrong: none.
- Task 20: Ruling: guide uses the package shortcut `sudo ./warforge-server/install.sh` (same as installer/install.sh) and a `URL=` variable so no command wraps in the PDF — cost if wrong: none.
- Task 20: Ruling: guide states facts checked 7 Dec 2026 via web: CX23 €5.99/month incl. IPv4 excl. VAT, CX line often sold out (fallback CPX22, never Arm/CAX — package is x86); Hetzner blocks outgoing 25/465 → port 587; free tiers Brevo 300/day, Mailjet 6,000/month, Resend 3,000/month — cost if wrong: prices drift; the guide tells the reader to re-check.
- Task 20: Ruling: guide stays English (installation docs English per user); 6 pages A4 — cost if wrong: a German translation later.
- Task 21: Ruling: e2e found the client calling `/auth/me` while the server serves `/me` (every reload logged users out) — fixed in the client with a unit test (remote.test.ts) — cost if wrong: none.
- Task 21: Ruling: e2e uses Playwright `channel: "chrome"` locally and is not part of CI (no browser download in CI) — cost if wrong: e2e regressions are caught only when run locally.
- Task 21: Ruling: campaign view widens to 1080px on screens ≥1100px (bigger map on desktop) — cost if wrong: none.
- Task 21: Ruling: the v0.1.0 tag/release is made after the final whole-branch review (not before), so the first public release includes its fixes — cost if wrong: none.

## Final review

- Final review: self-review (no subagent tool used — user did not ask for subagents)
- Final: fixed expired/rejected session left the app in the logged-in menu (every action failed with "Please log in again") — gate.test.tsx "goes back to the login screen…" RED→GREEN, suite 215/215

## Deferred minors

- update.sh does not re-render systemd units / the warforge command when a new package changes them
- GET /campaigns/invite/:code has no rate limit (40-bit codes, login required)
- WebSocket upgrade requests on other paths are left open instead of being closed
- admin/reset passwords are passed to the CLI as arguments (briefly visible in the process list during install/reset)
- e2e (Playwright) runs locally only, not in CI
