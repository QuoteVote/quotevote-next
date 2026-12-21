# Frontend performance (#87)

How to measure the frontend's speed the same way every time, so a change can be compared with what came before. Two tools, both run from `quotevote-frontend/`:

- `pnpm perf` runs Lighthouse against a fixed set of pages and reports the median of several runs.
- `pnpm analyze` shows what's in the JavaScript bundles and why.

## Where to measure

- **Baseline and before/after results:** `https://beta.quote.vote`, the default. It's the real production build on the real hosting, and `main` deploys there.
- **Checking a change before opening a PR:** a local production build (`pnpm build && pnpm start`), then `pnpm perf --base http://localhost:3000`. Local numbers are only comparable with other local numbers from the same machine. Never put them next to beta numbers.

## Pages

Fixed in `scripts/perf/pages.mjs`, so every run measures the same thing:

| Id         | What                                   | Session    |
| ---------- | -------------------------------------- | ---------- |
| `landing`  | `/` (signed out it's the landing page) | signed out |
| `post`     | a post with comments, votes and quotes | signed out |
| `profile`  | an active author's profile             | signed out |
| `feed`     | `/` (signed in it's the feed)          | signed in  |
| `messages` | opening the chat panel over the feed   | signed in  |

Messages isn't a page of its own: it's a panel that slides over the feed. It's measured as a Lighthouse timespan, from the click on Messages until the network is quiet (at most two requests in flight for 1 s, since the open panel keeps polling; at most 15 s). The results table counts the runs that settled before that limit, so a run that kept polling is visible. Its results are the time from the click until the panel is visible (timed inside the page, from the click event to the first frame that shows the panel), Total Blocking Time, Interaction to Next Paint, layout shift, and the JavaScript downloaded on opening. A timespan has no performance score.

## Running Lighthouse

```bash
pnpm perf                                  # all pages, mobile and desktop, 5 runs each, on beta
pnpm perf --pages landing,post --runs 3    # some pages, fewer runs
pnpm perf --form mobile                    # one form factor
pnpm perf --label before-images            # names the results folder
pnpm perf --headed                         # watch the browser
```

It uses the Chrome installed on your machine (set `CHROME_PATH` if it isn't found).

**Signed-in pages** need an account. Copy `.env.perf.example` to `.env.perf.local` (git-ignored) and set `PERF_USERNAME` and `PERF_PASSWORD` to an ordinary member account on the site you're measuring. Without them the feed and Messages are skipped, and the signed-out pages still run. The script logs in through the real login form once per round and copies that session into each run.

**Results** go to `perf-results/<label>-<date>/` (git-ignored):

- `summary.md`: the median tables, ready to paste into an issue or PR
- `summary.json`: every run's numbers
- `<page>-<form>.html`: the full Lighthouse report of the run closest to the median

### How a run works

- Lighthouse's own mobile and desktop presets: for mobile, a Moto G Power-sized screen with slow 4G and a 4× CPU slowdown. Page loads use Lighthouse's simulated throttling. The Messages timespan applies the same limits in the browser, since a timespan can't simulate them.
- Every run starts in a new browser profile, so the browser cache is always empty.
- Before measuring, each page is requested once without measuring, so a cold server or CDN cache doesn't land in the first run.
- Rounds go through every page and form factor in turn, so slow drift on the server spreads over all pages instead of hitting one.
- The tables report the median of each metric across the runs. 5 runs is the default, and fewer runs make the median less reliable.

### Comparing before and after

Use the same site, pages, number of runs and machine for both. Network and server load still move the numbers a little from one run to the next, so read a difference of a few points of score or a few tens of milliseconds as noise. Bytes of JavaScript are the steadiest number.

## What's in the bundles

```bash
pnpm analyze             # builds an analysis and opens it at http://localhost:4100
pnpm analyze --output    # writes it to .next/diagnostics/analyze/ instead of serving it
```

This is Next.js's built-in analyzer (`next analyze`). It reads the same Turbopack build that `pnpm build` produces, shows each route's client and server modules, and explains why a module is included. `@next/bundle-analyzer` only works with webpack builds, so it isn't used. Like `pnpm build`, it needs `NEXT_PUBLIC_GRAPHQL_ENDPOINT` or `NEXT_PUBLIC_SERVER_URL` set (in `.env.local`).
