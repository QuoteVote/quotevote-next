/**
 * Whether the reader closed the home page's Featured posts for this browser tab session (#996).
 * Kept in sessionStorage, so it holds through refreshes and filter changes and resets in a new
 * session. Only the reader's view changes; the admin's picks stay as they are.
 */
export const FEATURED_DISMISSED_KEY = "qv:home-featured-dismissed";

const listeners = new Set<() => void>();
// Used when sessionStorage can't be read or written, so the close button still works.
let fallback = false;

export function isFeaturedDismissed(): boolean {
  try {
    return window.sessionStorage.getItem(FEATURED_DISMISSED_KEY) === "1" || fallback;
  } catch {
    return fallback;
  }
}

export function dismissFeatured(): void {
  fallback = true;
  try {
    window.sessionStorage.setItem(FEATURED_DISMISSED_KEY, "1");
  } catch {
    // Private mode or storage turned off: the in-memory flag covers this page view.
  }
  listeners.forEach((listener) => listener());
}

export function subscribeFeaturedDismissed(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

/** Test helper: forget a dismissal. */
export function resetFeaturedDismissed(): void {
  fallback = false;
  try {
    window.sessionStorage.removeItem(FEATURED_DISMISSED_KEY);
  } catch {
    // Nothing stored.
  }
  listeners.forEach((listener) => listener());
}
