# Fully static: plan

Moving the site off Next.js's server and onto plain static files, so page
views stop counting against Vercel's **ISR reads** (911k of 1M on Dec 23,
with the busiest day 27 days from dropping out of the window). Work it top
to bottom; each item is one small, themed commit (or a few) on the cross
country side branch, `claude/places-honors-179766209810416`.

Status key: `[ ]` to do, `[~]` in progress, `[x]` done, `[?]` needs your call.

## Why, in one paragraph

Today Vercel runs the site as a Next.js app. Every page is built ahead of
time, but Vercel stores those pages as "prerendered" (ISR) outputs, and
each time a visit misses its edge cache it bills one read per 8 KB of the
page. A static site is just files: Vercel serves them from its CDN like any
website, with no ISR reads at all. What stays metered on the free plan is
edge requests (every file served), data transfer, and function calls,
the last only for Compare's share card (below).

## What stays the same

- Every page, URL and feature, including search, Compare, charts, photos,
  share cards, the calendar feed, offline support and the service worker.
- The data refresh (the "Update data" Action), the scraper, and the commit
  to `master` that triggers a deploy.
- `next dev` for local work. Pages are still written as Next.js App Router
  pages; only the build's output changes.

## What changes

- **The build.** `next build` writes the whole site to `out/` (one HTML
  file, one page-data file and one share image per page). A new script then
  arranges it in Vercel's Build Output format (`.vercel/output/`): the
  files, a routing table, and two small functions.
- **Compare's share card.** It's drawn per matchup (157k possible pairs), so
  it can't be prebuilt. Two small Vercel Functions keep it working:
  1. the card itself, at the same address as now (`/api/og/compare?a=&b=&c=`);
  2. Compare links with athletes in them (`/compare?a=…`) get the static
     Compare page with that matchup's title and card swapped into its head,
     so iMessage/Slack/Facebook previews still name the athletes. Same
     links as today: nothing to change in shared links or the Share button.
- **Redirects** (`/home` → `/`, `/records` → the season's board) move from
  `next.config.mjs` into the routing table, written at build time, so
  `/records` still follows the build day as now.
- **`npm start`** serves the built output locally through a small script
  (`next start` can't serve a static export), functions included.

## Findings from a trial static build (Dec 23)

A copy of the branch built with `output: "export"` and these fixes:
1. Four metadata files need `export const dynamic = "force-static"`:
   `app/manifest.ts`, `app/opengraph-image.tsx`,
   `app/history/opengraph-image.tsx`, `app/history/archives/opengraph-image.tsx`.
2. `/api/og/compare` can't be a route in a static build (it reads the URL).
3. `/compare`'s `generateMetadata` reads the query string; a static page
   can't. The generic metadata stays in the page; the matchup version moves
   to the function.
4. `/home/[post_id]` fails when there are no blog posts ("at least one
   route must be generated"); there are none right now.
5. Next warns that `redirects` don't apply to an export (above).

With those, the export **succeeded**: 10,294 files, 524 MB
(HTML 144 MB, page data 132 MB, share images 240 MB, scripts 2 MB). Today's
server build is 557 MB, so size isn't new. Two things the output needs from
the routing table:
- **Clean URLs.** Pages are `athlete/8919557.html`; the site's links are
  `/athlete/8919557`.
- **Share images have no file extension** (`athlete/8919557/opengraph-image`),
  so they need `Content-Type: image/png` set, or link previews may ignore them.

Other notes:
- `scraper/top10_report.py` reads the built Top 10 lists from
  `.next/server/app/top10-pending*.json.body`; with an export they're at
  `out/top10-pending*.json`.
- Compare's athletes come from the URL in the browser (`useSearchParams`
  inside a `Suspense` with an empty fallback), so the static Compare page's
  HTML is blank until its script runs. It needs a real placeholder.
- The Compare card's code (`lib/ogCard.ts`) imports the whole data layer
  (9.7 MB of JSON, 6.6 MB of it `performances.json`), and `lib/ogParts.tsx`
  reads the logo from `process.cwd()/public`. Neither works as-is in a function.
- `next/og` (Satori) in Node loads `resvg.wasm` and `Geist-Regular.ttf`
  from beside its own file (`import.meta.url`), so a bundled function has to
  ship that folder with it.
- Vercel builds a **preview of every commit on this branch** (GitHub shows
  "Vercel: Deployment has completed"). Every phase below can be tried on
  Vercel before anything goes live.

## Decisions

- [x] **D1. When it goes live.** Decided Dec 23: one push, cross country
  and static together, once Phase 5 passes.
- [x] **D2. Compare share previews.** Decided Dec 23: keep the per-matchup
  cards, with the two functions.
- [x] **D3. Host.** Decided Dec 23: stay on Vercel for now.
- [x] **D4. Baseline (Dec 23, 30 days).**
  - ISR reads: 911k of 1M.
  - Fast Data Transfer: 2.52 GB of 100 GB (outgoing about 100–270 MB a day).
  - Function invocations: 5,904 of 1M (today's server-rendered Compare
    pages, up to ~870 a day).
  - Edge requests: not shown on the Usage page.
  - Fast Origin Transfer: Vercel warned at 75% (Dec 24; about 7.5 GB of
    Hobby's 10 GB). It counts bytes sent from functions and the ISR cache
    to the edge, so it's the same server-rendered pages as the ISR reads.

  Static files add to data transfer (roughly the bytes the ISR reads
  counted, 911k × 8 KB ≈ 7.5 GB a month at most), well inside 100 GB.

## Phase 1: The app exports cleanly (done Dec 23)

Each step kept the server build working until ST-1.7 switched over.

- [x] **ST-1.1** `export const dynamic = "force-static"` on the four
  metadata files (finding 1); `app/robots.ts` and `app/sitemap.ts` needed it
  too (added in ST-1.7). Their output didn't change.
- [x] **ST-1.2** Blog posts with none to show: `generateStaticParams` returns
  one placeholder, `/home/0`, when there are no posts. It isn't a post, so
  it renders the 404 page (post ids start at 1, and the sitemap lists only
  real posts). Checked in the export.
- [x] **ST-1.3** `lib/compareMeta.ts`: a shared link's title, social
  title, description, canonical and card URL, from the query and a lookup
  (id → name and sports). `sportsOf` moved to `lib/sports.ts` (ogParts reads
  the logo from disk). Compare's tags were byte-identical before and after
  for six test links.
- [x] **ST-1.4** Compare's `Suspense` fallback is the title and "Loading the
  comparison…", not a blank page. Checked in the exported HTML.
- [x] **ST-1.5** `lib/og/compareCard.tsx` draws the card from ready-made
  panels; loading them is the caller's job. The card was pixel-identical
  before and after for six test links.
- [x] **ST-1.6** `lib/routes.mjs` holds the two redirects; `next.config.mjs`
  reads them.
- [x] **ST-1.7** `output: "export"`: `next build` writes `out/` (10,299
  files). Gone from the app: `/api/og/compare` and Compare's per-matchup
  metadata, which the functions take over in Phase 2. Next's redirects
  apply only under `next dev`.
- [x] **ST-1.8** `scraper/top10_report.py` reads `out/top10-pending*.json`
  (falling back to the old server-build path).
- [x] **ST-1.9** The export against a server build of the commit before the
  switch, ignoring build ids and script file names:
  - all **1,624 pages** byte-identical;
  - all 1,581 share images identical;
  - all 527 Compare data files identical;
  - the data files identical except `schedule.ics`'s build timestamp.

  The only changes are the two expected ones: Compare is now a built page
  (it was rendered per visit), and the server's error page
  (`_global-error`) is gone.

## Phase 2: The two functions (done Dec 23)

- [x] **ST-2.1** The build writes `/compare-card-data.json`
  (`lib/og/compareData.ts`, `app/compare-card-data.json/route.ts`): for each
  of the 562 athletes with a profile, the name, year label, top mark,
  initials, photo id and sports, all from the share cards' own helpers.
  80 KB.
- [x] **ST-2.2** The card's parts no longer need the disk or `lib/data`:
  - `lib/og/logo.ts` holds the logo, which the bundle swaps for an
    inlined copy;
  - `lib/og/photo.ts` has `ogPhotoUrlFor(publicId, w, h)`;
  - `lib/compareMeta.ts` already took a lookup (ST-1.3).

  Seven share cards pixel-identical to the last build.
- [x] **ST-2.3** `functions/og-compare.ts`: the card.
  - Ids validated as in `lib/compareMeta.ts`; up to three; unknown ids are
    left out, as before.
  - It sends the old route's Cache-Control (a day at the edge, then
    stale-while-revalidate a week). `@vercel/og` adds a year-long immutable
    one by itself, which the function drops.
- [x] **ST-2.4** `functions/compare-page.ts`: the built Compare page with the
  matchup's values in the same 19 tags the per-visit page had (title,
  description, canonical, 8 Open Graph, 8 Twitter), HTML-escaped. Any
  surprise (unknown ids, a tag missing or doubled) serves the page
  unchanged. Same caching. `TITLE_TEMPLATE` moved to `lib/site.ts`.
- [x] **ST-2.5** `scripts/build-functions.mjs` (esbuild, a new dev
  dependency) writes `build/functions/<name>/index.mjs`, about 210 KB each,
  with `@vercel/og`'s folder (2.4 MB) beside the card's.
- [x] **ST-2.6** Run in plain Node, outside Next:
  - The card for six links (2 and 3 athletes, XC-only plus an old
    athlete, an unknown id, two unknown ids, no query) is
    **pixel-identical** to the old route's.
  - The page's 19 tags for five links are **identical** to the old
    server-rendered page's. Without a query it serves the built page
    byte for byte, and after `</head>` it never changes anything.
  - Cold start from a fresh process: card 0.6 s (mostly drawing), page
    0.07 s.

## Phase 3: Vercel's Build Output (done Dec 23)

- [x] **ST-3.1** `scripts/vercel-output.mjs` copies `out/` to
  `.vercel/output/static/`, leaving out `compare-card-data.json` (the
  functions bundle their own copy).
- [x] **ST-3.2** Overrides:
  - 1,624 pages at clean URLs; `index.html` is served at `/` by default;
  - 1,581 share images as `image/png`;
  - Compare's data files as JSON;
  - `schedule.ics` as `text/calendar`;
  - the manifest as `application/manifest+json`.
- [x] **ST-3.3** `config.json`, 7 routes, in the planned order. `/records`
  follows `BUILD_DAY`.
- [x] **ST-3.4** The functions sit at `api/og/compare.func` (the old URL)
  and `api/compare-page.func` (reached through the `/compare` rewrite), with
  `nodejs24.x` and the Node launcher.
- [x] **ST-3.5** `vercel.json`: `framework: null`. `npm run build` runs
  `scripts/build.mjs`: next build, then build-functions, then
  vercel-output, with one `BUILD_DAY` for all three (`next.config.mjs` reads
  it). Locally it takes about 4 minutes; `.vercel/` and `/build` were already
  git-ignored.
- [x] **ST-3.6** `npm start` runs `scripts/serve.mjs`, which follows
  `config.json` (routes, overrides, functions). Checked on 26 URLs covering
  every rule: status, content type and redirect target as intended,
  Compare's title swapped through the rewrite, the site's own 404 page,
  and the year-long cache on `/_next/static`.
- Vercel accepted it: the preview of `53df130` (the switch) reads
  "Deployment has completed". This container can't reach preview
  addresses, so how it behaves there is Phase 5's checklist.

## Phase 4: Local verification (done Dec 23)

- [x] **ST-4.1** Smoke test, `scripts/smoke.mjs [base] [--quick]
  [--no-browser]`, against `npm start`. Pass/fail; exit 1 on any failure.
  On the final build, 1,637 checks, all passing:
  - [x] every page in the sitemap (1,617): 200, `text/html`, a title, a
    share image, and nothing pointing at `/_next/image` (this is wider than
    the planned sample);
  - [x] 404 page and status for a bad athlete id, bad meet slug, bad path,
    and the functions' private `compare-card-data.json`;
  - [x] redirects: `/home` → `/` (308), `/records` → the season's board
    (307), `/athlete/8919557/` → no slash (308);
  - [x] every distinct share image they name (1,577) is a 1200×630 PNG;
  - [x] in-site navigation, home → athlete → meet → Top 10, with no full
    page reload (a marker on `window` survives) and no failed requests;
  - [x] search (Ctrl K) finds an athlete and a meet;
  - [x] Compare with 2 and 3 athletes: the matchup title and card URL in
    the raw HTML, the card a PNG not cached forever, the page fills in;
    an unknown athlete gets the generic page;
  - [x] `robots.txt` (with the AI block), `sitemap.xml`,
    `manifest.webmanifest`, `schedule.ics`, every `*.json` data file,
    Compare's data, `sw.js`, `/offline`, all with the right types; hashed
    assets cached a year;
  - [x] the service worker registers, and an unvisited page shows the
    offline page with the network off;
  - [x] no console errors on nine kinds of page (an athlete without a
    photo is a Cloudinary 404 shown as initials: expected, not counted);
  - [x] a function-served Compare page loads cleanly: each head tag once,
    the tab names the matchup, no errors.
- It found two bugs, both fixed:
  - **The logo was a 404 on every page.** `next/image` with the default
    loader points at Vercel's resizer (`/_next/image`), which a static
    site doesn't have, and the export doesn't warn. The navbar and 404
    logo are now `public/logo-nav.jpg`, pre-sized (330×247, 20 KB) and
    served as is. Pages got about 1.4 KB smaller (no resizer URL list).
  - **Compare's head went generic once the page loaded.** React renders
    the head again from the page data, which held the generic metadata:
    the tab went back to "Compare Athletes" and generic tags sat beside
    the matchup's. `functions/compare-page.ts` now swaps the same 12
    values in the page data's metadata row too (exactly one line of page
    data changes; the rest re-encodes byte for byte).
- [x] **ST-4.2** Screenshots of the 8 pages at desktop (1280) and phone
  (iPhone 13) width against the pre-switch build (`a053636`, a normal Next
  server): pixel-identical outside the logo's own 96×71 box, which is a
  different resize of the same picture (sharper on 3x screens). The first
  try was 1 px taller everywhere (the logo's height from its new aspect
  ratio); the logo now has the old sizes set exactly.
- [x] **ST-4.3** Page sizes, the units script against the same pre-switch
  build: every route the same or smaller (−1% to −3%; the home page −6%),
  one full crawl 18,318 → 18,029 units. All HTML: 143.45 → 141.20 MB.
- [x] **ST-4.4** `npm run lint` skips `build/` and `.vercel/` (it walked
  into the minified functions and failed). Checks' site job ends with the
  smoke test's HTTP half against `scripts/serve.mjs` (1,613 checks, a few
  seconds); the browser half needs Playwright, so it's run by hand before
  a launch. Update data and Update schedule needed no change (they
  already run `npm run build`; `top10_report.py` reads `out/`). Checks
  passed on the branch (run 51457823217: build, lint, smoke all green).

## Phase 5: Vercel preview

- [ ] **ST-5.1** Push; the commit's Vercel status must read "Deployment has
  completed". If the build fails there, the Vercel build log (owner, or
  a screenshot) tells us why.
- [ ] **ST-5.2** Owner checklist on the branch's preview link, about 10
  minutes, phone and computer:
  - home, an athlete page, a meet, Top 10, search;
  - a Compare with two athletes; open
    `/api/og/compare?a=8919557&b=8327852` and see the card;
  - `/records` lands on the season's board;
  - a made-up address shows the "Off the track" page.
- [ ] **ST-5.3** Owner: Vercel → the preview deployment → Functions shows
  the two functions; their logs show no errors after the checklist.
- [ ] **ST-5.4** Owner: Vercel → Usage, the next day. The preview's visits
  should add no ISR reads (only edge requests and a few function calls).
  This is the proof before going live.

## Phase 6: Ship (with cross country, per D1)

- [ ] **ST-6.1** One push of the side branch to `master` (a fast-forward),
  when the owner says go.
- [ ] **ST-6.2** Production checks from here (the site's domain is
  reachable from this container): the smoke test's HTTP checks against
  stevens-stats.com, plus a Compare link's raw HTML and card, and
  content types on share images.
- [ ] **ST-6.3** A real share: paste an athlete link and a Compare link into
  iMessage or Slack and see the previews.
- [ ] **ST-6.4** Rollback, if anything is wrong: Vercel → Deployments → the
  last good one → "Instant Rollback" (one click, about a minute), then
  revert the commit at leisure. Nothing about the data changes, so a
  rollback loses nothing.

## Phase 7: After

- [ ] **ST-7.1** Watch Usage for a week: ISR reads should stop growing
  from launch day, and so should Fast Origin Transfer (only the two
  Compare functions still send from the origin); check edge requests, data
  transfer and function calls against D4's baseline.
- [ ] **ST-7.2** Docs:
  - CLAUDE.md's "Static" bullet (the export, the two functions, the
    output script, `npm start`; the page-size rule kept, since edge data
    transfer still counts bytes);
  - README's deploy notes;
  - `scraper/README.md` (top10_report's path);
  - `docs/TODO.md`: the deploy-hook item still stands. `/records` still
    follows the build day.
- [ ] **ST-7.3** Remove what's no longer used: the `next start` mentions,
  and Next's `redirects` hook if `next dev` doesn't need it.
- [ ] **ST-7.4** Optional, later: Vercel Firewall's AI-bot block
  (`docs/TODO.md`) if edge requests run high.

## Not in this project

- Moving off Vercel (D3).
- Any change to how pages look or what they show.
- RSS feeds (still parked, `lib/feeds.ts`).
