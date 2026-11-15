"use client";

import { useEffect, useSyncExternalStore } from "react";

/**
 * The not-found and error screens render `<TourMissingMarker />`; the bar reads `useTourMissing()`
 * and then leaves the tour context (repository, commit, Copy link) out of the DOM. The server
 * render cannot know (the bar renders before the page), so the HTML still carries the chips and the
 * CSS rule on `[data-tour-missing]` hides them; hydration then removes them.
 */
let missing = false;
const listeners = new Set<() => void>();

function set(value: boolean) {
  missing = value;
  listeners.forEach((listener) => listener());
}

export function TourMissingMarker() {
  useEffect(() => {
    set(true);
    return () => set(false);
  }, []);
  return null;
}

export function useTourMissing(): boolean {
  return useSyncExternalStore(
    (listener) => {
      listeners.add(listener);
      return () => listeners.delete(listener);
    },
    () => missing,
    () => false,
  );
}
