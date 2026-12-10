import type { Backend } from "./types.js";

/**
 * The offline Test mode, loaded on first use: the rules engine and the bundled mode files are a large
 * download that players on a server never need. Every call waits for the real local backend.
 */
export function createLazyLocalBackend(): Backend {
  let real: Promise<Backend> | null = null;
  const load = () =>
    (real ??= Promise.all([import("./local.js"), import("./bundled-modes.js")]).then(([local, modes]) => local.createLocalBackend({ modes: modes.loadBundledModes() })));
  type Method = Exclude<keyof Backend, "kind" | "admin" | "subscribe">;
  const call =
    <K extends Method>(k: K) =>
    (...args: unknown[]) =>
      load().then((b) => (b[k] as (...a: unknown[]) => unknown)(...args));
  const lazy = {
    kind: "local" as const,
    admin: null,
    subscribe(id: string, cb: () => void) {
      let off: (() => void) | null = null;
      let gone = false;
      void load().then((b) => {
        if (!gone) off = b.subscribe(id, cb);
      });
      return () => {
        gone = true;
        off?.();
      };
    },
  };
  const methods: Method[] = [
    "me", "register", "login", "logout", "requestReset", "confirmReset", "listModes", "listCampaigns", "getCampaign", "createCampaign", "checkPin",
    "previewInvite", "joinCampaign", "startCampaign", "getView", "getModeData", "sendCommand", "sendHostCommand", "nextRound", "setEmailNotifications",
    "archiveCampaign", "deleteCampaign", "getContent", "sendFeedback", "friends", "addFriend", "removeFriend", "invitations", "dismissInvitation", "inviteFriend",
  ];
  return Object.assign(lazy, Object.fromEntries(methods.map((m) => [m, call(m)]))) as unknown as Backend;
}
