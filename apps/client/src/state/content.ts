import { useQuery } from "@tanstack/react-query";
import type { ContentDto } from "@warforge/shared";
import { useBackend } from "../backend/context.js";

/** Field Manual, tutorials, announcements and version text from the server (built-in defaults in Test mode). */
export function useContent(): ContentDto | undefined {
  const backend = useBackend();
  return useQuery({ queryKey: ["content", backend.kind], queryFn: () => backend.getContent(), staleTime: 60_000 }).data;
}
