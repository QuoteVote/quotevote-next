import { Figtree, Montserrat, Newsreader, Plus_Jakarta_Sans } from "next/font/google";

/** Body font of the approved redesign (app shell and redesigned pages). */
export const redesignFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800"],
  variable: "--font-redesign",
  display: "swap",
});

/** The QUOTE.VOTE wordmark. */
export const wordmarkFont = Montserrat({
  subsets: ["latin"],
  weight: ["800"],
  variable: "--font-wordmark",
  display: "swap",
});

/**
 * The italic accent line of the access pages' headlines. The design loads only the
 * 500 italic and lets the browser embolden it, so this does the same.
 */
export const redesignItalicFont = Plus_Jakarta_Sans({
  subsets: ["latin"],
  weight: ["500"],
  style: ["italic"],
  variable: "--font-redesign-italic",
  display: "swap",
});

/** The quote text the composer's post content field is written in (Create quote). */
export const quoteFont = Newsreader({
  subsets: ["latin"],
  weight: ["500"],
  variable: "--font-quote",
  display: "swap",
});

/** The signed-in home feed's font, from its design. */
export const feedFont = Figtree({
  subsets: ["latin"],
  weight: ["400", "500", "600", "700", "800", "900"],
  variable: "--font-feed",
  display: "swap",
});
