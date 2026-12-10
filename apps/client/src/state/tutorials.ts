import { useEffect, useState } from "react";
import type { Tutorial } from "@warforge/shared";
import { useContent } from "./content.js";
import { useSettings } from "./settings.js";

export interface TutorialState {
  tutorial: Tutorial | undefined;
  open: boolean;
  show(): void;
  close(): void;
}

/** Whether a page's tip opens by itself: normal = first visit only, always = every visit, off = never. */
function opensBySelf(page: string): boolean {
  const s = useSettings.getState();
  return s.tutorials === "always" || (s.tutorials === "normal" && !s.seenTutorials.includes(page));
}

/** The tip card of one page (see TUTORIAL_PAGES). The "?" button opens it in every setting. */
export function useTutorial(page: string): TutorialState {
  const content = useContent();
  const [state, setState] = useState(() => ({ page, open: opensBySelf(page) }));
  // One component can show several pages (the campaign tabs): start over when the page changes.
  if (state.page !== page) setState({ page, open: opensBySelf(page) });
  const open = state.page === page && state.open;
  const tutorial = content?.tutorials.find((t) => t.id === page);
  useEffect(() => {
    if (!open || !tutorial) return;
    const s = useSettings.getState();
    if (!s.seenTutorials.includes(page)) s.set({ seenTutorials: [...s.seenTutorials, page] });
  }, [open, tutorial, page]);
  return {
    tutorial,
    open: open && !!tutorial,
    show: () => setState({ page, open: true }),
    close: () => setState({ page, open: false }),
  };
}
