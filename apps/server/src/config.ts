import { existsSync, readFileSync } from "node:fs";
import { parse } from "yaml";
import { z } from "zod";

const ConfigSchema = z.object({
  server: z.object({
    host: z.string().default("127.0.0.1"),
    port: z.number().int().default(8080),
    publicUrl: z.string().default("http://localhost:8080"),
  }).default({ host: "127.0.0.1", port: 8080, publicUrl: "http://localhost:8080" }),
  paths: z.object({
    data: z.string().default("/var/lib/warforge"),
    modes: z.string().default("/opt/warforge/modes"),
    public: z.string().default("/opt/warforge/app/public"),
  }).default({ data: "/var/lib/warforge", modes: "/opt/warforge/modes", public: "/opt/warforge/app/public" }),
  mail: z.object({
    enabled: z.boolean().default(false),
    host: z.string().default(""),
    port: z.number().int().default(587),
    secure: z.boolean().default(false),
    user: z.string().default(""),
    password: z.string().default(""),
    from: z.string().default("War-Forge <noreply@localhost>"),
  }).default({ enabled: false, host: "", port: 587, secure: false, user: "", password: "", from: "War-Forge <noreply@localhost>" }),
  security: z.object({ sessionDays: z.number().int().min(1).default(30) }).default({ sessionDays: 30 }),
});

export type ServerConfig = z.infer<typeof ConfigSchema>;

export function defaultConfig(): ServerConfig {
  return ConfigSchema.parse({});
}

/** Reads the YAML config from `path`, `$WARFORGE_CONFIG` or /etc/warforge/config.yaml (defaults if missing). */
export function loadConfig(path?: string): ServerConfig {
  const file = path ?? process.env.WARFORGE_CONFIG ?? "/etc/warforge/config.yaml";
  if (!existsSync(file)) return defaultConfig();
  return ConfigSchema.parse(parse(readFileSync(file, "utf8")) ?? {});
}
