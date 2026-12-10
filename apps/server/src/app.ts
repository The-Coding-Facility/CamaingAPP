import { existsSync } from "node:fs";
import Fastify, { type FastifyInstance } from "fastify";
import fastifyCors from "@fastify/cors";
import fastifyStatic from "@fastify/static";
import { API_PREFIX, APP_VERSION, type UserDto } from "@warforge/shared";
import { registerAuthRoutes } from "./auth/routes.js";
import { userForToken } from "./auth/sessions.js";
import type { ServerConfig } from "./config.js";
import type { Db } from "./db.js";
import { HttpError } from "./errors.js";
import type { Mailer } from "./mail.js";
import { startReminders } from "./campaigns/reminders.js";
import type { ModesService } from "./modes-service.js";
import { registerCampaignRoutes } from "./campaigns/routes.js";
import { registerContentRoutes } from "./content/routes.js";
import { registerAdminRoutes } from "./admin/routes.js";
import { registerSocialRoutes } from "./social/routes.js";
import { seedContent } from "./content/store.js";
import { Hub } from "./ws.js";

declare module "fastify" {
  interface FastifyRequest {
    user?: UserDto;
  }
}

export interface AppDeps {
  config: ServerConfig;
  db: Db;
  mail: Mailer;
  modes: ModesService;
}

export const VERSION = APP_VERSION;

export async function buildApp(deps: AppDeps): Promise<FastifyInstance> {
  const app = Fastify({ logger: false, trustProxy: true, bodyLimit: 2 * 1024 * 1024 });

  seedContent(deps.db);
  const hub = new Hub(deps.db);
  hub.attach(app.server);
  const stopReminders = startReminders(deps.db, deps.mail);
  app.addHook("onClose", async () => {
    stopReminders();
    hub.close();
  });

  app.addHook("onRequest", async (req) => {
    const header = req.headers.authorization;
    const token = header?.startsWith("Bearer ") ? header.slice(7) : undefined;
    if (token) req.user = userForToken(deps.db, token);
  });

  app.setErrorHandler((err, _req, reply) => {
    if (err instanceof HttpError) return reply.code(err.status).send({ error: { code: err.code, message: err.message, details: err.details } });
    const e = err as { statusCode?: number; message?: string };
    if (e.statusCode && e.statusCode < 500) return reply.code(e.statusCode).send({ error: { code: "BAD_REQUEST", message: e.message ?? "Bad request" } });
    app.log.error(err);
    return reply.code(500).send({ error: { code: "INTERNAL", message: "Something went wrong" } });
  });

  // The Android app (https://localhost) and the Windows app (app://warforge) call the API cross-origin.
  // Auth uses bearer tokens, never cookies, so reflecting the origin is safe.
  await app.register(fastifyCors, { origin: true, methods: ["GET", "POST", "PUT", "PATCH", "DELETE", "OPTIONS"], allowedHeaders: ["content-type", "authorization"], maxAge: 86400 });

  if (existsSync(deps.config.paths.public)) {
    await app.register(fastifyStatic, { root: deps.config.paths.public, wildcard: false });
  }
  app.setNotFoundHandler((req, reply) => {
    const wantsApp = req.method === "GET" && !req.url.startsWith(API_PREFIX) && existsSync(deps.config.paths.public);
    if (wantsApp) return reply.sendFile("index.html");
    return reply.code(404).send({ error: { code: "NOT_FOUND", message: "Not found" } });
  });

  await app.register(
    async (api) => {
      api.get("/health", async () => ({ ok: true, version: VERSION, app: "warforge" }));
      registerAuthRoutes(api, deps);
      registerCampaignRoutes(api, deps, hub);
      registerContentRoutes(api, deps);
      registerAdminRoutes(api, deps);
      registerSocialRoutes(api, deps);
    },
    { prefix: API_PREFIX },
  );
  return app;
}
