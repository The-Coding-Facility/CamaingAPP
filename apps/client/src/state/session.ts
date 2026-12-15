import { useQuery, useQueryClient } from "@tanstack/react-query";
import type { TFunction } from "i18next";
import { useBackendOrNull } from "../backend/context.js";
import { ApiError, type User } from "../backend/types.js";

/** The logged-in user (null = logged out). Keyed by backend so switching server refetches. */
export function useMe() {
  const backend = useBackendOrNull();
  return useQuery({
    queryKey: ["me", backend?.kind ?? "none"],
    queryFn: () => backend!.me(),
    enabled: !!backend,
    staleTime: 60_000,
  });
}

export function useSetMe() {
  const qc = useQueryClient();
  const backend = useBackendOrNull();
  return (user: User | null) => qc.setQueryData(["me", backend?.kind ?? "none"], user);
}

/** Maps backend errors to friendly, translated text. */
export function errorText(e: unknown, t: TFunction): string {
  if (e instanceof ApiError) {
    switch (e.code) {
      case "UNREACHABLE":
        return t("errors.unreachable");
      case "STALE_ROUND":
        return t("errors.staleRound");
      case "INVALID_CREDENTIALS":
        return t("auth.wrongCredentials");
      case "EMAIL_TAKEN":
        return t("auth.emailTaken");
      case "TOO_MANY_ATTEMPTS":
        return t("auth.locked");
      case "UNKNOWN_INVITE":
        return t("join.unknown");
      case "ALREADY_STARTED":
        return t("join.notInSetup");
      case "CAMPAIGN_FULL":
        return t("join.full");
      case "BANNED":
        return t("auth.banned");
      case "INVALID_RESET_TOKEN":
        return t("auth.resetInvalid");
      case "UNAUTHORIZED":
        return t("errors.unauthorized");
      case "FORBIDDEN":
      case "HOST_ONLY":
      case "ADMIN_ONLY":
        return t("errors.forbidden");
      case "NO_SUCH_USER":
        return t("social.noSuchUser");
      case "AMBIGUOUS_NAME":
        return t("social.ambiguous");
      case "SELF":
        return t("social.self");
      case "NOT_A_FRIEND":
        return t("social.notAFriend");
      case "NOT_IN_SETUP":
        return t("join.notInSetup");
      case "ALREADY_MEMBER":
        return t("social.alreadyMember");
      case "SERVER_ONLY":
        return t("menu.serverOnly");
      default: {
        const rule = `rules.${e.code}`;
        if (t(rule) !== rule) return t(rule);
        // NOT_ENOUGH_<RESOURCE> for resources a mode adds (fuel, ore …; 0.10.0).
        const short = "rules.NOT_ENOUGH_RESOURCES"; // a game text, like the rules above: looked up by variable
        if (e.code.startsWith("NOT_ENOUGH_") && t(short) !== short) return t(short);
        return e.message || t("errors.generic");
      }
    }
  }
  return t("errors.generic");
}
