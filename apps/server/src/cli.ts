import { existsSync, mkdirSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { parseDocument } from "yaml";
import { loadMode } from "@warforge/modes";
import { VERSION } from "./app.js";
import { hashPassword } from "./auth/passwords.js";
import { newId } from "./auth/sessions.js";
import { loadConfig } from "./config.js";
import { openDb } from "./db.js";
import { createMailer } from "./mail.js";

export interface CliIo {
  log(line: string): void;
  error(line: string): void;
  /** Everything on standard input (tests pass their own). */
  stdin?(): Promise<string>;
}

/** Flags that never take a value. */
const SWITCHES = new Set(["disable", "password-stdin"]);

function flags(args: string[]): { positional: string[]; opts: Record<string, string> } {
  const positional: string[] = [];
  const opts: Record<string, string> = {};
  for (let i = 0; i < args.length; i++) {
    const a = args[i]!;
    if (a.startsWith("--")) {
      // A flag followed by another flag (or nothing) is a switch, e.g. --disable.
      const next = args[i + 1];
      opts[a.slice(2)] = SWITCHES.has(a.slice(2)) || next === undefined || next.startsWith("--") ? "true" : args[++i]!;
    }
    else positional.push(a);
  }
  return { positional, opts };
}

async function readStdin(): Promise<string> {
  const chunks: Buffer[] = [];
  for await (const chunk of process.stdin) chunks.push(chunk as Buffer);
  return Buffer.concat(chunks).toString("utf8");
}

/**
 * The password of a command: with --password-stdin the first line of standard input (0.10.0), so it
 * never shows in the process list; otherwise --password.
 */
async function passwordOf(opts: Record<string, string>, io: CliIo): Promise<string | undefined> {
  if (opts["password-stdin"] !== "true") return opts.password;
  const text = await (io.stdin ?? readStdin)();
  return text.split(/\r?\n/)[0] ?? "";
}

const USAGE = `warforge-cli <command>
  version
  create-admin --email <e-mail> --password-stdin --name <display name>
  reset-password <e-mail> --password-stdin
  (--password-stdin reads the password from the first line of standard input; --password <password> still works)
  validate-modes [modes folder]
  backup <target file>
  configure-mail --host <smtp host> --port <port> --secure <true|false> --user <user> --password-stdin --from "<Name <address>>"
  configure-mail --disable
  test-mail <to>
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
      const { email, name } = opts;
      const password = await passwordOf(opts, io);
      if (!email || !password || password.length < 8 || !name) {
        io.error("create-admin needs --email, a password (8+ characters, --password-stdin) and --name");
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
      const password = await passwordOf(opts, io);
      if (!email || !password || password.length < 8) {
        io.error("reset-password needs an e-mail and a password (8+ characters, --password-stdin)");
        return 2;
      }
      const d = db();
      const user = d.get<{ id: string }>("SELECT id FROM users WHERE email = ?", email);
      if (!user) {
        d.close();
        io.error(`No account with e-mail ${email}`);
        return 1;
      }
      d.run("UPDATE users SET password_hash = ? WHERE id = ?", await hashPassword(password), user.id);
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

    case "configure-mail": {
      const file = opts.config ?? process.env.WARFORGE_CONFIG ?? "/etc/warforge/config.yaml";
      const doc = parseDocument(existsSync(file) ? readFileSync(file, "utf8") : "");
      if (opts.disable === "true") {
        doc.setIn(["mail", "enabled"], false);
      } else {
        const missing = ["host", "port", "from"].filter((k) => !opts[k]);
        const port = Number(opts.port);
        if (missing.length || !Number.isInteger(port) || port < 1 || port > 65535) {
          io.error(`configure-mail needs ${missing.length ? missing.map((m) => `--${m}`).join(", ") : "a valid --port"}`);
          return 2;
        }
        const secure = opts.secure === undefined ? port === 465 : opts.secure === "true";
        const password = (await passwordOf(opts, io)) ?? "";
        for (const [k, v] of Object.entries({ enabled: true, host: opts.host!, port, secure, user: opts.user ?? "", password, from: opts.from! })) doc.setIn(["mail", k], v);
      }
      writeFileSync(file, doc.toString(), { mode: 0o640 });
      io.log(`Mail settings saved in ${file}. Restart the server: sudo systemctl restart warforge`);
      return 0;
    }

    case "test-mail": {
      const to = positional[0];
      if (!to) {
        io.error("test-mail needs an e-mail address");
        return 2;
      }
      const cfg = config();
      if (!cfg.mail.enabled) {
        io.error("Mail is not configured. Run: sudo warforge configure-mail");
        return 1;
      }
      try {
        await createMailer(cfg.mail).send(to, "War-Forge test mail", "If you can read this, War-Forge can send e-mails (password resets work).");
        io.log(`Test mail sent to ${to}.`);
        return 0;
      } catch (e) {
        io.error(`Sending failed: ${e instanceof Error ? e.message : String(e)}`);
        return 1;
      }
    }

    default:
      io.log(USAGE);
      return command ? 2 : 0;
  }
}

const isMain = process.argv[1] && (process.argv[1].endsWith("cli.js") || process.argv[1].endsWith("cli.ts"));
if (isMain) process.exitCode = await runCli(process.argv.slice(2));
