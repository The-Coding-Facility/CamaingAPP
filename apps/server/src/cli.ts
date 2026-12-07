import { existsSync, mkdirSync, readFileSync, readdirSync, statSync } from "node:fs";
import { dirname, join } from "node:path";
import { loadMode } from "@warforge/modes";
import { VERSION } from "./app.js";
import { hashPassword } from "./auth/passwords.js";
import { newId } from "./auth/sessions.js";
import { loadConfig } from "./config.js";
import { openDb } from "./db.js";

export interface CliIo {
  log(line: string): void;
  error(line: string): void;
}

function flags(args: string[]): { positional: string[]; opts: Record<string, string> } {
  const positional: string[] = [];
  const opts: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a.startsWith("--")) opts[a.slice(2)] = args[++i] ?? "";
    else positional.push(a);
  }
  return { positional, opts };
}

const USAGE = `warforge-cli <command>
  version
  create-admin --email <e-mail> --password <password> --name <display name>
  reset-password <e-mail> --password <new password>
  validate-modes [modes folder]
  backup <target file>
Common option: --config <config.yaml>`;

/** Entry point of the server CLI. Returns the process exit code. */
export async function runCli(argv: string[], io: CliIo = console): Promise<number> {
  const [command, ...rest] = argv;
  const { positional, opts } = flags(rest);
  const config = () => loadConfig(opts.config);
  const db = () => {
    const cfg = config();
    mkdirSync(cfg.paths.data, { recursive: true });
    return openDb(join(cfg.paths.data, "warforge.db"));
  };

  switch (command) {
    case "version":
      io.log(VERSION);
      return 0;

    case "create-admin": {
      const { email, password, name } = opts;
      if (!email || !password || password.length < 8 || !name) {
        io.error("create-admin needs --email, --password (8+ characters) and --name");
        return 2;
      }
      const d = db();
      const lower = email.trim().toLowerCase();
      const hash = await hashPassword(password);
      const existing = d.get<{ id: string }>("SELECT id FROM users WHERE email = ?", lower);
      if (existing) d.run("UPDATE users SET role = 'admin', password_hash = ?, display_name = ? WHERE id = ?", hash, name, existing.id);
      else d.run("INSERT INTO users (id, email, password_hash, display_name, role, created_at) VALUES (?, ?, ?, ?, 'admin', ?)", newId(), lower, hash, name, new Date().toISOString());
      d.close();
      io.log(`Admin ${lower} is ready.`);
      return 0;
    }

    case "reset-password": {
      const email = positional[0]?.trim().toLowerCase();
      if (!email || !opts.password || opts.password.length < 8) {
        io.error("reset-password needs an e-mail and --password (8+ characters)");
        return 2;
      }
      const d = db();
      const user = d.get<{ id: string }>("SELECT id FROM users WHERE email = ?", email);
      if (!user) {
        d.close();
        io.error(`No account with e-mail ${email}`);
        return 1;
      }
      d.run("UPDATE users SET password_hash = ? WHERE id = ?", await hashPassword(opts.password), user.id);
      d.run("DELETE FROM sessions WHERE user_id = ?", user.id);
      d.close();
      io.log(`Password of ${email} was changed.`);
      return 0;
    }

    case "validate-modes": {
      const dir = positional[0] ?? config().paths.modes;
      if (!existsSync(dir)) {
        io.error(`Modes folder not found: ${dir}`);
        return 1;
      }
      let failed = false;
      for (const name of readdirSync(dir).sort()) {
        const folder = join(dir, name);
        if (!statSync(folder).isDirectory() || !existsSync(join(folder, "mode.yaml"))) continue;
        const files = Object.fromEntries(readdirSync(folder).filter((f) => f.endsWith(".yaml")).map((f) => [f, readFileSync(join(folder, f), "utf8")]));
        const res = loadMode(files);
        if (res.ok) io.log(`OK   ${name}`);
        else {
          failed = true;
          io.log(`FAIL ${name}`);
          for (const e of res.errors) io.log(`  ${name}/${e.file}:${e.line ?? "?"}  ${e.path || "-"}  ${e.message}`);
        }
      }
      return failed ? 1 : 0;
    }

    case "backup": {
      const target = positional[0];
      if (!target) {
        io.error("backup needs a target file");
        return 2;
      }
      mkdirSync(dirname(target), { recursive: true });
      const d = db();
      d.exec(`VACUUM INTO '${target.replaceAll("'", "''")}'`);
      d.close();
      io.log(`Backup written to ${target}`);
      return 0;
    }

    default:
      io.log(USAGE);
      return command ? 2 : 0;
  }
}

const isMain = process.argv[1] && (process.argv[1].endsWith("cli.js") || process.argv[1].endsWith("cli.ts"));
if (isMain) process.exitCode = await runCli(process.argv.slice(2));
