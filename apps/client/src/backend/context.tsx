import { createContext, useContext, type ReactNode } from "react";
import type { Backend } from "./types.js";

const BackendContext = createContext<Backend | null>(null);

export function BackendProvider({ backend, children }: { backend: Backend | null; children: ReactNode }) {
  return <BackendContext.Provider value={backend}>{children}</BackendContext.Provider>;
}

/** The active backend, or null before a server / Test mode was chosen. */
export function useBackendOrNull(): Backend | null {
  return useContext(BackendContext);
}

export function useBackend(): Backend {
  const b = useContext(BackendContext);
  if (!b) throw new Error("No backend selected");
  return b;
}
