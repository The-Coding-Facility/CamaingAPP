/** Ordered schema migrations. Never edit an applied entry; append new ones. */
export const MIGRATIONS: string[] = [
  `CREATE TABLE users (
     id TEXT PRIMARY KEY,
     email TEXT NOT NULL UNIQUE,
     password_hash TEXT NOT NULL,
     display_name TEXT NOT NULL,
     role TEXT NOT NULL DEFAULT 'user',
     banned INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL
   );
   CREATE TABLE sessions (
     token_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     expires_at TEXT NOT NULL
   );
   CREATE TABLE password_resets (
     token_hash TEXT PRIMARY KEY,
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     expires_at TEXT NOT NULL
   );`,
];
MIGRATIONS.push(
  `CREATE TABLE campaigns (
     id TEXT PRIMARY KEY,
     name TEXT NOT NULL,
     mode_id TEXT NOT NULL,
     host_user_id TEXT NOT NULL REFERENCES users(id),
     status TEXT NOT NULL DEFAULT 'setup',
     invite_code TEXT NOT NULL UNIQUE,
     settings_json TEXT NOT NULL,
     mode_snapshot_json TEXT NOT NULL,
     state_json TEXT,
     round INTEGER NOT NULL DEFAULT 0,
     created_at TEXT NOT NULL,
     updated_at TEXT NOT NULL
   );
   CREATE TABLE memberships (
     campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
     user_id TEXT NOT NULL REFERENCES users(id),
     player_id TEXT NOT NULL,
     faction_id TEXT NOT NULL,
     color TEXT NOT NULL,
     joined_at TEXT NOT NULL,
     PRIMARY KEY (campaign_id, user_id)
   );
   CREATE TABLE round_snapshots (
     campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
     round INTEGER NOT NULL,
     state_json TEXT NOT NULL,
     created_at TEXT NOT NULL,
     PRIMARY KEY (campaign_id, round)
   );`,
);
// v0.4: e-mail notifications per member and sent appointment reminders.
MIGRATIONS.push(
  `ALTER TABLE memberships ADD COLUMN email_notifications INTEGER NOT NULL DEFAULT 0;
   CREATE TABLE reminders_sent (
     campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
     appointment_id TEXT NOT NULL,
     PRIMARY KEY (campaign_id, appointment_id)
   );`,
);
// v0.5: Field Manual content, announcements, tutorials and server settings.
MIGRATIONS.push(
  `CREATE TABLE content (
     kind TEXT NOT NULL,
     id TEXT NOT NULL,
     json TEXT NOT NULL,
     PRIMARY KEY (kind, id)
   );
   CREATE TABLE settings (
     key TEXT PRIMARY KEY,
     value TEXT NOT NULL
   );`,
);
// v0.5: ideas and bug reports.
MIGRATIONS.push(
  `CREATE TABLE feedback (
     id TEXT PRIMARY KEY,
     user_id TEXT REFERENCES users(id) ON DELETE SET NULL,
     kind TEXT NOT NULL,
     text TEXT NOT NULL,
     page TEXT,
     created_at TEXT NOT NULL,
     done INTEGER NOT NULL DEFAULT 0
   );`,
);
// v0.5: friends and campaign invitations.
MIGRATIONS.push(
  `CREATE TABLE friends (
     user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     friend_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     created_at TEXT NOT NULL,
     PRIMARY KEY (user_id, friend_id)
   );
   CREATE TABLE invitations (
     id TEXT PRIMARY KEY,
     campaign_id TEXT NOT NULL REFERENCES campaigns(id) ON DELETE CASCADE,
     from_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     to_user_id TEXT NOT NULL REFERENCES users(id) ON DELETE CASCADE,
     created_at TEXT NOT NULL,
     UNIQUE (campaign_id, to_user_id)
   );`,
);
