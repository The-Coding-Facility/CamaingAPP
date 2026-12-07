import { join } from "node:path";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDb } from "./db.js";
import { createMailer } from "./mail.js";
import { createModesService } from "./modes-service.js";

const config = loadConfig();
const db = openDb(join(config.paths.data, "warforge.db"));
const app = await buildApp({ config, db, mail: createMailer(config.mail), modes: createModesService(config.paths.modes, { watch: true, onReload: (errs) => { for (const [id, list] of Object.entries(errs)) for (const e of list) console.error(`[modes] ${id}/${e.file}:${e.line ?? "?"} ${e.path} ${e.message}`); } }) });
await app.listen({ host: config.server.host, port: config.server.port });
console.log(`War-Forge server listening on ${config.server.host}:${config.server.port}`);
