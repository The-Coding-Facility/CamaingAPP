import { mkdirSync } from "node:fs";
import { join } from "node:path";
import type { AddressInfo } from "node:net";
import { buildApp } from "./app.js";
import { loadConfig } from "./config.js";
import { openDb } from "./db.js";
import { createMailer } from "./mail.js";
import { createModesService } from "./modes-service.js";

/** Starts the server. `argv` may contain `--config <file>`; otherwise $WARFORGE_CONFIG or /etc/warforge/config.yaml. */
export async function startServer(argv: string[] = process.argv.slice(2)): Promise<{ port: number; close: () => Promise<void> }> {
  const i = argv.indexOf("--config");
  const config = loadConfig(i >= 0 ? argv[i + 1] : undefined);
  mkdirSync(config.paths.data, { recursive: true });
  const db = openDb(join(config.paths.data, "warforge.db"));
  const modes = createModesService(config.paths.modes, {
    watch: true,
    onReload: (errs) => {
      for (const [id, list] of Object.entries(errs))
        for (const e of list) console.error(`[modes] ${id}/${e.file}:${e.line ?? "?"} ${e.path} ${e.message}`);
    },
  });
  const app = await buildApp({ config, db, mail: createMailer(config.mail), modes });
  await app.listen({ host: config.server.host, port: config.server.port });
  const port = (app.server.address() as AddressInfo).port;
  return {
    port,
    close: async () => {
      await app.close();
      modes.close();
      db.close();
    },
  };
}
