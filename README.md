# Stevens Stats

The unofficial stats home of Stevens track & field: every result since 2005,
athlete profiles with career bests and progression, meet recaps, the all-time
top-ten board, program history, and the Castle Point Racing (alumni club)
records. Built for teammates, families, and alumni who want to follow along,
whether or not they know the events.

**Live:** [stevens-stats.com](https://stevens-stats.com)

> Personal project, not affiliated with Stevens Institute of Technology.
> Results come from [TFRRS](https://www.tfrrs.org), scraped by
> [`scraper/`](scraper/README.md) into the JSON files in [`data/`](data/README.md),
> which the site reads at build time. There's no database: the site is static
> pages, rebuilt whenever the data changes.

**At a glance:** 558 athletes · 15,700+ results · 423 meets · 769 relays ·
93 all-time top-ten lists · 473 *Stute* clippings · results refreshed
automatically every weekend.

## Screenshots

> Real, publicly available team results (the same data shown on TFRRS and the
> official athletics site).

| | |
| --- | --- |
| **Home**: the two latest meets side by side, each opening on its highlights | **Roster**: filter by event, class year, gender, current team or alumni |
| ![Home page: Latest Results for the two latest meets side by side, the top ten athletes at each with places, all-time ranks and PB / SB badges](public/screenshots/home.png) | ![Roster grid of athlete cards with photos, class year and event specialties](public/screenshots/roster.jpg) |
| **Athlete profile**: honors, championship finishes, bests per event with all-time ranks, sparklines and progression charts | **Top 10**: the all-time board for every event, this and last season highlighted |
| ![Athlete profile: player card with a school-record badge, championship finishes with places and relay teammates, then per-event bests with all-time ranks and sparklines](public/screenshots/athlete.jpg) | ![Top 10: all-time top-ten tables for every women's indoor event](public/screenshots/records.png) |
| **Events**: season and all-time leaderboards with conference standards | **Meets**: every meet's results with PB / SB badges |
| ![Events page: per-event leaderboards with ranks, PBs and banked-track markers](public/screenshots/events.png) | ![Meet page: results by event with PB and SB badges](public/screenshots/meet.png) |
| **Compare**: two athletes head to head, event by event | **History**: notable alumni and head coaches |
| ![Compare: two athletes' bests and progression lines in each shared event](public/screenshots/compare.png) | ![Program history: notable alumni write-ups](public/screenshots/history.png) |
| **CPR club records**: Castle Point Racing, road / track / XC | |
| ![Castle Point Racing club records by surface](public/screenshots/club.png) | |

## Features

- **Home**: this season's school records and top-10 count first, then the
  next meet (dates, place, a countdown that rolls on by itself) and a recap
  of the latest meet weekend (totals, up to five standouts: school records,
  championship titles, top-10 marks, first qualifiers, biggest PB jumps, plus
  Stevens Athletics' write-ups). Then the two latest meets (side by side on
  a wide screen, newest on the left), each opening on its highlights: up to
  ten athletes, ranked by the recap's scoring rather than event order, so
  jumps, throws and distance get seen too. "Show all" goes to the meet's page
  for every result. Rows carry places and PB / SB / school-record / "#N all-time"
  badges (a new top-10 mark is badged as soon as it's scraped, before it's on
  the hand-kept list). Then "on this day" moments from past seasons.
- **Roster**: photo cards for the current team or alumni, filterable by event,
  class year and gender, with each athlete's specialties and a marker when
  their latest result was a best. The page carries the current team; alumni
  load from `/roster-all.json` when that filter is picked.
- **Athlete profiles**: a player card (photo, class year or alumni status,
  honors at a glance, headline event with PB and all-time rank, and Awards:
  every conference / regional / national title, All-American and school
  record spelled out, plus the athlete's own awards), a Championships list
  (every MAC, Empire 8, CTC, ECAC, AARTFC and NCAA finish, with places and
  medals), a tile per event with indoor /
  outdoor / season bests and all-time ranks (relays too: the fastest team
  they ran on and its all-time place), and time-scaled progression charts
  that show how long each improvement took. A meet-by-meet results log by
  season (latest open; older seasons are drawn when opened), with places, PBs and how much they improved, SBs, "#N
  all-time" marks, this season's MAC / AARTFC qualifiers, their relays (leg,
  teammates, all-time place), and an event filter.
  Prev / next through the roster, share and compare buttons, and a generated
  social-share card per athlete (photo, honors, top three PBs with all-time
  ranks).
- **Events**: season and all-time leaderboards for every event, indoor and
  outdoor, with all-time team ranks, banked-track markers, and the MAC / AARTFC
  qualifying standards (banked and flat) marked on the list.
- **Team progression**: the team's best mark in each event, season by season,
  back to 2005.
- **Meets**: this season's schedule from stevensducks.com (finished meets
  link to their results and write-ups) with a calendar feed to subscribe to
  (`/schedule.ics`), then this season's meets and a card per earlier season,
  each with its own page (`/meet/season/2024-25`, indoor and outdoor
  together) listing every meet Stevens has results for on TFRRS. Each meet has
  results by event and place, the relays (team, round, place, the four
  runners) and badges for bests; championships are tagged and their share
  cards lead with the titles.
- **Relays** (from TFRRS meet pages, `data/relays.json`) also show in the home
  recap and latest results. All-time places follow the lists' rule: one team
  per season (indoor and outdoor apart), the season's fastest, whoever ran.
- **Top 10**: the official all-time top-ten board for every event, gender and
  season, relays included; one page each at `/records/<indoor|outdoor>/<men|women>`,
  two boards across on a wide screen, marks lined up on the decimal point.
  Names link to profiles, marks to the TFRRS result.
- **CPR club records**: Castle Point Racing, the Stevens alumni running club
  (`/records/club/<men|women>`).
- **Compare**: any two athletes side by side in every event they share, with
  overlaid progression lines and a shareable link and image.
- **History**: notable alumni and the program's head coaches back to the
  1910s, researched from the Stevens archives and athletics site.
- **From the Archives**: about 470 *Stute* clippings on Stevens cross country
  and track, 1905–2000, transcribed from scans. The front page has a card per
  decade with a short caption (`DECADE_CAPTIONS` in `lib/archives.ts`) and a
  search across every clipping, loaded from `/archives-index.json` only once
  someone searches or filters (searches can be shared as `?q=` links). Each
  decade has its own timeline page (`/history/archives/decades/1920s`), and
  there's a page per
  clipping with its full text, a link to the scan and its own share card,
  names linked to the History page, a random-clipping button, and a clipping
  in On this day.
- **Search**: `⌘K` / `Ctrl-K` (or the search button) finds athletes, meets,
  CPR club records, archive clippings and pages.
- **Installable app**: add it to your home screen; pages you've opened recently
  work offline. Light and dark mode.
- **SEO**: per-page titles and descriptions, a sitemap, and structured data.

## How the data stays current

1. **Every Sunday evening and Monday morning** a GitHub Action
   ([`update-data.yml`](.github/workflows/update-data.yml)) re-scrapes the
   current team's TFRRS profiles and rebuilds `data/*.json`. It can also be run
   by hand (Actions → Update data → Run workflow, including from the GitHub app).
2. A **safety check** ([`scraper/check_refresh.py`](scraper/check_refresh.py))
   compares the new data with what's live and stops the run if athletes or
   results disappear or a value looks wrong, so a TFRRS layout change can't wipe
   the site. Each run's summary page lists the new results.
3. If the site still builds, the Action commits to `master` and Vercel deploys.
4. The same run fetches the **meet schedule** from stevensducks.com
   ([`scraper/schedule.py`](scraper/schedule.py)), and a Thursday run
   ([`update-schedule.yml`](.github/workflows/update-schedule.yml)) catches
   midweek changes. A schedule problem never blocks the results.
5. Any new result that would make an all-time top-10 list opens a **GitHub
   issue** ([`scraper/top10_report.py`](scraper/top10_report.py)), so the
   hand-kept lists get updated. Marks that don't count (wind-aided,
   unattached) go in `data/top10_exclusions.json`.

Every push (any branch) also runs the **Checks** workflow
([`checks.yml`](.github/workflows/checks.yml)): a type check, lint, a full
build, and [`scraper/check_data.py`](scraper/check_data.py), which makes sure
the data files agree with each other (top-10 links and rank order, the fix
files below, linked athletes). It catches a bad hand edit to the top-10 lists.

TFRRS isn't perfect, so a few hand-maintained files in `scraper/` correct it on
every run: duplicate profiles (`athlete_aliases.csv`), one profile holding
several people's results (`performance_owners.csv`), meets filed under the
wrong season (`meet_seasons.csv`), and top-10 marks from meets that never made
it onto TFRRS (`list_marks.csv`). The top-10 lists, club records, coaches,
alumni and qualifying standards are maintained by hand in `data/`. See
[`scraper/README.md`](scraper/README.md) and [`data/README.md`](data/README.md).

## Tech stack

| Area | Choice |
| --- | --- |
| Framework | Next.js 16 (App Router, React 19, TypeScript 6) |
| Data | JSON in [`data/`](data/README.md), read at build time by `lib/data/` |
| Ingestion | Python scraper ([`scraper/`](scraper/README.md)): TFRRS → JSON, run by GitHub Actions |
| Styling | Tailwind CSS 4 with CSS-variable design tokens (light / dark, WCAG AA contrast) |
| Type | Geist Sans + Geist Mono via `next/font` |
| Charts | Recharts 3 |
| Images | Cloudinary, keyed by TFRRS athlete id, resized by Cloudinary |
| Hosting | Vercel (free tier) |

## Architecture

```text
TFRRS ──► scraper/ (Python) ──► data/*.json ──► lib/data/ ──► app/** (prerendered pages)
          GitHub Action,          committed      build time
          Sun + Mon

Athlete photos come from Cloudinary.
```

- About 1,500 pages are prerendered at build (every athlete, meet and top-10
  board), plus a share image per athlete. Pages are Server Components that
  read `lib/data`; the interactive parts (filters, charts, search, compare)
  are small Client Components given only the data they need.
- Large client-only datasets (search index, compare data, the "on this day"
  calendar, team progression) are built from the same `lib/data` by
  `lib/publicData.ts` and written out at build as static files
  (`/search-index.json`, ...; see `app/*.json/route.ts`), fetched when needed.
- The only server-rendered routes are Compare (it reads its two athletes from
  the URL) and its share image, `/api/og/compare`.
- No database. A "career best" is a `data/performances.json` row with an
  `is_*_best` flag, recomputed by the scraper on every run.
  `prisma/schema.prisma` is kept as a data-model reference (it's the table
  layout `scraper/load.py --push` writes).

## Project structure

```text
app/
  page.tsx        Home
  athlete/        Athlete picker + profile pages ([athleteId]/, with share image)
  roster/         Team roster
  events/         Event leaderboards; progression/ is the team progression page
  meet/           Meet list + one page per meet
  records/        Top 10 and CPR club records: [view]/[gender]/
  compare/        Head-to-head comparison (+ api/og/compare share image)
  history/        Notable alumni and head coaches
  home/[post_id]/ News posts (when there are any)
components/       Navbar, bottom tabs, search, home-page sections, shared UI
lib/              data/ (typed loaders and derived data, split by area), format.ts, photo.ts, ...
data/             The dataset (see data/README.md)
scraper/          Python data collection and fixes (see scraper/README.md)
scripts/          gen-favicon.mjs (raster icons from app/icon.svg)
public/           Icons, service worker, README screenshots
docs/             Design history (REDESIGN.md) and the brand-asset brief
prisma/           Data-model reference
```

## Getting started

### Prerequisites

- Node.js 24
- Python 3.10+ (only to refresh the data)

### Setup

```bash
npm install
cp .env.example .env          # set NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME for photos

npm run dev                   # http://localhost:3000

# optional: refresh the data yourself (data/*.json is committed)
pip install -r scraper/requirements.txt
npm run data
```

### Environment variables

| Variable | Purpose |
| --- | --- |
| `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME` | Cloudinary cloud name for athlete photo URLs. Without it, profiles show initials. |
| `NEXT_PUBLIC_SITE_URL` | Optional. Overrides the canonical origin (default `https://stevens-stats.com`). |
| `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` | Only for `scraper/photos_upload.py` (uploading roster photos). |

## Scripts

| Command | Description |
| --- | --- |
| `npm run dev` | Dev server |
| `npm run build` | Production build |
| `npm run start` | Serve the build |
| `npm run lint` | ESLint |
| `npm run data` | Re-scrape TFRRS and regenerate everything |
| `python scraper/check_data.py` | Data consistency checks (run on every push) |
| `python scraper/check_refresh.py` | Compare the data with the last commit (the refresh safety check) |
| `python scraper/top10_report.py` | List results waiting to go on a top-10 list (after a build) |
| `python scraper/schedule.py` | Fetch the meet schedule from stevensducks.com into `data/schedule.json` |

## Deployment

Vercel builds and deploys every push to `master`. Data refreshes arrive the
same way: the Action commits new data and Vercel rebuilds. Nothing else is
needed at runtime beyond the Cloudinary cloud name.

## Ideas and open items

Settings only the owner can change (GitHub page, Vercel domains) are tracked in
[`docs/TODO.md`](docs/TODO.md).

Next up, in order (best value for the effort first):

1. Cross country results (XC meets, course bests, team scores, XC all-time
   lists).
2. More Castle Point Racing: roster, race results, links to alumni profiles.
3. Email digest (needs a sending service). Its source is ready: RSS feeds
   for the team and each current athlete, built by `lib/feeds.ts` but not
   served for now (no subscribers); that file says how to put them back.
4. Real brand assets to replace the placeholders
   ([`docs/BRAND_ASSETS.md`](docs/BRAND_ASSETS.md)).

Also possible: cross country places and titles (the athlete pages list XC
results with places too; part of item 1).

## Author

Built by [Mick Barbi](https://github.com/MickBarbi).

## License

Released under the [MIT License](LICENSE).
