import { advanceWithoutHost, applyFactionConfig, applyHostCommand, applyCommand, createGame, encodeMapKey, endRound, modeSummary, projectFor, readyToAdvance, RuleError, SOCIAL_COMMANDS, type GameState } from "@warforge/engine";
import { isCurrentModeFormat, versionOrder, type ModeData } from "@warforge/modes";
import { DEFAULT_CONTENT, type CampaignDetail, type CampaignSummary } from "@warforge/shared";
import { localDb, type LocalCampaignRecord } from "./local-db.js";
import { ApiError, type Backend, type User } from "./types.js";

const LOCAL_USER: User = { id: "local", email: "local@device", displayName: "Local", role: "admin" };

const randomId = () => {
  const b = new Uint8Array(8);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("");
};
const randomSeed = () => crypto.getRandomValues(new Uint32Array(1))[0]!;

/** A PIN is never stored in plain text; the campaign and player ids salt the hash. */
async function pinHash(campaignId: string, playerId: string, pin: string): Promise<string> {
  const bytes = new Uint8Array(await crypto.subtle.digest("SHA-256", new TextEncoder().encode(`${campaignId}:${playerId}:${pin}`)));
  return Array.from(bytes, (x) => x.toString(16).padStart(2, "0")).join("");
}

function summary(r: LocalCampaignRecord): CampaignSummary {
  return {
    id: r.id,
    name: r.name,
    modeId: r.modeId,
    status: r.status,
    round: r.state.round,
    playerCount: r.settings.playerCount,
    joinedCount: Object.keys(r.state.players).length,
    isHost: true,
    createdAt: r.createdAt,
  };
}

function detail(r: LocalCampaignRecord): CampaignDetail {
  return {
    ...summary(r),
    settings: r.settings,
    members: Object.values(r.state.players).map((p) => ({ userId: LOCAL_USER.id, displayName: p.name, playerId: p.id, factionId: p.factionId, color: p.color })),
    myPlayerId: null,
    ...(r.passAndPlay ? { passAndPlay: true, pinPlayers: Object.keys(r.pins ?? {}) } : {}),
  };
}

const rules = <T>(fn: () => T): T => {
  try {
    return fn();
  } catch (e) {
    if (e instanceof RuleError) throw new ApiError(422, e.code, e.message);
    throw e;
  }
};

/** Offline Test mode: the engine runs on this device, campaigns live in IndexedDB, players share the device. */
/** Features that need a server (friends, feedback, Command). */
const serverOnly = async (): Promise<never> => {
  throw new ApiError(400, "SERVER_ONLY", "This needs a server");
};

export function createLocalBackend(opts: { modes: Record<string, ModeData> }): Backend {
  const listeners = new Map<string, Set<() => void>>();
  const emit = (id: string) => listeners.get(id)?.forEach((cb) => cb());

  const load = async (id: string) => {
    const r = await localDb.get(id);
    if (!r) throw new ApiError(404, "NOT_FOUND", "Campaign not found");
    // A snapshot saved by an older app version is replaced with the bundled mode files.
    if (!isCurrentModeFormat(r.modeSnapshot)) {
      const current = opts.modes[r.modeId];
      if (!current) throw new ApiError(409, "MODE_MISSING", "The game mode of this campaign is no longer installed");
      // 0.12.0: the campaign's created factions are part of its mode.
      r.modeSnapshot = applyFactionConfig(current, r.settings.factionConfig);
      await localDb.put(r);
    }
    return r;
  };
  const checkRound = (r: LocalCampaignRecord, expected: number) => {
    if (r.state.round !== expected) throw new ApiError(409, "STALE_ROUND", `The campaign is in round ${r.state.round}`);
  };
  const save = async (r: LocalCampaignRecord) => {
    r.updatedAt = new Date().toISOString();
    // A victory ends the campaign; the host's setting changes live in the state.
    if (r.state.phase === "ended" && r.status === "active") r.status = "ended";
    r.settings = { ...r.settings, ...r.state.settings };
    await localDb.put(r);
    emit(r.id);
  };

  return {
    kind: "local",
    me: async () => LOCAL_USER,
    register: async () => LOCAL_USER,
    login: async () => LOCAL_USER,
    logout: async () => undefined,
    requestReset: async () => undefined,
    confirmReset: async () => undefined,
    listModes: async () => Object.entries(opts.modes).map(([id, data]) => ({ id, data })).sort(versionOrder).map((m) => modeSummary(m.data, m.id)),
    async listCampaigns() {
      const all = (await localDb.all()).sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
      return { hosted: all.map(summary), joined: [] };
    },
    getCampaign: async (id) => detail(await load(id)),
    async createCampaign(input) {
      const files = opts.modes[input.modeId];
      if (!files) throw new ApiError(404, "UNKNOWN_MODE", "This game mode does not exist");
      const mode = rules(() => applyFactionConfig(files, input.settings.factionConfig));
      const players = input.localPlayers ?? [];
      if (players.length < 2 || players.length > 8) throw new ApiError(400, "LOCAL_PLAYERS", "Test mode needs 2 to 8 players");
      if (players.some((p) => p.pin && !/^\d{4}$/.test(p.pin))) throw new ApiError(400, "BAD_PIN", "A PIN has four digits");
      const settings = { ...input.settings, playerCount: players.length };
      settings.mapKey = settings.mapKey ? settings.mapKey.toUpperCase() : encodeMapKey({ seed: randomSeed(), ...mode.mapgen.defaults });
      const state = rules(() =>
        createGame({ mode, settings, players: players.map((p, i) => ({ id: `p${i + 1}`, name: p.name, factionId: p.factionId, color: p.color.toLowerCase() })) }),
      );
      const now = new Date().toISOString();
      const rec: LocalCampaignRecord = { id: randomId(), name: input.name, modeId: input.modeId, status: "active", settings, modeSnapshot: mode, state, createdAt: now, updatedAt: now };
      if (input.passAndPlay) {
        rec.passAndPlay = true;
        rec.pins = {};
        for (const [i, p] of players.entries()) if (p.pin) rec.pins[`p${i + 1}`] = await pinHash(rec.id, `p${i + 1}`, p.pin);
      }
      await localDb.put(rec);
      return summary(rec);
    },
    async checkPin(id, playerId, pin) {
      const r = await load(id);
      const stored = r.pins?.[playerId];
      return !stored || stored === (await pinHash(id, playerId, pin));
    },
    previewInvite: async () => {
      throw new ApiError(400, "LOCAL_NO_JOIN", "Test mode campaigns cannot be joined from another device");
    },
    joinCampaign: async () => {
      throw new ApiError(400, "LOCAL_NO_JOIN", "Test mode campaigns cannot be joined from another device");
    },
    startCampaign: async () => undefined,
    async getView(id, viewAs) {
      const r = await load(id);
      return projectFor(r.state, r.modeSnapshot, !viewAs || viewAs === "host" ? "host" : viewAs);
    },
    getModeData: async (id) => (await load(id)).modeSnapshot,
    async sendCommand(id, command, expectedRound, actAs) {
      const r = await load(id);
      if (!actAs || !r.state.players[actAs]) throw new ApiError(400, "NO_PLAYER", "Choose who is playing");
      const open = r.status === "active" || (r.status === "ended" && SOCIAL_COMMANDS.has(command.type));
      if (!open) throw new ApiError(409, "NOT_ACTIVE", "The campaign is not running");
      checkRound(r, expectedRound);
      let state: GameState = rules(() => applyCommand(r.state, r.modeSnapshot, actAs, command)).state;
      // Inactive host: the last Ready ends the round (spec §8).
      if (state.settings.inactiveHost && state.phase !== "ended" && readyToAdvance(state)) state = rules(() => advanceWithoutHost(state, r.modeSnapshot)).state;
      r.state = state;
      await save(r);
      return projectFor(state, r.modeSnapshot, actAs);
    },
    async sendHostCommand(id, command, expectedRound) {
      const r = await load(id);
      const open = r.status === "active" || (r.status === "ended" && SOCIAL_COMMANDS.has(command.type));
      if (!open) throw new ApiError(409, "NOT_ACTIVE", "The campaign is not running");
      checkRound(r, expectedRound);
      let { state } = rules(() => applyHostCommand(r.state, r.modeSnapshot, command));
      // Turning on the inactive host while everyone is ready ends the round at once (0.10.0).
      if (command.type === "updateSettings" && state.settings.inactiveHost && state.phase !== "ended" && readyToAdvance(state)) state = rules(() => advanceWithoutHost(state, r.modeSnapshot)).state;
      r.state = state;
      await save(r);
      return projectFor(state, r.modeSnapshot, "host");
    },
    async nextRound(id, expectedRound) {
      const r = await load(id);
      if (r.status !== "active") throw new ApiError(409, "NOT_ACTIVE", "The campaign is not running");
      checkRound(r, expectedRound);
      r.state = rules(() => endRound(r.state, r.modeSnapshot)).state;
      await save(r);
    },
    setEmailNotifications: async () => {
      throw new ApiError(400, "LOCAL_NO_MAIL", "Test mode has no e-mail");
    },
    getContent: async () => ({ ...structuredClone(DEFAULT_CONTENT), announcements: [], versionText: null }),
    sendFeedback: serverOnly,
    friends: serverOnly,
    addFriend: serverOnly,
    removeFriend: serverOnly,
    invitations: serverOnly,
    dismissInvitation: serverOnly,
    inviteFriend: serverOnly,
    admin: null,
    async archiveCampaign(id) {
      const r = await load(id);
      r.status = "archived";
      await save(r);
    },
    async deleteCampaign(id) {
      await localDb.delete(id);
      emit(id);
    },
    subscribe(id, cb) {
      const set = listeners.get(id) ?? new Set();
      set.add(cb);
      listeners.set(id, set);
      return () => set.delete(cb);
    },
  };
}
