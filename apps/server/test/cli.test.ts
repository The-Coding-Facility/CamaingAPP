import { existsSync, mkdtempSync, writeFileSync, cpSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { DatabaseSync } from "node:sqlite";
import { describe, expect, it } from "vitest";
import { verifyPassword } from "../src/auth/passwords.js";
import { runCli } from "../src/cli.js";
import { buildApp } from "../src/app.js";
import { loadConfig } from "../src/config.js";
import { openDb } from "../src/db.js";
import { MemoryMail } from "../src/mail.js";
import { createStubModesService } from "../src/modes-service.js";
import { REPO_MODES } from "./helpers.js";

function io() {
  const out: string[] = [];
  return { out, io: { log: (s: string) => out.push(s), error: (s: string) => out.push(s) } };
}

function tempConfig(): string {
  const dir = mkdtempSync(join(tmpdir(), "wf-cli-"));
  const file = join(dir, "config.yaml");
  writeFileSync(file, `paths:\n  data: ${dir}\n  modes: ${REPO_MODES}\n`);
  return file;
}

describe("cli", () => {
  it("prints the version", async () => {
    const { out, io: o } = io();
    expect(await runCli(["version"], o)).toBe(0);
    expect(out.join("\n")).toMatch(/\d+\.\d+\.\d+/);
  });

  it("validates the shipped modes", async () => {
    const { io: o } = io();
    expect(await runCli(["validate-modes", REPO_MODES], o)).toBe(0);
  });

  it("reports broken mode files with file and line", async () => {
    const dir = mkdtempSync(join(tmpdir(), "wf-cli-modes-"));
    cpSync(join(REPO_MODES, "crowns-and-blades"), join(dir, "crowns-and-blades"), { recursive: true });
    const f = join(dir, "crowns-and-blades", "terrain.yaml");
    writeFileSync(f, readFileSync(f, "utf8").replace("slots: 2\n", 'slots: "x"\n'));
    const { out, io: o } = io();
    expect(await runCli(["validate-modes", dir], o)).toBe(1);
    expect(out.join("\n")).toMatch(/terrain\.yaml:\d+/);
  });

  it("creates an admin who can log in", async () => {
    const cfg = tempConfig();
    const { io: o } = io();
    expect(await runCli(["create-admin", "--email", "boss@example.com", "--password", "a long admin secret", "--name", "Boss", "--config", cfg], o)).toBe(0);
    const config = loadConfig(cfg);
    const db = openDb(join(config.paths.data, "warforge.db"));
    const app = await buildApp({ config, db, mail: new MemoryMail(false), modes: createStubModesService() });
    const res = await app.inject({ method: "POST", url: "/api/v1/auth/login", payload: { email: "boss@example.com", password: "a long admin secret" } });
    expect(res.statusCode).toBe(200);
    expect(res.json().user.role).toBe("admin");
    await app.close();
    db.close();
  });

  it("resets a password", async () => {
    const cfg = tempConfig();
    const { io: o } = io();
    await runCli(["create-admin", "--email", "boss@example.com", "--password", "a long admin secret", "--name", "Boss", "--config", cfg], o);
    expect(await runCli(["reset-password", "boss@example.com", "--password", "another long secret", "--config", cfg], o)).toBe(0);
    expect(await runCli(["reset-password", "nobody@example.com", "--password", "another long secret", "--config", cfg], o)).toBe(1);
  });

  it("reads passwords from stdin so they never show in the process list (0.10.0)", async () => {
    const cfg = tempConfig();
    const { out, io: o } = io();
    const stdin = (text: string) => ({ ...o, stdin: async () => text });
    expect(await runCli(["create-admin", "--email", "boss@example.com", "--password-stdin", "--name", "Boss", "--config", cfg], stdin("a long admin secret\n"))).toBe(0);
    expect(await runCli(["reset-password", "boss@example.com", "--password-stdin", "--config", cfg], stdin("another long secret\nignored second line\n"))).toBe(0);
    expect(await runCli(["reset-password", "boss@example.com", "--password-stdin", "--config", cfg], stdin("short\n"))).toBe(2);
    const db = openDb(join(loadConfig(cfg).paths.data, "warforge.db"));
    const hash = db.get<{ password_hash: string }>("SELECT password_hash FROM users WHERE email = ?", "boss@example.com")!.password_hash;
    db.close();
    expect(await verifyPassword("another long secret", hash)).toBe(true);
    expect(out.join("\n")).not.toContain("another long secret");
  });

  it("writes a readable backup", async () => {
    const cfg = tempConfig();
    const { io: o } = io();
    await runCli(["create-admin", "--email", "boss@example.com", "--password", "a long admin secret", "--name", "Boss", "--config", cfg], o);
    const target = join(mkdtempSync(join(tmpdir(), "wf-bak-")), "backup.db");
    expect(await runCli(["backup", target, "--config", cfg], o)).toBe(0);
    expect(existsSync(target)).toBe(true);
    const copy = new DatabaseSync(target);
    expect((copy.prepare("SELECT count(*) AS n FROM users").get() as { n: number }).n).toBe(1);
    copy.close();
  });
});

describe("cli mail setup", () => {
  it("writes the SMTP settings into the config and keeps the rest", async () => {
    const cfg = tempConfig();
    writeFileSync(cfg, `# War-Forge config\nserver:\n  publicUrl: https://campaign.example.com\n${readFileSync(cfg, "utf8")}`);
    const { io: o } = io();
    const code = await runCli(["configure-mail", "--host", "smtp.example.com", "--port", "465", "--secure", "true", "--user", "noreply@example.com", "--password", "p4ss word", "--from", "War-Forge <noreply@example.com>", "--config", cfg], o);
    expect(code).toBe(0);
    const config = loadConfig(cfg);
    expect(config.mail).toEqual({ enabled: true, host: "smtp.example.com", port: 465, secure: true, user: "noreply@example.com", password: "p4ss word", from: "War-Forge <noreply@example.com>" });
    expect(config.server.publicUrl).toBe("https://campaign.example.com");
    expect(readFileSync(cfg, "utf8")).toContain("# War-Forge config");
    expect(await runCli(["configure-mail", "--disable", "--config", cfg], o)).toBe(0);
    expect(loadConfig(cfg).mail.enabled).toBe(false);
  });

  it("refuses incomplete SMTP settings", async () => {
    const cfg = tempConfig();
    const { out, io: o } = io();
    expect(await runCli(["configure-mail", "--host", "smtp.example.com", "--config", cfg], o)).toBe(2);
    expect(out.join("\n")).toMatch(/--from/);
  });

  it("explains that test mail needs mail to be switched on", async () => {
    const cfg = tempConfig();
    const { out, io: o } = io();
    expect(await runCli(["test-mail", "me@example.com", "--config", cfg], o)).toBe(1);
    expect(out.join("\n")).toMatch(/not configured/i);
  });
});

describe("static client hosting", () => {
  it("serves the client and falls back to index.html for app routes", async () => {
    const pub = mkdtempSync(join(tmpdir(), "wf-pub-"));
    writeFileSync(join(pub, "index.html"), "<!doctype html><title>War-Forge</title>");
    writeFileSync(join(pub, "app.js"), "console.log(1)");
    const config = loadConfig("/nonexistent");
    config.paths.public = pub;
    const db = openDb(":memory:");
    const app = await buildApp({ config, db, mail: new MemoryMail(false), modes: createStubModesService() });
    expect((await app.inject({ method: "GET", url: "/" })).body).toContain("<title>War-Forge</title>");
    expect((await app.inject({ method: "GET", url: "/app.js" })).body).toContain("console.log");
    expect((await app.inject({ method: "GET", url: "/campaigns/abc" })).body).toContain("<title>War-Forge</title>");
    const api404 = await app.inject({ method: "GET", url: "/api/v1/nope" });
    expect(api404.statusCode).toBe(404);
    expect(api404.json().error.code).toBe("NOT_FOUND");
    await app.close();
    db.close();
  });
});
