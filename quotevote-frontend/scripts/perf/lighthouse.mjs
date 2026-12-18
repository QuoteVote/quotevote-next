/**
 * Repeatable Lighthouse runs for the pages in ./pages.mjs (#87).
 *
 *   pnpm perf                                   # every page, mobile and desktop, 5 runs, beta
 *   pnpm perf --pages landing,post --runs 3     # a subset
 *   pnpm perf --base http://localhost:3000      # a local `pnpm build && pnpm start`
 *
 * Every run uses a new browser profile, so each load starts with an empty cache. Signed-in
 * pages log in once per round through the real login form with PERF_USERNAME and
 * PERF_PASSWORD (from .env.perf.local) and copy that session into each run; without them the
 * signed-in pages are skipped. Results go to perf-results/ (git-ignored): summary.md with the
 * median of each metric, summary.json with every run, and the HTML report of the median run.
 *
 * See docs/frontend/performance.md.
 */
import fs from "node:fs";
import path from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import dotenv from "dotenv";
import puppeteer from "puppeteer-core";
import lighthouse, { desktopConfig, generateReport, startFlow } from "lighthouse";
import { screenEmulationMetrics, userAgents } from "lighthouse/core/config/constants.js";
import { PAGES } from "./pages.mjs";

const FRONTEND_DIR = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "../..");
dotenv.config({ path: path.join(FRONTEND_DIR, ".env.perf.local"), quiet: true });

const DEFAULT_BASE = "https://beta.quote.vote";
const FORM_FACTORS = ["mobile", "desktop"];

const CHROME_CANDIDATES = [
  "/usr/bin/google-chrome",
  "/usr/bin/google-chrome-stable",
  "/usr/bin/chromium",
  "/usr/bin/chromium-browser",
  "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome",
  "C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe",
  "C:\\Program Files (x86)\\Google\\Chrome\\Application\\chrome.exe",
];

const { values: args } = parseArgs({
  options: {
    base: { type: "string", default: process.env.PERF_BASE_URL || DEFAULT_BASE },
    runs: { type: "string", default: "5" },
    pages: { type: "string", default: PAGES.map((page) => page.id).join(",") },
    form: { type: "string", default: FORM_FACTORS.join(",") },
    label: { type: "string", default: "run" },
    out: { type: "string" },
    chrome: { type: "string", default: process.env.CHROME_PATH },
    headed: { type: "boolean", default: false },
  },
});

const base = new URL(args.base).origin;
const runs = Number.parseInt(args.runs, 10);
if (!Number.isInteger(runs) || runs < 1) {
  throw new Error(`--runs must be a positive whole number, got "${args.runs}"`);
}

const forms = args.form.split(",").map((form) => form.trim());
for (const form of forms) {
  if (!FORM_FACTORS.includes(form)) throw new Error(`Unknown --form "${form}"`);
}

let pages = args.pages.split(",").map((id) => {
  const page = PAGES.find((candidate) => candidate.id === id.trim());
  if (!page) throw new Error(`Unknown page "${id}". Known: ${PAGES.map((p) => p.id).join(", ")}`);
  return page;
});

const credentials = {
  username: process.env.PERF_USERNAME ?? "",
  password: process.env.PERF_PASSWORD ?? "",
};
if (pages.some((page) => page.signedIn) && (!credentials.username || !credentials.password)) {
  console.warn(
    "[perf] PERF_USERNAME/PERF_PASSWORD are not set (see .env.perf.example). " +
      "Skipping the signed-in pages: " +
      pages
        .filter((page) => page.signedIn)
        .map((page) => page.id)
        .join(", ")
  );
  pages = pages.filter((page) => !page.signedIn);
}
if (pages.length === 0) throw new Error("No pages left to measure.");

const chromePath = args.chrome || CHROME_CANDIDATES.find((candidate) => fs.existsSync(candidate));
if (!chromePath) throw new Error("Chrome not found. Set CHROME_PATH or pass --chrome <path>.");

const stamp = new Date().toISOString().replace(/[:.]/g, "-").slice(0, 19);
const outDir = path.resolve(
  args.out ?? path.join(FRONTEND_DIR, "perf-results", `${args.label}-${stamp}`)
);
fs.mkdirSync(outDir, { recursive: true });

/** Lighthouse settings per form factor: its own mobile and desktop presets. */
function lighthouseSetup(form) {
  return {
    config: form === "desktop" ? desktopConfig : undefined,
    flags: {
      logLevel: "error",
      onlyCategories: ["performance"],
      formFactor: form,
      screenEmulation: screenEmulationMetrics[form],
      emulatedUserAgent: userAgents[form],
    },
  };
}

/** Puppeteer emulation matching Lighthouse's, so the page lays out the same before a timespan. */
function emulation(form) {
  const screen = screenEmulationMetrics[form];
  return {
    userAgent: userAgents[form],
    viewport: {
      width: screen.width,
      height: screen.height,
      deviceScaleFactor: screen.deviceScaleFactor,
      isMobile: screen.mobile,
      hasTouch: screen.mobile,
    },
  };
}

const median = (values) => {
  const sorted = values.filter((value) => typeof value === "number").sort((a, b) => a - b);
  if (sorted.length === 0) return null;
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

const audit = (lhr, id) => lhr.audits[id]?.numericValue ?? null;

/** Bytes over the network for scripts, from the network-requests audit (both modes have it). */
function scriptBytes(lhr) {
  const items = lhr.audits["network-requests"]?.details?.items ?? [];
  return items
    .filter((item) => item.resourceType === "Script")
    .reduce((total, item) => total + (item.transferSize ?? 0), 0);
}

function navigationMetrics(lhr) {
  const score = lhr.categories.performance?.score;
  return {
    score: typeof score === "number" ? Math.round(score * 100) : null,
    fcp: audit(lhr, "first-contentful-paint"),
    lcp: audit(lhr, "largest-contentful-paint"),
    tbt: audit(lhr, "total-blocking-time"),
    cls: audit(lhr, "cumulative-layout-shift"),
    si: audit(lhr, "speed-index"),
    ttfb: audit(lhr, "server-response-time"),
    jsBytes: scriptBytes(lhr),
  };
}

/** Logs in through the real form and returns the session (cookies and localStorage) it set. */
async function logIn(browser) {
  const context = await browser.createBrowserContext();
  try {
    const page = await context.newPage();
    await page.goto(`${base}/auths/login`, { waitUntil: "networkidle2" });
    await page.type("#email", credentials.username);
    await page.type("#password", credentials.password);
    await page.click("#tos");
    await page.click("#coc");
    await page.click('[data-testid="login-submit-button"]');
    await page.waitForFunction(() => !location.pathname.startsWith("/auths/login"), {
      timeout: 30_000,
    });
    const cookies = await context.cookies();
    if (!cookies.some((cookie) => cookie.name === "qv-token")) {
      throw new Error("Login didn't set the qv-token cookie");
    }
    const storage = await page.evaluate(() => Object.entries(localStorage));
    return { cookies, storage };
  } catch (error) {
    throw new Error(`[perf] Login as "${credentials.username}" failed: ${error.message}`);
  } finally {
    await context.close();
  }
}

/** A new browser profile, signed in with `session` when given, with an empty cache. */
async function freshPage(browser, form, session) {
  const context = await browser.createBrowserContext();
  const page = await context.newPage();
  await page.emulate(emulation(form));
  if (session) {
    await context.setCookie(...session.cookies);
    // Any same-origin page will do to write localStorage; robots.txt is the lightest.
    await page.goto(`${base}/robots.txt`);
    await page.evaluate((entries) => {
      for (const [key, value] of entries) localStorage.setItem(key, value);
    }, session.storage);
    const cdp = await page.createCDPSession();
    await cdp.send("Network.clearBrowserCache");
    await cdp.detach();
  }
  return { context, page };
}

/**
 * Whether the signed-in app shell is on the page. On beta `/` renders after the JavaScript
 * runs, so this waits for the shell (up to 30 s) instead of looking once.
 */
const isSignedIn = (page) =>
  page
    .waitForFunction(
      () =>
        Boolean(
          document.querySelector('[data-testid="desktop-messages-button"]') ||
          document.querySelector('[data-testid="authenticated-navigation"]')
        ),
      { timeout: 30_000 }
    )
    .then(
      () => true,
      () => false
    );

async function measureNavigation(browser, target, form, session) {
  const { context, page } = await freshPage(browser, form, session);
  try {
    const { config, flags } = lighthouseSetup(form);
    // Keep the session we just set; the cache is already empty.
    const result = await lighthouse(
      `${base}${target.path}`,
      { ...flags, disableStorageReset: Boolean(session) },
      config,
      page
    );
    if (!result?.lhr) throw new Error("Lighthouse returned no result");
    if (result.lhr.runtimeError) throw new Error(result.lhr.runtimeError.message);
    if (session && !(await isSignedIn(page))) {
      throw new Error("The page loaded signed out; the session didn't apply");
    }
    return { metrics: navigationMetrics(result.lhr), report: result.lhr };
  } finally {
    await context.close();
  }
}

/**
 * Runs in the page before the click on Messages. Times the panel inside the page, so DevTools
 * round trips and polling don't count: from the click event's own timestamp to the first frame
 * in which the panel is visible. The result is left on `window.__perfPanel`.
 */
function startPanelTimer() {
  const isOpen = () =>
    [...document.querySelectorAll('[data-testid="chat-page"]')].some((element) =>
      element.checkVisibility()
    );
  if (isOpen()) throw new Error("The Messages panel was already open before the click");

  const timer = { clickedAt: null, visibleAt: null };
  window.__perfPanel = timer;
  document.addEventListener(
    "click",
    (event) => {
      // Same clock as performance.now(): both count from the page's time origin.
      timer.clickedAt = event.timeStamp;
      const check = () => {
        if (isOpen()) timer.visibleAt = performance.now();
        else requestAnimationFrame(check);
      };
      requestAnimationFrame(check);
    },
    { capture: true, once: true }
  );
}

/** Opens the chat panel on the signed-in feed and measures from the click until it settles. */
async function measureMessages(browser, form, session) {
  const { context, page } = await freshPage(browser, form, session);
  try {
    await page.goto(`${base}/`, { waitUntil: "networkidle2", timeout: 60_000 });
    if (!(await isSignedIn(page))) throw new Error("The feed loaded signed out");

    const { config, flags } = lighthouseSetup(form);
    // Timespans can't simulate throttling, so they apply it in the browser.
    const flow = await startFlow(page, {
      config,
      flags: { ...flags, throttlingMethod: "devtools", disableStorageReset: true },
    });
    await flow.startTimespan({ name: "Open Messages" });
    const button =
      form === "mobile"
        ? 'nav[aria-label="Mobile navigation"] button[aria-label="Messages"]'
        : '[data-testid="desktop-messages-button"]';
    await page.evaluate(startPanelTimer);
    await page.click(button);
    await page.waitForFunction(() => window.__perfPanel.visibleAt !== null, { timeout: 30_000 });
    const panelMs = await page.evaluate(
      () => window.__perfPanel.visibleAt - window.__perfPanel.clickedAt
    );
    // The open panel keeps polling the API, and one request can stay open, so allow two in
    // flight (like networkidle2) and end the timespan after 15 s if it never settles. Whether
    // it settled is kept, so a run that hit the limit shows in the results. Only the limit
    // ends the wait quietly; any other error fails the run.
    const settled = await page
      .waitForNetworkIdle({ idleTime: 1_000, concurrency: 2, timeout: 15_000 })
      .then(
        () => true,
        (error) => {
          if (error?.name !== "TimeoutError") throw error;
          return false;
        }
      );
    if (!settled) console.warn(`Messages (${form}): the network didn't settle within 15 s`);
    await flow.endTimespan();

    const flowResult = await flow.createFlowResult();
    const lhr = flowResult.steps[0].lhr;
    return {
      metrics: {
        panelMs,
        tbt: audit(lhr, "total-blocking-time"),
        cls: audit(lhr, "cumulative-layout-shift"),
        inp: audit(lhr, "interaction-to-next-paint"),
        jsBytes: scriptBytes(lhr),
        settled,
      },
      report: flowResult,
    };
  } finally {
    await context.close();
  }
}

const browser = await puppeteer.launch({
  executablePath: chromePath,
  headless: !args.headed,
  defaultViewport: null,
  args: ["--no-first-run", "--no-default-browser-check"],
});
const chromeVersion = await browser.version();
const { default: lighthousePackage } = await import("lighthouse/package.json", {
  with: { type: "json" },
});

const results = new Map(); // `${page.id}:${form}` -> [{ metrics, report }]
const started = Date.now();
try {
  // One unmeasured request per page first, so a cold server or CDN cache doesn't land in run 1.
  for (const target of pages) {
    await fetch(`${base}${target.path}`).catch(() => undefined);
  }

  for (let round = 1; round <= runs; round += 1) {
    const session = pages.some((page) => page.signedIn) ? await logIn(browser) : null;
    // Rounds go page by page and form by form, so slow drift on the server spreads evenly.
    for (const target of pages) {
      for (const form of forms) {
        const key = `${target.id}:${form}`;
        process.stdout.write(`[perf] round ${round}/${runs} ${target.id} ${form} ... `);
        const pageSession = target.signedIn ? session : null;
        const run = target.timespan
          ? await measureMessages(browser, form, pageSession)
          : await measureNavigation(browser, target, form, pageSession);
        if (!results.has(key)) results.set(key, []);
        results.get(key).push(run);
        console.log(JSON.stringify(run.metrics));
      }
    }
  }
} finally {
  await browser.close();
}

const ms = (value) => (value === null ? "–" : `${Math.round(value)} ms`);
const secs = (value) => (value === null ? "–" : `${(value / 1000).toFixed(2)} s`);
const kb = (value) => (value === null ? "–" : `${Math.round(value / 1024)} KB`);
const cls = (value) => (value === null ? "–" : value.toFixed(3));

const summary = [];
const navigationRows = [];
const messagesRows = [];
for (const target of pages) {
  for (const form of forms) {
    const runsForKey = results.get(`${target.id}:${form}`) ?? [];
    // Medians for the numbers; `settled` (Messages) is counted instead.
    const metricNames = Object.keys(runsForKey[0]?.metrics ?? {}).filter(
      (name) => typeof runsForKey[0].metrics[name] !== "boolean"
    );
    const settledRuns = runsForKey.filter((run) => run.metrics.settled).length;
    const medians = Object.fromEntries(
      metricNames.map((name) => [name, median(runsForKey.map((run) => run.metrics[name]))])
    );
    summary.push({
      page: target.id,
      path: target.path,
      signedIn: target.signedIn,
      form,
      median: medians,
      ...(target.timespan ? { settledRuns } : {}),
      runs: runsForKey.map((run) => run.metrics),
    });

    // Keep the report of the run closest to the median (by score, then LCP; Messages by TBT).
    const distance = (run) =>
      target.timespan
        ? Math.abs((run.metrics.tbt ?? 0) - (medians.tbt ?? 0))
        : Math.abs((run.metrics.score ?? 0) - (medians.score ?? 0)) * 1e6 +
          Math.abs((run.metrics.lcp ?? 0) - (medians.lcp ?? 0));
    const medianRun = [...runsForKey].sort((a, b) => distance(a) - distance(b))[0];
    if (medianRun) {
      fs.writeFileSync(
        path.join(outDir, `${target.id}-${form}.html`),
        generateReport(medianRun.report, "html")
      );
    }

    const who = target.signedIn ? "signed in" : "signed out";
    if (target.timespan) {
      messagesRows.push(
        `| ${target.label} (${who}) | ${form} | ${ms(medians.panelMs)} | ${ms(medians.tbt)} | ` +
          `${ms(medians.inp)} | ${cls(medians.cls)} | ${kb(medians.jsBytes)} | ` +
          `${settledRuns}/${runsForKey.length} |`
      );
    } else {
      navigationRows.push(
        `| ${target.label} (${who}) | ${form} | ${medians.score ?? "–"} | ${secs(medians.fcp)} | ` +
          `${secs(medians.lcp)} | ${ms(medians.tbt)} | ${cls(medians.cls)} | ${secs(medians.si)} | ` +
          `${ms(medians.ttfb)} | ${kb(medians.jsBytes)} |`
      );
    }
  }
}

const lines = [
  `# Lighthouse: ${args.label}`,
  "",
  `- Site: ${base}`,
  `- Date: ${new Date().toISOString().slice(0, 16).replace("T", " ")} UTC`,
  `- Lighthouse ${lighthousePackage.version}, ${chromeVersion}`,
  `- Median of ${runs} run(s) per page and form factor, each in a new browser profile`,
  "",
];
if (navigationRows.length) {
  lines.push(
    "| Page | Form | Score | FCP | LCP | TBT | CLS | Speed Index | Server response | JS transferred |",
    "| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |",
    ...navigationRows,
    ""
  );
}
if (messagesRows.length) {
  lines.push(
    "Messages is measured from the click that opens the chat panel on the feed until the network " +
      "settles (at most 15 s); the last column counts the runs that settled before that limit:",
    "",
    "| Panel | Form | Click to visible | TBT | INP | CLS | JS loaded on open | Network settled |",
    "| --- | --- | --- | --- | --- | --- | --- | --- |",
    ...messagesRows,
    ""
  );
}

fs.writeFileSync(path.join(outDir, "summary.md"), lines.join("\n"));
fs.writeFileSync(
  path.join(outDir, "summary.json"),
  JSON.stringify({ base, runs, forms, date: new Date().toISOString(), results: summary }, null, 2)
);
console.log(`\n${lines.join("\n")}`);
console.log(
  `[perf] done in ${Math.round((Date.now() - started) / 60000)} min; results in ${outDir}`
);
