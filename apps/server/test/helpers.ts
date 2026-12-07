import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import type { FastifyInstance } from "fastify";
import { buildApp } from "../src/app.js";
import { defaultConfig, type ServerConfig } from "../src/config.js";
import { openDb, type Db } from "../src/db.js";
import { MemoryMail } from "../src/mail.js";
import { createStubModesService, type ModesService } from "../src/modes-service.js";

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
  const modes = opts.modes ?? createStubModesService();
  const app = await buildApp({ config, db, mail, modes });
  await app.ready();
  return { app, db, mail, config, close: async () => { await app.close(); db.close(); } };
}

export async function register(app: FastifyInstance, email: string, password = "correct horse battery", displayName = email.split("@")[0]!) {
  const res = await app.inject({ method: "POST", url: "/api/v1/auth/register", payload: { email, password, displayName } });
  return { res, body: res.json() as { token: string; user: { id: string; email: string; displayName: string; role: string } } };
}

export const auth = (token: string) => ({ authorization: `Bearer ${token}` });
