import { API_PREFIX, type AuthResponse, type WsMessage } from "@warforge/shared";
import { ApiError, type Backend, type User } from "./types.js";

export type ServerCheck = { ok: true; version: string } | { ok: false; reason: "unreachable" | "not-warforge" | "invalid-url" };

/** Turns user input like "forge.example.com" into "https://forge.example.com" (no trailing slash), or null. */
export function normalizeServerUrl(input: string): string | null {
  const raw = input.trim();
  if (!raw || /\s/.test(raw)) return null;
  const withScheme = /^[a-z][a-z0-9+.-]*:\/\//i.test(raw) ? raw : `https://${raw}`;
  try {
    const url = new URL(withScheme);
    if (url.protocol !== "http:" && url.protocol !== "https:") return null;
    if (!url.hostname.includes(".") && url.hostname !== "localhost" && !/^\d+\.\d+\.\d+\.\d+$/.test(url.hostname)) return null;
    return `${url.origin}${url.pathname.replace(/\/+$/, "")}`;
  } catch {
    return null;
  }
}

/** Checks that `url` is a reachable War-Forge server (GET /api/v1/health). */
export async function checkServer(url: string): Promise<ServerCheck> {
  const base = normalizeServerUrl(url);
  if (!base) return { ok: false, reason: "invalid-url" };
  let res: Response;
  try {
    res = await fetch(`${base}${API_PREFIX}/health`, { signal: AbortSignal.timeout(8000) });
  } catch {
    return { ok: false, reason: "unreachable" };
  }
  try {
    const body = (await res.json()) as { ok?: unknown; version?: unknown; app?: unknown };
    if (body && body.ok === true && typeof body.version === "string" && (body.app === undefined || body.app === "warforge")) return { ok: true, version: body.version };
  } catch {
    /* not JSON */
  }
  return { ok: false, reason: "not-warforge" };
}

export function createRemoteBackend(baseUrl: string, getToken: () => string | null, setToken: (token: string | null) => void): Backend {
  const base = baseUrl.replace(/\/+$/, "");

  async function call<T>(method: string, path: string, body?: unknown): Promise<T> {
    const headers = new Headers();
    const token = getToken();
    if (token) headers.set("authorization", `Bearer ${token}`);
    if (body !== undefined) headers.set("content-type", "application/json");
    let res: Response;
    try {
      res = await fetch(`${base}${API_PREFIX}${path}`, { method, headers, body: body === undefined ? undefined : JSON.stringify(body) });
    } catch {
      throw new ApiError(0, "UNREACHABLE", "The server cannot be reached");
    }
    if (res.status === 204) return undefined as T;
    let data: unknown = null;
    try {
      data = await res.json();
    } catch {
      /* empty or not JSON */
    }
    if (!res.ok) {
      const err = (data as { error?: { code?: string; message?: string } } | null)?.error;
      if (res.status === 401) setToken(null);
      throw new ApiError(res.status, err?.code ?? "HTTP_ERROR", err?.message ?? `Request failed (${res.status})`);
    }
    return data as T;
  }

  const auth = async (path: string, body: unknown): Promise<User> => {
    const r = await call<AuthResponse>("POST", path, body);
    setToken(r.token);
    return r.user;
  };

  return {
    kind: "remote",
    async me() {
      if (!getToken()) return null;
      try {
        return await call<User>("GET", "/me");
      } catch (e) {
        if (e instanceof ApiError && e.status === 401) return null;
        throw e;
      }
    },
    register: (input) => auth("/auth/register", input),
    login: (email, password) => auth("/auth/login", { email, password }),
    async logout() {
      try {
        await call("POST", "/auth/logout");
      } finally {
        setToken(null);
      }
    },
    requestReset: (email) => call("POST", "/auth/password-reset/request", { email }),
    confirmReset: (token, password) => call("POST", "/auth/password-reset/confirm", { token, password }),
    listModes: () => call("GET", "/modes"),
    listCampaigns: () => call("GET", "/campaigns"),
    getCampaign: (id) => call("GET", `/campaigns/${encodeURIComponent(id)}`),
    createCampaign: (input) => call("POST", "/campaigns", input),
    previewInvite: (code) => call("GET", `/campaigns/invite/${encodeURIComponent(code.trim().toUpperCase())}`),
    joinCampaign: (input) => call("POST", "/campaigns/join", input),
    startCampaign: async (id, expectedRound) => void (await call("POST", `/campaigns/${encodeURIComponent(id)}/start`, { expectedRound })),
    getView: (id, viewAs) => call("GET", `/campaigns/${encodeURIComponent(id)}/view${viewAs ? `?as=${encodeURIComponent(viewAs)}` : ""}`),
    getModeData: (id) => call("GET", `/campaigns/${encodeURIComponent(id)}/mode`),
    sendCommand: (id, command, expectedRound) => call("POST", `/campaigns/${encodeURIComponent(id)}/commands`, { command, expectedRound }),
    sendHostCommand: (id, command, expectedRound) => call("POST", `/campaigns/${encodeURIComponent(id)}/host-commands`, { command, expectedRound }),
    nextRound: async (id, expectedRound) => void (await call("POST", `/campaigns/${encodeURIComponent(id)}/next-round`, { expectedRound })),
    setEmailNotifications: (id, on) => call("PUT", `/campaigns/${encodeURIComponent(id)}/notifications`, { email: on }),
    archiveCampaign: async (id) => void (await call("POST", `/campaigns/${encodeURIComponent(id)}/archive`)),
    deleteCampaign: async (id) => void (await call("DELETE", `/campaigns/${encodeURIComponent(id)}`)),
    subscribe(id, cb) {
      let ws: WebSocket | null = null;
      let poll: ReturnType<typeof setInterval> | null = null;
      let closed = false;
      const startPolling = () => {
        if (!poll && !closed) poll = setInterval(cb, 5000);
      };
      try {
        const wsUrl = `${base.replace(/^http/, "ws")}${API_PREFIX}/ws?token=${encodeURIComponent(getToken() ?? "")}`;
        ws = new WebSocket(wsUrl);
        ws.onmessage = (ev) => {
          try {
            const msg = JSON.parse(String(ev.data)) as WsMessage;
            if (msg.type === "campaign-updated" && msg.campaignId === id) cb();
          } catch {
            /* ignore */
          }
        };
        ws.onclose = startPolling;
        ws.onerror = startPolling;
      } catch {
        startPolling();
      }
      return () => {
        closed = true;
        if (poll) clearInterval(poll);
        ws?.close();
      };
    },
  };
}
