# Stage 5 (v0.5.0 "Shell & polish") — rulings and deferred points

Plan: `docs/superpowers/plans/2026-12-10-stage-5-shell.md`. Spec §14 stage 5: Field Manual, Command (admin), tutorials,
friends, Pass & Play, complete German, animation polish, sound, performance on phones.

## Rulings

- Ruling: no plan review stop — the owner asked to build the next version right away (as for stages 2–4) — cost if wrong: a different stage-5 scope.
- Ruling: one content table (kind, id, json) and a settings table instead of separate tables per content kind — cost if wrong: none for users; schema style only.
- Ruling: friends are a personal contact list (no friend requests); invitations only to campaigns the inviter hosts and that are still in setup — cost if wrong: the owner wanted mutual friendship.
- Task 1: Ruling: a typecheck failure in a test helper was committed by mistake and fixed in the next commit — cost if wrong: none.
- Task 2: Ruling: admins open any campaign read-only with the host's view; feedback shows the sender's display name, never the e-mail — cost if wrong: admins cannot act inside others' campaigns.
- Task 7: Ruling: the wizard's WIP badge already existed; the feedback button sits bottom-right next to the language switch on the main menu — cost if wrong: players cannot report from inside a campaign.
- Task 8: Ruling: a tip counts as seen as soon as it is shown; the "?" button opens it in every setting, also "off" — cost if wrong: a player who leaves a page without reading misses the tip until pressing "?".
- Task 9: Ruling: an ended campaign belongs to the host seat (no hand-over after the end) — cost if wrong: players cannot browse their own view of a finished Pass & Play campaign.
- Task 9: Ruling: during the hand-over the campaign screen shows nothing but the hand-over (no tabs, no header) — cost if wrong: none expected.
- Task 9: Ruling: PINs are salted with campaign and player id and hashed with SHA-256; a 4-digit PIN is a table-side lock, not a security boundary — cost if wrong: someone with the device's storage can try all 10,000 PINs.
- Task 10: Ruling: every button press plays a very quiet tap when sound is on; dice results that arrive while the battle window is open tumble for 0.7 s, older results show at once — cost if wrong: players find the tap annoying and switch sound off.
- Task 11: Ruling: the shipped mode already had German for every text; the new test stays as a guard — cost if wrong: none.
- Task 11: Ruling: to keep the first download under 500 kB the texts are split into core (first screen) and game parts per language, German loads on demand, the Test-mode engine and mode files load on first use, `@warforge/shared` is marked side-effect free and the animation engine loads after the first paint; a test follows `main.tsx`'s static imports and fails if the first screen uses a game text. Entry: 1,203 kB → 448 kB — cost if wrong: a game text on an early screen would flash its key until the game texts arrive (the guard test prevents it).
- Task 11: Ruling: settings and feedback sheets stay in the first download (lazy loading them was unreliable in the test environment) — 8 kB — cost if wrong: none.
- Task 11: Ruling: the size check runs in the CI check job (build + `npm run size -w apps/client`) — cost if wrong: one more client build per push.
- Task 12: Ruling: the local and remote end-to-end tests use a fixed map key (a random map sometimes has no 1-AP field next to the capital — an old flake) — cost if wrong: none (test only).
- Task 12: Ruling: end-to-end round checks take the first "Round N ·" text, since the new round banner shows it too — cost if wrong: none (test only).

## Fixed in the final review

- Final review: self-review (no separate reviewer was asked for).
- Fixed: with screens loading on demand, a browser in Test mode could not open a campaign after the connection dropped. The game screens and texts are now fetched in the background once the first screen is up (`prefetch.test.ts`, RED→GREEN, suite 531/531).

## Deferred minors

- AnimatedNumber jumps to the old target when a value changes again mid-count.
- Default Field Manual content is seeded once per server; new default notes or tips of later versions need a merge step (next release).
- No rate limit on feedback messages (2,000 characters each).
- The roadmap editor requires a target text; the feedback button sits on the main menu only.

## Still open from earlier stages

- Tags (`v0.x.0`) must be created on GitHub by the owner (the session's push of tags is refused).
- Food balance (harvest vs. consumption) still needs the owner's numbers.
