import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { lazy, Suspense, useEffect, useState, type ComponentType } from "react";
import { useTranslation } from "react-i18next";
import { HashRouter, Route, Routes } from "react-router";
import { useActiveBackend } from "./backend/active.js";
import { BackendProvider, useBackendOrNull } from "./backend/context.js";
import { createLazyLocalBackend } from "./backend/lazy-local.js";
import { checkServer } from "./backend/remote.js";
import { WelcomeSheet } from "./components/MenuNotices.js";
import { MainMenu } from "./screens/MainMenu.js";
import { useMe } from "./state/session.js";
import { useSettings } from "./state/settings.js";
import { Backdrop } from "./theme/Backdrop.js";
import { ThemeProvider } from "./theme/ThemeProvider.js";
import { loadGameTexts } from "./i18n/index.js";
import { warmUp } from "./state/prefetch.js";

/** Offline Test mode backend; the engine and the mode files load on first use only. */
const localFactory = () => createLazyLocalBackend();

/** A game screen, loaded on demand together with the game texts. */
function gameScreen<T extends Record<string, unknown>>(load: () => Promise<T>, name: keyof T) {
  return lazy(async () => {
    const [m] = await Promise.all([load(), loadGameTexts()]);
    return { default: m[name] as ComponentType };
  });
}

// Big screens load on demand, so the first start on a phone stays quick.
const CampaignRoute = gameScreen(() => import("./campaign/CampaignScreen.js"), "CampaignRoute");
const CreateWizard = gameScreen(() => import("./screens/CreateWizard/index.js"), "CreateWizard");
const FieldManual = gameScreen(() => import("./screens/FieldManual.js"), "FieldManual");
const Command = gameScreen(() => import("./screens/Command/index.js"), "Command");
const CampaignList = gameScreen(() => import("./screens/CampaignList.js"), "CampaignList");
const JoinScreen = gameScreen(() => import("./screens/JoinScreen.js"), "JoinScreen");
// Start, login and register are only needed before the first login.
const StartScreen = lazy(() => import("./screens/StartScreen.js").then((m) => ({ default: m.StartScreen })));
const LoginScreen = lazy(() => import("./screens/LoginScreen.js").then((m) => ({ default: m.LoginScreen })));
const RegisterScreen = lazy(() => import("./screens/RegisterScreen.js").then((m) => ({ default: m.RegisterScreen })));
const ResetScreen = lazy(() => import("./screens/ResetScreen.js").then((m) => ({ default: m.ResetScreen })));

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

/** Screens load on demand, so the whole gate waits behind one loading screen. */
export function Gate() {
  return (
    <Suspense fallback={<Loading />}>
      <GateScreens />
    </Suspense>
  );
}

function GateScreens() {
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
  useEffect(() => {
    warmUp([
      () => import("./campaign/CampaignScreen.js"),
      () => import("./screens/CreateWizard/index.js"),
      () => import("./screens/FieldManual.js"),
      () => import("./screens/CampaignList.js"),
      () => import("./screens/JoinScreen.js"),
      loadGameTexts,
    ]);
  }, []);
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
