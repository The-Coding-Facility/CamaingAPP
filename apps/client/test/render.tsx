import { DEFAULT_CONTENT } from "@warforge/shared";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import { afterEach } from "vitest";
import type { ReactNode } from "react";
import type { ModeData } from "@warforge/modes";
import { MemoryRouter } from "react-router";
import { BackendProvider } from "../src/backend/context.js";
import type { Backend, User } from "../src/backend/types.js";
import { initI18n } from "../src/i18n/index.js";
import { useSettings } from "../src/state/settings.js";
import { ThemeProvider } from "../src/theme/ThemeProvider.js";

// Vitest runs without globals, so Testing Library cannot register its own cleanup.
afterEach(cleanup);

/**
 * The mode with a start roster at every capital. Crowns and Blades ships without a start army
 * (owner's call), so screens that show armies need this variant.
 */
export function armed(mode: ModeData): ModeData {
  const m = structuredClone(mode);
  m.units.startForces = [
    {
      name: { en: "Vanguard", de: "Vorhut" },
      soldiers: [
        { kind: "character", name: "Captain", typeId: "infantry", models: 1, points: 80 },
        { kind: "unit", name: "Spearmen", typeId: "infantry", models: 10, points: 80 },
        { kind: "unit", name: "Archers", typeId: "infantry", models: 10, points: 90 },
      ],
    },
  ];
  return m;
}

/** Renders a screen with the app's providers around it. */
export function renderApp(ui: ReactNode, opts: { backend?: Backend | null; route?: string } = {}) {
  initI18n(useSettings.getState().language);
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(
    <QueryClientProvider client={qc}>
      <ThemeProvider>
        <BackendProvider backend={opts.backend ?? null}>
          <MemoryRouter initialEntries={[opts.route ?? "/"]}>{ui}</MemoryRouter>
        </BackendProvider>
      </ThemeProvider>
    </QueryClientProvider>,
  );
}

/** A backend whose calls resolve to harmless defaults; override what a test needs. */
export function fakeBackend(user: User | null, over: Partial<Backend> = {}): Backend {
  const unused = async () => {
    throw new Error("not used in this test");
  };
  return {
    kind: "remote",
    me: async () => user,
    register: unused,
    login: unused,
    logout: async () => undefined,
    requestReset: async () => undefined,
    confirmReset: async () => undefined,
    listModes: async () => [],
    listCampaigns: async () => ({ hosted: [], joined: [] }),
    getCampaign: unused,
    createCampaign: unused,
    previewInvite: unused,
    joinCampaign: unused,
    startCampaign: unused,
    getView: unused,
    getModeData: unused,
    sendCommand: unused,
    sendHostCommand: unused,
    nextRound: unused,
    setEmailNotifications: unused,
    getContent: async () => ({ ...DEFAULT_CONTENT, announcements: [], versionText: null }),
    sendFeedback: unused,
    friends: async () => [],
    addFriend: unused,
    removeFriend: unused,
    invitations: async () => [],
    dismissInvitation: unused,
    inviteFriend: unused,
    admin: null,
    archiveCampaign: unused,
    deleteCampaign: unused,
    subscribe: () => () => undefined,
    ...over,
  };
}
