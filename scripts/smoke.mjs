// Smoke test for a built site (docs/STATIC_PLAN.md ST-4.1): pass/fail checks
// of what the static switch could break. Exits 1 if any check fails.
//
//   node scripts/smoke.mjs [base] [--quick] [--no-browser]
//
// base defaults to http://localhost:3000 (npm start). Against localhost every
// page in the sitemap is fetched, with its share image; --quick (the default
// for any other host, e.g. the live site) fetches a sample. The browser
// checks use Playwright when it's installed; --no-browser skips them.
//
// HTTP: every sitemap page (status, type, share image 1200x630 PNG), the 404
// page, redirects, Compare's matchup titles and cards, the data files and
// their types, the long cache on hashed assets.
// Browser: in-site navigation without full reloads, search, Compare with two
// and three athletes (no doubled tags, no hydration errors), the service
// worker and the offline page, and no console errors on the pages visited.

const args = process.argv.slice(2);
const BASE = (args.find((a) => !a.startsWith("--")) ?? "http://localhost:3000").replace(/\/$/, "");
const LOCAL = /^https?:\/\/(localhost|127\.0\.0\.1)/.test(BASE);
const QUICK = args.includes("--quick") || !LOCAL;
const BROWSER = !args.includes("--no-browser");

// athletes the checks use: track and XC, XC only, an alum from 2010
const A = 8919557; // Izzy Gabay
const B = 8327852; // Brandon Kiefer
const C = 7367490; // Estella Clevenger (cross country only)

let failed = 0;
let passed = 0;
const check = (name, ok, detail = "") => {
  if (ok) passed++;
  else failed++;
  if (!ok || process.env.SMOKE_VERBOSE) console.log(`${ok ? "PASS" : "FAIL"}  ${name}${detail ? `  (${detail})` : ""}`);
  return ok;
};

/** a site URL (absolute stevens-stats.com, or a path) on the base being tested */
const local = (u) => BASE + new URL(u, "https://stevens-stats.com").pathname + new URL(u, "https://x").search;

const get = (path, init) => fetch(path.startsWith("http") ? path : BASE + path, { redirect: "manual", ...init });

/** PNG width and height from its header */
const pngSize = (buf) =>
  buf.length > 24 && buf.toString("ascii", 12, 16) === "IHDR"
    ? [buf.readUInt32BE(16), buf.readUInt32BE(20)]
    : null;

async function pool(items, n, fn) {
  const queue = [...items];
  await Promise.all(Array.from({ length: n }, async () => {
    while (queue.length) await fn(queue.shift());
  }));
}

const tag = (html, re) => html.match(re)?.[1]?.replace(/&amp;/g, "&");
const ogImage = (html) => tag(html, /<meta property="og:image" content="([^"]+)"/);
const title = (html) => tag(html, /<title>([^<]*)<\/title>/);

async function checkImage(name, url) {
  const r = await get(url);
  const buf = Buffer.from(await r.arrayBuffer());
  const size = pngSize(buf);
  return check(
    name,
    r.status === 200 && (r.headers.get("content-type") ?? "").startsWith("image/png") && size?.[0] === 1200 && size?.[1] === 630,
    `${r.status} ${r.headers.get("content-type")} ${size?.join("x")}`
  );
}

// ---- HTTP -------------------------------------------------------------------

async function httpChecks() {
  // every page in the sitemap (or a sample), and each distinct share image
  const sm = await get("/sitemap.xml");
  const xml = await sm.text();
  check("sitemap.xml", sm.status === 200 && (sm.headers.get("content-type") ?? "").includes("xml"), `${sm.status}`);
  let pages = [...xml.matchAll(/<loc>([^<]+)<\/loc>/g)].map((m) => m[1]);
  check("sitemap lists the site", pages.length > 1000, `${pages.length} URLs`);
  if (QUICK) pages = pages.filter((_, i) => i % 40 === 0);
  const images = new Set();
  let pageFails = 0;
  await pool(pages, 16, async (u) => {
    const r = await get(local(u));
    const html = await r.text();
    const ok = r.status === 200 && (r.headers.get("content-type") ?? "").startsWith("text/html") && !!title(html);
    if (!ok) pageFails += !check(`page ${u}`, false, `${r.status} ${r.headers.get("content-type")}`);
    // a static site has no image resizer: nothing may point at /_next/image
    if (html.includes("/_next/image")) pageFails += !check(`no /_next/image on ${u}`, false);
    const img = ogImage(html);
    if (img) images.add(img);
    else pageFails += !check(`share image named on ${u}`, false);
  });
  check(`${pages.length} sitemap pages load, each naming a share image`, pageFails === 0);
  let imgFails = 0;
  await pool([...images], 16, async (u) => {
    if (!(await checkImage(`share image ${u}`, local(u)))) imgFails++;
  });
  check(`${images.size} share images are 1200x630 PNGs`, imgFails === 0);

  // the 404 page, with its status
  for (const p of ["/athlete/1", "/meet/not-a-meet", "/no/such/page", "/compare-card-data.json"]) {
    const r = await get(p);
    const html = await r.text();
    check(`404 ${p}`, r.status === 404 && html.includes("Off the track"), `${r.status}`);
  }

  // redirects
  const redirect = async (p, status, to) => {
    const r = await get(p);
    const loc = r.headers.get("location") ?? "";
    const target = loc && new URL(loc, BASE).pathname;
    check(`redirect ${p}`, r.status === status && (to instanceof RegExp ? to.test(target) : target === to), `${r.status} -> ${loc}`);
  };
  await redirect("/home", 308, "/");
  await redirect("/records", 307, /^\/records\/(indoor|outdoor|xc)\/(men|women)$/);
  await redirect(`/athlete/${A}/`, 308, `/athlete/${A}`);

  // Compare: the generic page, then matchups (the page function and the card)
  const plain = await (await get("/compare")).text();
  check("Compare without athletes is the generic page", title(plain) === "Compare Athletes — Stevens Stats", title(plain));
  for (const q of [`a=${A}&b=${B}`, `a=${A}&b=${B}&c=${C}`]) {
    const r = await get(`/compare?${q}`);
    const html = await r.text();
    const t = title(html) ?? "";
    check(`Compare ?${q} names the matchup`, r.status === 200 && / vs .+ — Stevens Stats$/.test(t), t);
    const img = ogImage(html) ?? "";
    check(`Compare ?${q} points at its card`, img.includes(`/api/og/compare?${q}`), img);
    await checkImage(`Compare card ?${q}`, local(img || `/api/og/compare?${q}`));
    // Locally the function's own header shows (s-maxage, a day at the edge).
    // On Vercel the edge takes s-maxage for itself and sends browsers
    // "public, max-age=0"; there, x-vercel-cache says the edge caches it.
    const cr = await get(`/api/og/compare?${q}`);
    const cache = cr.headers.get("cache-control") ?? "";
    const edge = cr.headers.get("x-vercel-cache");
    check(
      `Compare card ?${q} is cached at the edge, not forever`,
      !cache.includes("immutable") && (cache.includes("s-maxage") || !!edge),
      `${cache}${edge ? `; x-vercel-cache ${edge}` : ""}`
    );
  }
  const unknown = await (await get(`/compare?a=${A}&b=999`)).text();
  check("Compare with an unknown athlete is the generic page", title(unknown) === "Compare Athletes — Stevens Stats", title(unknown));

  // data files and their types
  const typed = async (p, type, test = () => true) => {
    const r = await get(p);
    const body = await r.text();
    check(`${p} (${type})`, r.status === 200 && (r.headers.get("content-type") ?? "").startsWith(type) && test(body), `${r.status} ${r.headers.get("content-type")}`);
  };
  await typed("/robots.txt", "text/plain", (b) => b.includes("GPTBot") && b.includes("Sitemap:"));
  await typed("/manifest.webmanifest", "application/manifest+json", (b) => !!JSON.parse(b).name);
  await typed("/schedule.ics", "text/calendar", (b) => b.startsWith("BEGIN:VCALENDAR"));
  for (const f of ["search-index", "athlete-list", "calendar", "progression", "roster-all", "archives-index", "top10-pending", "top10-pending-relays"]) {
    await typed(`/${f}.json`, "application/json", (b) => JSON.parse(b) != null);
  }
  await typed(`/compare-data/${A}`, "application/json", (b) => JSON.parse(b) != null);
  await typed("/sw.js", "application/javascript");
  await typed("/offline", "text/html", (b) => b.includes("offline"));

  // hashed assets cached for a year
  const home = await (await get("/")).text();
  const asset = home.match(/\/_next\/static\/[^"']+\.js/)?.[0];
  const ar = asset ? await get(asset) : null;
  check("hashed assets cached a year", !!ar && ar.status === 200 && (ar.headers.get("cache-control") ?? "").includes("immutable"), ar?.headers.get("cache-control") ?? "no asset");
}

// ---- browser ----------------------------------------------------------------

async function browserChecks() {
  let chromium;
  try {
    ({ chromium } = await import("playwright"));
  } catch {
    try {
      const { createRequire } = await import("node:module");
      ({ chromium } = createRequire(import.meta.url)("playwright"));
    } catch {
      console.log("SKIP  browser checks (Playwright isn't installed)");
      return;
    }
  }
  const browser = await chromium.launch();
  const context = await browser.newContext();
  const page = await context.newPage();
  const errors = [];
  // an athlete without a photo is a 404 from Cloudinary, and the page shows
  // their initials instead (components/ui/AthletePhoto.tsx): expected, so the
  // browser's "Failed to load resource" line for it isn't an error here
  let missingPhotos = 0;
  page.on("response", (r) => {
    if (r.status() === 404 && new URL(r.url()).hostname === "res.cloudinary.com") missingPhotos++;
  });
  page.on("console", (m) => {
    if (m.type() !== "error") return;
    if (m.text().startsWith("Failed to load resource") && missingPhotos > 0) {
      missingPhotos--;
      return;
    }
    errors.push(`${page.url()}: ${m.text()}`);
  });
  page.on("pageerror", (e) => errors.push(`${page.url()}: ${e.message}`));
  page.on("response", (r) => {
    const u = new URL(r.url());
    if (u.origin === new URL(BASE).origin && r.status() >= 400) errors.push(`${r.status()} ${u.pathname}${u.search}`);
  });

  // in-site navigation: home -> an athlete -> a meet -> Top 10, without a full reload
  await page.goto(BASE + "/", { waitUntil: "networkidle" });
  await page.evaluate(() => (window.__smoke = 1));
  const stillSpa = () => page.evaluate(() => window.__smoke === 1);
  const follow = async (selector, pattern, name) => {
    await page.locator(selector).first().click();
    await page.waitForURL(pattern, { timeout: 15000 }).catch(() => {});
    await page.waitForLoadState("networkidle");
    check(`navigate to ${name} in the page`, pattern.test(page.url()) && (await stillSpa()), page.url());
  };
  await follow('main a[href^="/athlete/"]', /\/athlete\/\d+$/, "an athlete");
  await follow('main a[href^="/meet/"]', /\/meet\/[^/]+$/, "a meet");
  await follow('header a[href^="/records"]', /\/records\/[a-z]+\/[a-z]+$/, "Top 10");

  // search
  await page.keyboard.press("Control+k");
  const box = page.locator('input[aria-label="Search athletes, meets and pages"]');
  await box.waitFor({ timeout: 5000 }).catch(() => {});
  await box.fill("Gabay");
  check("search finds an athlete", await page.getByText("Izzy Gabay").first().isVisible({ timeout: 5000 }).catch(() => false));
  await box.fill("MAC Outdoor");
  check("search finds a meet", await page.getByText(/MAC Outdoor/i).first().isVisible({ timeout: 5000 }).catch(() => false));
  await page.keyboard.press("Escape");

  // Compare with two and three athletes, served by the page function
  for (const q of [`a=${A}&b=${B}`, `a=${A}&b=${B}&c=${C}`]) {
    const before = errors.length;
    await page.goto(`${BASE}/compare?${q}`, { waitUntil: "networkidle" });
    await page.getByText("Head to head", { exact: false }).first().waitFor({ timeout: 15000 }).catch(() => {});
    const head = await page.evaluate(() => {
      const n = (sel) => document.head.querySelectorAll(sel).length;
      return {
        tags: [n("title"), n('meta[name="description"]'), n('link[rel="canonical"]'), n('meta[property="og:title"]'), n('meta[property="og:image"]'), n('meta[name="twitter:title"]')],
        title: document.title,
        filled: !document.body.innerText.includes("Loading the comparison"),
      };
    });
    check(`Compare ?${q} fills in`, head.filled);
    check(`Compare ?${q}: each tag once in the head after loading`, head.tags.every((c) => c === 1), head.tags.join(","));
    check(`Compare ?${q}: the tab names the matchup`, / vs .+ — Stevens Stats$/.test(head.title), head.title);
    check(`Compare ?${q}: no errors while loading`, errors.length === before, errors.slice(before).join(" | "));
  }

  // no console errors on the main kinds of page
  for (const p of ["/", `/athlete/${A}`, `/athlete/${C}`, "/meet", "/records/xc/men", "/events", "/history", "/roster", "/history/archives"]) {
    const before = errors.length;
    await page.goto(BASE + p, { waitUntil: "networkidle" });
    check(`no console errors on ${p}`, errors.length === before, errors.slice(before).join(" | "));
  }

  // the service worker, and the offline page with the network off
  const sw = await page
    .evaluate(() => Promise.race([navigator.serviceWorker.ready.then(() => true), new Promise((r) => setTimeout(() => r(false), 10000))]))
    .catch(() => false);
  check("service worker registers", sw);
  if (sw) {
    await page.reload({ waitUntil: "networkidle" }); // let the worker control the page
    await context.setOffline(true);
    await page.goto(`${BASE}/history/archives/decades/1900s`, { waitUntil: "domcontentloaded" }).catch(() => {});
    check("offline: an unvisited page shows the offline page", await page.getByText("You're offline").first().isVisible({ timeout: 5000 }).catch(() => false));
    await context.setOffline(false);
  }
  await browser.close();
}

await httpChecks();
if (BROWSER) await browserChecks();
console.log(`\nsmoke: ${passed} passed, ${failed} failed (${BASE}${QUICK ? ", quick" : ""})`);
process.exit(failed ? 1 : 0);
