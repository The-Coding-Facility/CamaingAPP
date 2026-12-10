import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { useEffect, useState } from "react";
import { useTranslation } from "react-i18next";
import { HashRouter, Route, Routes } from "react-router";
import { useActiveBackend } from "./backend/active.js";
import { loadBundledModes } from "./backend/bundled-modes.js";
import { BackendProvider, useBackendOrNull } from "./backend/context.js";
import { createLocalBackend } from "./backend/local.js";
import { checkServer } from "./backend/remote.js";
import { CampaignRoute } from "./campaign/CampaignScreen.js";
import { WelcomeSheet } from "./components/MenuNotices.js";
import { CampaignList } from "./screens/CampaignList.js";
import { CreateWizard } from "./screens/CreateWizard/index.js";
import { FieldManual } from "./screens/FieldManual.js";
import { Command } from "./screens/Command/index.js";
import { JoinScreen } from "./screens/JoinScreen.js";
import { LoginScreen } from "./screens/LoginScreen.js";
import { MainMenu } from "./screens/MainMenu.js";
import { RegisterScreen } from "./screens/RegisterScreen.js";
import { ResetScreen } from "./screens/ResetScreen.js";
import { StartScreen } from "./screens/StartScreen.js";
import { useMe } from "./state/session.js";
import { useSettings } from "./state/settings.js";
import { Backdrop } from "./theme/Backdrop.js";
import { ThemeProvider } from "./theme/ThemeProvider.js";

/** Offline Test mode backend; modes are parsed on first use only. */
const localFactory = () => createLocalBackend({ modes: loadBundledModes() });

const queryClient = new QueryClient({ defaultOptions: { queries: { retry: 1, refetchOnWindowFocus: true } } });

function Loading() {
  const { t } = useTranslation();
  return (
    <main className="wf-page" style={{ display: "grid", placeItems: "center" }}>
      <p className="wf-kicker wf-blink">{t("common.loading")}</p>
    </main>
  );
}

/**
 * When the web app is served by a War-Forge server, it connects to that server by itself
 * (no start screen). The Android/Windows apps and the dev server show the start screen.
 */
function useAutoConnect(): boolean {
  const kind = useSettings((s) => s.backendKind);
  const [checking, setChecking] = useState(() => kind === null && /^https?:$/.test(location.protocol));
  useEffect(() => {
    if (!checking) return;
    const here = `${location.origin}${location.pathname.replace(/\/[^/]*$/, "")}`;
    void checkServer(here).then((res) => {
      if (res.ok) useSettings.getState().set({ serverUrl: here.replace(/\/+$/, ""), backendKind: "remote" });
      setChecking(false);
    });
  }, [checking]);
  return checking;
}

export function Gate() {
  const backend = useBackendOrNull();
  const me = useMe();
  // A server answered 401 (expired or revoked session) → the token is cleared; show the login again.
  const token = useSettings((s) => s.token);
  const loggedOut = backend?.kind === "remote" && !token;
  if (!backend) return <StartScreen />;
  if (me.isLoading && !loggedOut) return <Loading />;
  if (!me.data || loggedOut)
    return (
      <Routes>
        <Route path="/register" element={<RegisterScreen />} />
        <Route path="/reset" element={<ResetScreen />} />
        <Route path="*" element={<LoginScreen />} />
      </Routes>
    );
  return (
    <>
      <Routes>
        <Route path="/" element={<MainMenu />} />
        <Route path="/reset" element={<ResetScreen />} />
        <Route path="/campaigns" element={<CampaignList />} />
        <Route path="/new" element={<CreateWizard />} />
        <Route path="/join" element={<JoinScreen />} />
        <Route path="/c/:id" element={<CampaignRoute />} />
        <Route path="/manual" element={<FieldManual />} />
        <Route path="/command" element={<Command />} />
        <Route path="*" element={<MainMenu />} />
      </Routes>
      <WelcomeSheet />
    </>
  );
}

export function App() {
  const checking = useAutoConnect();
  const backend = useActiveBackend(localFactory);
  return (
    <QueryClientProvider client={queryClient}>
      <ThemeProvider>
        <BackendProvider backend={backend}>
          <div className="wf-app">
            <Backdrop />
            <HashRouter>{checking ? <Loading /> : <Gate />}</HashRouter>
          </div>
        </BackendProvider>
      </ThemeProvider>
    </QueryClientProvider>
  );
}
