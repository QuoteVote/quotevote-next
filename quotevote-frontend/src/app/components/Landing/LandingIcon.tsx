import type { ReactElement } from "react";
import { cn } from "@/lib/utils";
import type { LandingIconName, LandingIconProps } from "@/types/access";

const THUMB_UP =
  "M7 10v12m8-16-1 4h5.5a2 2 0 0 1 1.9 2.5l-2.3 8a2 2 0 0 1-1.9 1.5H5a2 2 0 0 1-2-2v-8a2 2 0 0 1 2-2h1.8a2 2 0 0 0 1.8-1.1L12 2a3.2 3.2 0 0 1 3 4Z";
const HEART = "M20 5a4.8 4.8 0 0 0-7 0l-1 1-1-1a4.9 4.9 0 0 0-7 7l8 8 8-8a4.8 4.8 0 0 0 0-7Z";

/** The shapes of the landing design's line icons, drawn on a 24 by 24 grid. */
const SHAPES: Record<LandingIconName, ReactElement> = {
  shield: (
    <>
      <path d="M12 22s7-3.5 7-10V5l-7-3-7 3v7c0 6.5 7 10 7 10z" />
      <path d="m9 12 2 2 4-4" />
    </>
  ),
  clock: (
    <>
      <circle cx="12" cy="12" r="9" />
      <path d="M12 7v5l3 2" />
    </>
  ),
  code: <path d="m8 7-5 5 5 5m8-10 5 5-5 5m-3-13-2 16" />,
  people: (
    <>
      <circle cx="9" cy="7" r="3" />
      <path d="M3 19v-2a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v2m2-15a3 3 0 0 1 0 6m4 9v-2a4 4 0 0 0-3-4" />
    </>
  ),
  quote: <path d="M10 11H5c0-3 1.7-5 4-6M19 11h-5c0-3 1.7-5 4-6M5 11h5v6H5zm9 0h5v6h-5z" />,
  vote: <path d="M5 12 3 15v5h18v-5l-2-3M3 15h18M9 7l4-4 5 5-4 4Zm2 5H7" />,
  chat: (
    <>
      <path d="M21 11.5a8.5 8.5 0 0 1-8.5 8.5c-1.5 0-2.8-.3-4-.9L4 20l.9-4A8.5 8.5 0 1 1 21 11.5Z" />
      <path d="M8 10h9m-9 4h6" />
    </>
  ),
  "thumb-up": <path d={THUMB_UP} />,
  "thumb-down": <path d={THUMB_UP} transform="rotate(180 12 12)" />,
  check: <path d="m5 12 4 4 10-9" />,
  cross: <path d="m6 6 12 12M18 6 6 18" />,
  heart: <path d={HEART} />,
  "heart-break": (
    <>
      <path d={HEART} />
      <path d="m12 6-2.5 4 4.5 2-2.5 4 1.5 2.8" />
    </>
  ),
  menu: <path d="M4 6h16M4 12h16M4 18h16" />,
};

/** A decorative line icon from the landing design. */
export function LandingIcon({ name, className }: LandingIconProps) {
  return (
    <svg viewBox="0 0 24 24" className={cn("ql-icon", className)} aria-hidden="true">
      {SHAPES[name]}
    </svg>
  );
}
