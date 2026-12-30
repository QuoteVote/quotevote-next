"use client";

import { useSyncExternalStore } from "react";
import {
  dismissFeatured,
  isFeaturedDismissed,
  subscribeFeaturedDismissed,
} from "@/lib/utils/featuredDismissal";

/** Whether the reader closed Featured posts this session, and the function that closes it. */
export function useFeaturedDismissed(): { dismissed: boolean; dismiss: () => void } {
  const dismissed = useSyncExternalStore(
    subscribeFeaturedDismissed,
    isFeaturedDismissed,
    () => false
  );
  return { dismissed, dismiss: dismissFeatured };
}
