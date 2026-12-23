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

- [?] **D1. When it goes live.** The cross country branch is ready to
  launch, and this work sits on top of it.
  - **(Recommended) One push:** cross country and static together, as soon
    as Phase 5 passes. One live update, as you wanted, and sooner than
    porting it.
  - Static first, alone: port this work onto `master`, ship it, then launch
    cross country later. Two live updates, and the porting adds time.
- [?] **D2. Compare share previews.** (Recommended) keep them, with the two
  functions above. The other choice is to drop them: Compare links show the
  general site card, and no functions are needed.
- [?] **D3. Host.** (Recommended) stay on Vercel. Cloudflare Pages is free with
  no bandwidth limit and could serve the same files later; it would mean
  moving the domain and the deploy setup. Not now.
- [ ] **D4. Baseline numbers (owner, 2 minutes).** From Vercel → Usage, the
  current 30-day totals and limits for **Edge Requests**, **Fast Data
  Transfer** and **Function Invocations**. A static site still uses the
  first two, so we want to see the headroom before the switch.

## Phase 1: The app exports cleanly

Each step keeps `next build` (the current server build) working until
ST-1.7 flips the switch.

- [ ] **ST-1.1** `export const dynamic = "force-static"` on the four
  metadata files (finding 1). No change to their output.
- [ ] **ST-1.2** Blog posts with none to show: `generateStaticParams` in
  `app/home/[post_id]/page.tsx` handles an empty list. Either one
  placeholder that renders the 404 page, or the route only built when
  posts exist, whichever Next accepts in an export. Test both cases (no
  posts, and one post).
- [ ] **ST-1.3** Compare's metadata in one place: a pure helper
  `lib/compareMeta.ts` (ids → title, social title, description, card URL,
  or `null` when the ids aren't athletes). It's lifted from today's
  `generateMetadata` and used by both the page (generic) and the function
  (per matchup).
- [ ] **ST-1.4** `/compare` page becomes static: plain `metadata`
  (generic), and a real `Suspense` fallback (the pickers and a "Loading…"
  line in the page's layout) instead of a blank page.
- [ ] **ST-1.5** The Compare card's drawing moves out of the route:
  `app/api/og/compare/route.tsx` → `lib/og/compareCard.tsx`, a function
  from ids to an `ImageResponse`. The route stays for now as a one-line
  wrapper, so nothing changes yet.
- [ ] **ST-1.6** Redirects move to `lib/routes.mjs` (`/home`, `/records` by
  build day), read by `next.config.mjs` for `next dev` and later by the
  output script.
- [ ] **ST-1.7** Flip the switch: `output: "export"` in `next.config.mjs`
  (redirects kept only under `next dev`), and the route from ST-1.5 deleted.
  `npx next build` writes `out/`.
- [ ] **ST-1.8** `scraper/top10_report.py` reads `out/top10-pending*.json`
  (finding: `.next/server/app/...` paths), falling back to the old path so
  an older build still works.
- [ ] **ST-1.9** Check: the export's HTML for 20 sample pages (home, an
  athlete in each sport, track and XC meet pages, records, events,
  history, an archive clipping, roster, compare) matches the current
  build's HTML apart from build ids. Same pages, same sizes.

## Phase 2: The two functions

- [ ] **ST-2.1** Small data for the functions: the build writes
  `compare-card-data.json`, only what the card and the titles need (each
  athlete's name, class, gender, photo, sports and top marks, as
  `lib/ogCard.ts` computes them). It's measured; the target is under 1 MB
  rather than 9.7 MB of JSON.
- [ ] **ST-2.2** `lib/og/compareCard.tsx` and `lib/compareMeta.ts` read from
  that data, not `lib/data`. The page side keeps using `lib/data`. The
  logo comes in as an import (inlined at bundle time) instead of
  `readFileSync(process.cwd()/public/...)`.
- [ ] **ST-2.3** `functions/og-compare.tsx`: Node handler, query → PNG.
  - Ids validated as positive integers; up to three; unknown ids → the
    general site card.
  - `Cache-Control: public, max-age=86400, s-maxage=604800`, so Vercel's
    edge answers repeats without calling the function. Each deploy
    clears it.
- [ ] **ST-2.4** `functions/compare-page.ts`: Node handler.
  - Reads the exported `compare.html` (shipped inside the function).
  - Swaps in the matchup's `<title>`, description, canonical, and the
    Open Graph and Twitter tags. Everything is HTML-escaped; only names
    from the data appear, never text from the URL.
  - Unknown or missing ids → the page unchanged.
  - Same caching as ST-2.3.
- [ ] **ST-2.5** Bundling: `scripts/build-functions.mjs` with esbuild (new
  dev dependency).
  - One file per function, ESM, Node 24.
  - `@/` paths resolved from `tsconfig.json`.
  - `next/og` pointed at Next's compiled `@vercel/og` and left external;
    its folder (`index.node.js`, `resvg.wasm`, `yoga.wasm`,
    `Geist-Regular.ttf`) is copied beside the bundle (finding: wasm loaded
    by `import.meta.url`).
- [ ] **ST-2.6** Local check: run each bundle from a plain Node script.
  - The card for 2 and 3 athletes, each sport mix, and bad ids, as PNGs
    that match today's `/api/og/compare` output pixel for pixel (same
    photos).
  - The Compare page HTML with the right tags.
  - Cold-start time and bundle size noted.

## Phase 3: Vercel's Build Output

- [ ] **ST-3.1** `scripts/vercel-output.mjs` (runs after `next build`):
  copies `out/` to `.vercel/output/static/`.
- [ ] **ST-3.2** Overrides for every exported file:
  - `x.html` served at `/x` (clean URLs), and `index.html` at `/`;
  - `opengraph-image` files as `image/png`;
  - `schedule.ics` as `text/calendar`;
  - `manifest.webmanifest` as `application/manifest+json`.
- [ ] **ST-3.3** `config.json` routes, in order:
  1. `/_next/static/*`: `Cache-Control: public, max-age=31536000, immutable`;
  2. a trailing slash redirects (308) to the URL without it, as Next does now;
  3. the redirects from `lib/routes.mjs` (`/home` 308, `/records` 307);
  4. `/compare` with `a` in the query → the compare-page function;
  5. files;
  6. anything else → `404.html` with status 404.
- [ ] **ST-3.4** The functions as `.vercel/output/functions/<name>.func/`
  (`index.mjs`, its `@vercel/og` folder, `compare.html` and the card data,
  `.vc-config.json` with `runtime: nodejs24.x`, `launcherType: Nodejs`).
  The card's function sits at `api/og/compare.func`, so its URL is unchanged.
- [ ] **ST-3.5** `vercel.json`: `framework: null`, `buildCommand:
  "npm run build"`, keep `installCommand`. `package.json`: `build` =
  `next build && node scripts/build-functions.mjs && node
  scripts/vercel-output.mjs`. `.gitignore`: `.vercel/`, `out/`.
- [ ] **ST-3.6** `npm start` → `scripts/serve.mjs`, a small local server
  that follows `config.json` (overrides, routes, redirects, 404) and runs
  the two functions. It's for local checks and `npm start`, not production.

## Phase 4: Local verification

- [ ] **ST-4.1** Smoke test, `scripts/smoke.mjs` (Playwright against
  `npm start`). Every check below is pass/fail:
  - [ ] status 200 and `text/html` for a sample of every route (all 8
    record boards, 20 athletes, 20 meets, 10 clippings, roster, events,
    history, compare, the season pages);
  - [ ] 404 page and status for a bad athlete id, bad meet slug, bad path;
  - [ ] redirects: `/home` → `/` (308), `/records` → the season's board
    (307), `/athlete/8919557/` → no slash (308);
  - [ ] every page's `og:image` resolves to a 1200×630 `image/png`;
  - [ ] in-site navigation: click from home → athlete → meet → records with
    no full page reloads, and the page-data requests return 200;
  - [ ] search (Ctrl K) finds an athlete and a meet;
  - [ ] Compare with 2 and 3 athletes: the matchup title is in the raw
    HTML, the page fills in, and the card URL returns a PNG;
  - [ ] `robots.txt`, `sitemap.xml`, `manifest.webmanifest`,
    `schedule.ics`, and every `*.json` data file, with the right types;
  - [ ] the service worker registers, and `/offline` works with the
    network off;
  - [ ] no console errors on any page visited.
- [ ] **ST-4.2** Screenshots: home, an athlete, a track meet, an XC meet,
  records, events, history, compare, at desktop and phone width. They must
  be pixel-identical to the current build (the same check as the page
  slimming).
- [ ] **ST-4.3** Page sizes: HTML and page data per route the same as the
  current build (the units script). Nothing should change: the same
  bytes, just served as files.
- [ ] **ST-4.4** The "Update data" and "Checks" workflows still pass with
  the new `npm run build` (run Checks on the branch). Add the smoke test
  to `checks.yml` so a broken export can't reach `master`.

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
  from launch day; check edge requests, data transfer and function calls
  against D4's baseline.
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
