"use client";

import { Menu } from "lucide-react";
import { useProfileBackground } from "@/hooks/useProfileBackground";
import { OPEN_ACCOUNT_MENU_EVENT } from "@/lib/constants/accountMenu";
import {
  DEFAULT_PROFILE_BG_COLOR,
  DEFAULT_PROFILE_BG_PATTERN,
  getProfileBackgroundStyle,
} from "@/lib/utils/profileBackground";
import { useAppStore } from "@/store";
import type { ProfileBannerProps } from "@/types/profile";

/** The full-width banner at the top of a profile (redesign), with the phone menu button. */
export function ProfileBanner({ own, message }: ProfileBannerProps) {
  const { color, pattern } = useProfileBackground();
  const signedIn = useAppStore((s) => Boolean(s.user.data?._id || s.user.data?.id));
  const style = own
    ? getProfileBackgroundStyle(color, pattern, 36)
    : getProfileBackgroundStyle(DEFAULT_PROFILE_BG_COLOR, DEFAULT_PROFILE_BG_PATTERN, 36);

  return (
    <section
      aria-label="Profile banner"
      className={message
        ? "relative flex min-h-[120px] items-center justify-center overflow-hidden px-14 pt-3 pb-12 lg:min-h-[200px] lg:pb-20 lg:pl-[420px]"
        : "relative h-[120px] overflow-hidden lg:h-[200px]"}
    >
      <div className="absolute inset-0" style={style} data-testid="profile-cover" />
      {message && (
        <p className="relative m-0 max-w-md rounded-xl bg-white/80 px-4 py-2 text-center text-sm font-medium whitespace-pre-wrap text-slate-900 [overflow-wrap:anywhere] backdrop-blur-sm lg:text-base">
          {message}
        </p>
      )}
      {signedIn && (
        <button
          type="button"
          aria-label="Open menu"
          className="absolute top-2 right-2 flex size-11 items-center justify-center rounded-[12px] text-white hover:bg-white/10 focus-visible:outline-2 focus-visible:outline-white md:hidden"
          onClick={() => window.dispatchEvent(new Event(OPEN_ACCOUNT_MENU_EVENT))}
        >
          <Menu size={22} aria-hidden="true" />
        </button>
      )}
    </section>
  );
}
