/**
 * The pages measured for #87. Keep them the same between runs, so a before and an after
 * measure the same thing. Paths are relative to the site under test (`--base`).
 *
 * - `signedIn: false` pages run in a fresh browser with no session.
 * - `signedIn: true` pages run with the session of PERF_USERNAME (see .env.perf.example).
 * - `messages` isn't a page: it's the chat panel opening over the signed-in feed, so it's
 *   measured as a Lighthouse timespan around that click instead of a page load.
 */
export const PAGES = [
  { id: "landing", label: "Landing", path: "/", signedIn: false },
  {
    id: "post",
    label: "Post",
    // The most active post on beta when #87 started: 2 comments, 5 votes, 3 quotes.
    path: "/post/neighborhood/what-makes-a-neighborhood-worth-living-in/6aa5daac654f650027857754",
    signedIn: false,
  },
  {
    id: "profile",
    label: "Profile",
    // The author with the most posts on beta when #87 started.
    path: "/profile/louisgirifalco",
    signedIn: false,
  },
  { id: "feed", label: "Feed", path: "/", signedIn: true },
  { id: "messages", label: "Messages", path: "/", signedIn: true, timespan: true },
];
