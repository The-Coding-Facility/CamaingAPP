# Stage 5 "Shell & polish" Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Ship v0.5.0: Field Manual, Command (admin), feedback, announcements, friends and invitations,
per-page tutorials, Pass & Play, sound, battle mode (screen stays on), animation polish, faster phone loading and
complete German texts.

**Architecture:** Server-side content (handbook, roadmap, update notes, tutorials, announcements) lives in one
`content` table keyed by kind and id plus a `settings` key/value table; the defaults ship in `@warforge/shared`
so a new server is seeded with them and Test mode shows them offline. Admin, feedback and social endpoints are
new route modules. The client gets new screens (Field Manual, Command), small overlays (tutorial card,
hand-over screen, round banner) and a WebAudio sound module; heavy screens and the offline mode data load lazily.

**Tech Stack:** TypeScript strict ESM, zod, Vitest, Fastify 5 + node:sqlite, React 19 + Vite + Tailwind v4,
motion, i18next, TanStack Query, Playwright.

**Spec:** `docs/superpowers/specs/2026-12-07-campaign-app-design.md` (§2 goal 7, §5.3, §5.4 settings panel, §7, §10, §14.5)

## Global Constraints

- Display name only via the existing constant (War-Forge); neutral names only, no protected terms.
- Code, identifiers, data and docs in English; every UI text in `en.json` and `de.json`; content defaults carry
  `{ en, de }`.
- Admin endpoints answer 403 `ADMIN_ONLY` for non-admins; banned users cannot log in and lose their sessions.
- Never store a Pass & Play PIN in plain text (SHA-256 hex on the device).
- Sound only after a user gesture and only with the sound setting on; reduced motion skips the new animations.
- Existing behaviour stays: all earlier tests and e2e specs keep passing.

## Review Focus

1. A normal user must not reach any `/admin/*` endpoint, nor see admins-only announcements.
2. Pass & Play must never show a player's view to the next player before the hand-over is confirmed (and the PIN
   entered when one is set), also after a reload.
3. A banned user's existing sessions stop working at once.
4. Inviting someone must not reveal other users' e-mail addresses; adding a friend by a name several users share
   asks for the e-mail instead of picking one.
5. Lazy loading must not break the offline Test mode or the Android/Windows apps (relative asset paths).

---

### Task 1: Content defaults and the content API

**Files:**
- Create: `packages/shared/src/content.ts` (types + zod schemas), `packages/shared/src/content-defaults.ts`
- Modify: `packages/shared/src/index.ts`, `apps/server/src/migrations.ts`, create `apps/server/src/content/routes.ts`,
  `apps/server/src/content/store.ts`, modify `apps/server/src/app.ts`, `apps/server/src/auth/routes.ts`
- Test: `packages/shared/test/content.test.ts`, `apps/server/test/content.test.ts`

**Interfaces:**
- Produces: `Text2 = { en: string; de: string }`;
  `ManualEntry = { id; question: Text2; answer: Text2; tags: string[]; order: number }`,
  `RoadmapItem = { id; title: Text2; text: Text2; status: "idea"|"planned"|"progress"|"done"; target: string; order: number }`,
  `UpdateNote = { id; version: string; date: string /*YYYY-MM-DD*/; text: Text2 }`,
  `Tutorial = { id /* page key */; title: Text2; text: Text2 }`,
  `Announcement = { id; text: Text2; audience: "all"|"admins"; active: boolean; createdAt: string }`,
  `ContentKind = "handbook"|"roadmap"|"notes"|"tutorials"|"announcements"`, schemas `CONTENT_SCHEMAS[kind]`,
  `ContentDto = { handbook; roadmap; notes; tutorials; announcements /* active, for the viewer */; versionText: string | null }`,
  `DEFAULT_CONTENT: Pick<ContentDto, "handbook"|"roadmap"|"notes"|"tutorials">` (≥ 12 handbook entries, roadmap
  items, notes for 0.1.0–0.5.0, a tutorial for every page key in `TUTORIAL_PAGES`).
- `TUTORIAL_PAGES = ["menu", "campaigns", "wizard", "join", "manual", "overview", "atlas", "armies", "economy", "research", "market", "edicts", "diplomacy", "messages", "calendar", "quests", "events", "logs", "players", "settings"]`.
- Server: migration creates `content (kind, id, json, PRIMARY KEY(kind,id))` and `settings (key PRIMARY KEY, value)`;
  `seedContent(db)` inserts `DEFAULT_CONTENT` once (settings key `content_seeded`). Routes:
  `GET /content` (public; announcements: active and audience `all`, plus `admins` for admins),
  `PUT /admin/content/:kind/:id` (body validated by the kind's schema; id in body must equal the path),
  `DELETE /admin/content/:kind/:id`. Register answers `{ ...auth, welcome: Text2 | null }` (settings key `welcome`).

- [ ] **Step 1: Write failing tests** — shared: every default parses with its schema, ids are unique per kind,
  each `TUTORIAL_PAGES` entry has a tutorial, both languages are non-empty; server: a fresh server's `GET /content`
  holds the defaults; an admin `PUT` changes a handbook entry, `DELETE` removes it, a user gets 403 `ADMIN_ONLY`;
  an announcement with audience `admins` reaches only admins and an inactive one nobody; a second start does not
  seed again (an admin deletion stays deleted).
- [ ] **Step 2: Run** `npx vitest run packages/shared/test/content.test.ts apps/server/test/content.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: field manual content, announcements and the content API`.

### Task 2: Admin and feedback API

**Files:**
- Create: `apps/server/src/admin/routes.ts`, `apps/server/src/feedback/routes.ts`; Modify: `migrations.ts`, `app.ts`,
  `campaigns/routes.ts` (admin may view), `packages/shared/src/api.ts`
- Test: `apps/server/test/admin.test.ts`

**Interfaces:**
- Migration: `feedback (id, user_id, kind 'bug'|'idea', text, page, created_at, done INTEGER)`.
- `POST /feedback { kind, text (1–2000), page? }` (any logged-in user).
- `GET /admin/users` → `{ id, email, displayName, role, banned, createdAt, campaigns }[]`;
  `POST /admin/users/:id/ban`, `/unban`, `/kick` (kick and ban delete the user's sessions; an admin cannot ban
  himself: `SELF`).
- `GET /admin/campaigns` → `CampaignSummary & { hostName }[]` for all campaigns; `POST /admin/campaigns/:id/archive`,
  `DELETE /admin/campaigns/:id`. Admins may `GET /campaigns/:id` and `/view` of any campaign (host view, read-only).
- `GET /admin/feedback`, `POST /admin/feedback/:id/done { done: boolean }`, `DELETE /admin/feedback/:id`.
- `GET /admin/settings` → `{ versionText, welcome, modeWip: Record<modeId, boolean> }`; `PUT /admin/settings` (partial).
- `GET /admin/modes` → `{ id, name, wip, errors: ModeError[] }[]` (from the modes service); `GET /modes` adds `wip`.

- [ ] **Step 1: Write failing tests** — a user gets 403 on every `/admin/*` route; the admin lists users, bans one
  (their token stops working, login answers `BANNED`), unbans, kicks (old token invalid, login works); feedback
  posted by a user appears for the admin, can be marked done and deleted; the admin lists every campaign, archives
  and deletes one and can open another's view; version text set by the admin appears in `GET /content`; a mode
  marked WIP shows `wip: true` in `GET /modes`; mode errors are listed.
- [ ] **Step 2: Run** `npx vitest run apps/server/test/admin.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: admin and feedback API`.

### Task 3: Friends and campaign invitations API

**Files:**
- Create: `apps/server/src/social/routes.ts`; Modify: `migrations.ts`, `app.ts`, `campaigns/routes.ts` (join clears
  invitations), `packages/shared/src/api.ts`
- Test: `apps/server/test/social.test.ts`

**Interfaces:**
- Migration: `friends (user_id, friend_id, created_at, PK)`, `invitations (id, campaign_id, from_user_id, to_user_id, created_at, UNIQUE(campaign_id,to_user_id))`.
- `GET /friends` → `{ id, displayName }[]`; `POST /friends { name?: string; email?: string }` — by display name
  (case-insensitive); several matches → 409 `AMBIGUOUS_NAME` (then by e-mail); none → 404 `NO_SUCH_USER`; self →
  `SELF`. `DELETE /friends/:id`.
- `POST /campaigns/:id/invite { userId }` — host only, friend only (`NOT_A_FRIEND`), campaign in setup with a free
  seat (`CAMPAIGN_FULL`, `NOT_IN_SETUP`), not a member already (`ALREADY_MEMBER`).
- `GET /invitations` → `{ id, campaignId, campaignName, hostName, inviteCode, createdAt }[]`; `DELETE /invitations/:id`
  (recipient only). Joining a campaign removes the user's invitations to it. Answers never contain e-mail addresses.

- [ ] **Step 1: Write failing tests** — add a friend by name, ambiguous name asks for the e-mail, adding by e-mail
  works, unknown name 404; the host invites a friend; the friend sees the invitation (with invite code, without any
  e-mail), joins with it and the invitation is gone; inviting a non-friend fails; the recipient dismisses an
  invitation; another user cannot dismiss it.
- [ ] **Step 2: Run** `npx vitest run apps/server/test/social.test.ts` — Expected: FAIL.
- [ ] **Step 3: Implement.**
- [ ] **Step 4: Run** `npm run check` — Expected: all green.
- [ ] **Step 5: Commit** `feat: friends and campaign invitations API`.

### Task 4: Client backend for content, admin, feedback and social

**Files:**
- Modify: `apps/client/src/backend/{types,remote,local}.ts`, `apps/client/test/render.tsx`
- Test: `apps/client/test/local.test.ts` (extend), `apps/client/test/remote.test.ts` (extend or create)

**Interfaces:**
- `Backend += getContent(): Promise<ContentDto>; sendFeedback(input): Promise<void>; friends(): Promise<Friend[]>;
  addFriend(by): Promise<Friend>; removeFriend(id); invitations(): Promise<Invitation[]>; dismissInvitation(id);
  inviteFriend(campaignId, userId); admin: AdminApi | null` where `AdminApi` mirrors Task 2 (`users`, `ban`, `unban`,
  `kick`, `campaigns`, `archiveCampaign`, `deleteCampaign`, `feedback`, `setFeedbackDone`, `deleteFeedback`,
  `settings`, `saveSettings`, `modes`, `saveContent(kind, item)`, `deleteContent(kind, id)`).
- Local backend: `getContent` returns `DEFAULT_CONTENT` (no announcements, `versionText: null`); social and feedback
  throw `ApiError(400, "SERVER_ONLY")`; `admin` is null.

- [ ] **Step 1: Write failing tests** — local `getContent()` holds the default handbook; local `sendFeedback` rejects
  `SERVER_ONLY`; remote calls hit the right paths (fetch mock): `GET /content`, `POST /friends`, `PUT /admin/content/handbook/x`.
- [ ] **Step 2–5:** run (FAIL), implement, `npm run check`, commit `feat: client backend for content, admin and friends`.

### Task 5: Field Manual screen

**Files:** Create `apps/client/src/screens/FieldManual.tsx`; Modify `App.tsx` (route `/manual`), `MainMenu.tsx`
(entry enabled), i18n. Test: `apps/client/test/field-manual.test.tsx`

**Interfaces:** Three tabs: *Handbook* (search box filters question and answer in the current language, entries
open/close), *Roadmap* (pin board with columns Idea · Planned · In progress · Done and a timeline grouped by
`target`), *Update notes* (newest first).

- [ ] **Step 1: Write failing tests** — the menu entry opens the manual; searching "harvest" shows only matching
  entries; the roadmap shows a "Done" column; update notes list 0.5.0 first; German texts when the language is German.
- [ ] **Step 2–5:** run (FAIL), implement, check, commit `feat: field manual`.

### Task 6: Command (admin) screen

**Files:** Create `apps/client/src/screens/Command/{index,Users,Campaigns,Feedback,Manual,Administration}.tsx`;
Modify `App.tsx` (route `/command`, admins only), `MainMenu.tsx`, i18n. Test: `apps/client/test/command.test.tsx`

**Interfaces:** Tabs *Users* (search, ban/unban/kick with confirm), *Campaigns* (open/archive/delete), *Ideas & bugs*
(filter open/done, done, delete), *Field Manual* (edit/add/delete handbook entries, roadmap items, update notes,
tutorials per page — both languages), *Administration* (version text, welcome message, announcements with audience
and on/off, mode WIP switches, mode validation errors).

- [ ] **Step 1: Write failing tests** — a non-admin is sent back to the menu; banning a user calls `admin.ban` after
  confirming; marking feedback done; saving a handbook entry sends both languages; saving the welcome message;
  a mode with errors lists them with file and line.
- [ ] **Step 2–5:** run (FAIL), implement, check, commit `feat: command screen for admins`.

### Task 7: Menu, feedback, announcements, invitations, friends, welcome

**Files:** Create `apps/client/src/components/FeedbackSheet.tsx`, `apps/client/src/components/SocialPanel.tsx`;
Modify `MainMenu.tsx`, `SettingsSheet.tsx` (tabs General · Social), `RegisterScreen.tsx`, `CreateWizard` (WIP badge),
`PlayersTab.tsx` (invite a friend while in setup), i18n. Test: `apps/client/test/shell.test.tsx`

**Interfaces:** Feedback button bottom-right (bug / idea + text, server only); announcements as dismissible banners
on the menu (dismissed ids stored on the device); version text under the title (admin text, else the app version);
invitations card ("Anna invites you to …" → Join with the code, Dismiss); Social tab: friends list, add by name
(e-mail field appears on `AMBIGUOUS_NAME`), remove; host's Players tab in setup: "Invite a friend"; welcome message
shown once after registering; a WIP mode shows "work in progress" in the wizard.

- [ ] **Step 1: Write failing tests** — feedback sends `{ kind: "idea", text, page: "menu" }`; an announcement shows
  and stays hidden after dismissing; the version text replaces the version number; an invitation's Join opens
  `/join` with the code filled in; adding a friend by an ambiguous name shows the e-mail field; the welcome message
  appears after registering.
- [ ] **Step 2–5:** run (FAIL), implement, check, commit `feat: feedback, announcements, invitations and friends in the app`.

### Task 8: Tutorials

**Files:** Create `apps/client/src/components/Tutorial.tsx`, `apps/client/src/state/tutorials.ts`; Modify the pages
in `TUTORIAL_PAGES` (menu, campaigns, wizard, join, manual, every campaign tab), i18n. Test: `apps/client/test/tutorials.test.tsx`

**Interfaces:** `useTutorial(page)` + `<TutorialCard page>`: setting *normal* shows each page's card once
(seen pages stored on the device), *always* every visit, *off* never; content from `getContent().tutorials`
(server override or default) in the current language; "Got it" closes; a "?" button in the header reopens it.

- [ ] **Step 1: Write failing tests** — normal: shown on the first visit, not on the second; always: shown again;
  off: never; "?" reopens it; German text with German language.
- [ ] **Step 2–5:** run (FAIL), implement, check, commit `feat: per-page tutorials`.

### Task 9: Pass & Play

**Files:** Create `apps/client/src/campaign/HandOver.tsx`, `apps/client/src/campaign/seat.ts`; Modify
`backend/{types,local,local-db}.ts`, `CreateWizard` (play style + PINs), `CampaignScreen.tsx`, i18n.
Test: `apps/client/test/pass-and-play.test.tsx`, `apps/client/test/local.test.ts`

**Interfaces:** `LocalPlayerInput += pin?: string` (4 digits); `CreateCampaignInput += passAndPlay?: boolean`;
`CampaignDetail += passAndPlay?: boolean; pinPlayers?: string[]`; `Backend.checkPin?(id, playerId, pin): Promise<boolean>`.
`seatOf(hostView): string` = first non-eliminated player (in seat order) who is not ready, else `"host"`.
The screen shows only the seat's view; a full-screen hand-over ("Pass the device to Brand" / "I am Brand", PIN
when set; wrong PIN → message) appears whenever the seat changes and after a reload; the player switcher is hidden.

- [ ] **Step 1: Write failing tests** — local: PINs are stored hashed, `checkPin` accepts the right PIN only;
  screen: Anna's turn shows only after "I am Anna"; Ready hands over to Brand (hand-over covers Anna's view);
  Brand's PIN is asked; after all are ready the host's turn shows "Next round"; the wizard sends `passAndPlay` and PINs.
- [ ] **Step 2–5:** run (FAIL), implement, check, commit `feat: pass and play`.

### Task 10: Sound, battle mode and animation polish

**Files:** Create `apps/client/src/sound/sound.ts`, `apps/client/src/state/wake-lock.ts`,
`apps/client/src/campaign/RoundBanner.tsx`, `apps/client/src/components/AnimatedNumber.tsx`; Modify `ThemeProvider.tsx`,
`CampaignScreen.tsx`, `StatusStrip.tsx`, `BattleWindow.tsx`, `NotificationBell.tsx`.
Test: `apps/client/test/sound.test.ts`, `apps/client/test/polish.test.tsx`

**Interfaces:** `playSound(name: "tap"|"ready"|"round"|"battle"|"dice"|"notify"|"error")` — WebAudio synthesis, no
files; silent when the setting is off or no AudioContext exists; the round sound differs per theme.
`useWakeLock(on)` requests `navigator.wakeLock.request("screen")` while battle mode is on and the page is visible,
re-requests after `visibilitychange`, releases when off. `RoundBanner` shows "Round N · Season" for ~1.6 s when the
round grows (book page / scan line), skipped with reduced motion. `AnimatedNumber` counts resource values up/down.
Dice in the battle window roll briefly before showing the value.

- [ ] **Step 1: Write failing tests** — sound: with the setting off no oscillator starts; on, `dice` starts several;
  wake lock requested when on, released when off, re-requested on visibility; the round banner appears when the
  round changes and not with reduced motion; `AnimatedNumber` ends at the new value.
- [ ] **Step 2–5:** run (FAIL), implement, check, commit `feat: sound, battle mode and animation polish`.

### Task 11: Phone performance and complete German

**Files:** Modify `App.tsx` (lazy routes), `backend/active.ts` or `App.tsx` (lazy offline modes), `map/HexMap.tsx`
(memoised geometry), create `apps/client/scripts/check-size.mjs`, `package.json` script `size`, `.github/workflows/build.yml`
(size step), i18n fixes. Test: `apps/client/test/i18n.test.ts` (extend), `apps/client/test/map-perf.test.tsx`

**Interfaces:** Campaign screen, wizard, Field Manual, Command and the bundled mode files load on demand; the entry
chunk stays under **500 kB** (script fails the build otherwise). No literal user-visible `aria-label`, `title`, `alt`
or `placeholder` text in the client except format examples (`XXXX-XXXX`, `MAP-…`, numbers). HexMap reuses hex
geometry and does not re-render on unrelated state.

- [ ] **Step 1: Write failing tests** — i18n: the literal-text scan finds nothing; the shipped mode has German for
  every text; map: re-rendering the campaign screen with an unchanged view does not rebuild the hex paths
  (render counter).
- [ ] **Step 2–5:** run (FAIL), implement, check, `npm run build -w apps/client && npm run size -w apps/client`
  (Expected: entry < 500 kB), commit `perf: lazy screens, smaller first load, map memo; complete German`.

### Task 12: End-to-end, version 0.5.0 and preview

- [ ] e2e `e2e/shell.spec.ts`: Test mode — Field Manual search, tutorial card shown once, Pass & Play round with a PIN
  and the hand-over screen (both themes, phone); remote — admin sees feedback from a user and bans him.
- [ ] `npm run build -w apps/client && npm run e2e` — all pass.
- [ ] Version 0.5.0 everywhere, README, update note 0.5.0 in the defaults, rulings document, push, CI green, merge
  decision, republish the Test preview (same slug) as "v0.5.0 Shell".
