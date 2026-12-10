import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { cleanup, render } from "@testing-library/react";
import { afterEach } from "vitest";
import type { ReactNode } from "react";
import { MemoryRouter } from "react-router";
import { BackendProvider } from "../src/backend/context.js";
import type { Backend, User } from "../src/backend/types.js";
import { initI18n } from "../src/i18n/index.js";
import { useSettings } from "../src/state/settings.js";
import { ThemeProvider } from "../src/theme/ThemeProvider.js";

// Vitest runs without globals, so Testing Library cannot register its own cleanup.
afterEach(cleanup);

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
    archiveCampaign: unused,
    deleteCampaign: unused,
    subscribe: () => () => undefined,
    ...over,
  };
}
