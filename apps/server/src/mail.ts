import nodemailer from "nodemailer";
import type { ServerConfig } from "./config.js";

export interface Mailer {
  enabled: boolean;
  send(to: string, subject: string, text: string): Promise<void>;
}

export function createMailer(cfg: ServerConfig["mail"]): Mailer {
  if (!cfg.enabled) return { enabled: false, send: async () => undefined };
  const transport = nodemailer.createTransport({
    host: cfg.host,
    port: cfg.port,
    secure: cfg.secure,
    auth: cfg.user ? { user: cfg.user, pass: cfg.password } : undefined,
  });
  return {
    enabled: true,
    send: async (to, subject, text) => {
      await transport.sendMail({ from: cfg.from, to, subject, text });
    },
  };
}

/** Collects mails in memory (tests, local development). */
export class MemoryMail implements Mailer {
  sent: { to: string; subject: string; text: string }[] = [];
  constructor(public enabled = true) {}
  async send(to: string, subject: string, text: string): Promise<void> {
    if (this.enabled) this.sent.push({ to, subject, text });
  }
}
