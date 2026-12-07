import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { defaultConfig, type ServerConfig } from "../src/config.js";
import { openDb, type Db } from "../src/db.js";
import { MemoryMail } from "../src/mail.js";
import { createModesService, type ModesService } from "../src/modes-service.js";

export const REPO_MODES = join(import.meta.dirname, "..", "..", "..", "modes");

export interface TestApp {
  app: FastifyInstance;
  db: Db;
  mail: MemoryMail;
  config: ServerConfig;
  close(): Promise<void>;
}

export async function makeTestApp(opts: { mailEnabled?: boolean; modes?: ModesService } = {}): Promise<TestApp> {
  const dir = mkdtempSync(join(tmpdir(), "wf-test-"));
  const config = defaultConfig();
  config.server.publicUrl = "https://campaign.example.com";
  config.paths.data = dir;
  config.mail.enabled = opts.mailEnabled ?? true;
  const db = openDb(":memory:");
  const mail = new MemoryMail(config.mail.enabled);
  const modes = opts.modes ?? createModesService(REPO_MODES, { watch: false });
  const app = await buildApp({ config, db, mail, modes });
  await app.ready();
  return { app, db, mail, config, close: async () => { await app.close(); db.close(); modes.close(); } };
}

export async function register(app: FastifyInstance, email: string, password = "correct horse battery", displayName = email.split("@")[0]!) {
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload: { email, password, displayName } });
  return { res, body: res.json() as { token: string; user: { id: string; email: string; displayName: string; role: string } } };
}

export const auth = (token: string) => ({ authorization: `Bearer ${token}` });

export const DEFAULT_SETTINGS = {
  playerCount: 4, apPerRound: 3, maxAp: 6, startingGold: 500, fogOfWar: true, randomEvents: false, visibleBattles: false,
  randomSpawn: false, teams: false, advancedDiplomacy: false, allowDuplicateFactions: false, lockManualDice: false,
  merchantThreshold: 800, campaignTheme: "player", startVariant: "castle", victory: "annihilation", mapKey: "", labels: {},
};

/** Host creates a campaign; returns its id and invite code. */
export async function createCampaign(app: FastifyInstance, token: string, over: Record<string, unknown> = {}) {
  const res = await app.inject({ method: "POST", url: "/api/v1/campaigns", headers: auth(token), payload: { name: "Siege of the Ashen Vale", modeId: "crowns-and-blades", settings: { ...DEFAULT_SETTINGS, ...over } } });
  if (res.statusCode !== 200) throw new Error(res.body);
  const detail = await app.inject({ method: "GET", url: `/api/v1/campaigns/${res.json().id}`, headers: auth(token) });
  return { id: res.json().id as string, inviteCode: detail.json().inviteCode as string };
}

export async function joinCampaign(app: FastifyInstance, token: string, inviteCode: string, factionId: string, color: string) {
  return app.inject({ method: "POST", url: "/api/v1/campaigns/join", headers: auth(token), payload: { inviteCode, factionId, color } });
}
