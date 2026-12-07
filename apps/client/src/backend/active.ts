import { useMemo } from "react";
import { useSettings } from "../state/settings.js";
import { createRemoteBackend } from "./remote.js";
import type { Backend } from "./types.js";

/** Builds the backend the user chose on the start screen (server or offline Test mode). */
export function useActiveBackend(localFactory?: () => Backend): Backend | null {
  const kind = useSettings((s) => s.backendKind);
  const serverUrl = useSettings((s) => s.serverUrl);
  return useMemo(() => {
    if (kind === "remote" && serverUrl) {
      return createRemoteBackend(
        serverUrl,
        () => useSettings.getState().token,
        (token) => useSettings.getState().set({ token }),
      );
    }
    if (kind === "local" && localFactory) return localFactory();
    return null;
  }, [kind, serverUrl, localFactory]);
}
