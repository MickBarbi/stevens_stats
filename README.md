# Stevens Stats

The unofficial stats home of Stevens track & field and cross country: every
result since 2005, athlete profiles with career bests and progression, meet
recaps, team scores and course bests, the all-time top-ten boards, program
history, and the Castle Point Racing (alumni club) records. Built for teammates, families, and alumni who want to follow along,
whether or not they know the events.

**Live:** [stevens-stats.com](https://stevens-stats.com)

> Personal project, not affiliated with Stevens Institute of Technology.
> Results come from [TFRRS](https://www.tfrrs.org), scraped by
> [`scraper/`](scraper/README.md) into the JSON files in [`data/`](data/README.md),
> which the site reads at build time. There's no database: the site is static
> pages, rebuilt whenever the data changes.

**At a glance:** 558 athletes · 15,700+ track results and 2,300+ cross
country results · 423 track meets and 112 cross country meets · 769 relays ·
93 all-time top-ten lists plus the cross country lists · 473 *Stute*
clippings · results refreshed automatically every weekend.

## Screenshots

> Real, publicly available team results (the same data shown on TFRRS and the
> official athletics site).

| | |
| --- | --- |
| **Home**: this season's school records, the next meet, the latest meet's standouts, then the latest results | **Roster**: filter by event, class year, gender, current team or alumni |
| ![Home page: this season's school record, the next meet with the ones after it, and the latest meet's standouts lined up by name, honors, event, mark and place, above the Latest Results](public/screenshots/home.png) | ![Roster grid of athlete cards with photos, class year and event specialties](public/screenshots/roster.jpg) |
| **Athlete profile**: honors and awards, championships by meet (track and cross country), bests per event and distance with all-time ranks | **Top 10**: the all-time board for every event, this and last season highlighted |
| ![Athlete profile: a runner in both sports, her player card with an NCAA qualifier badge and awards, then her championship finishes as a card per meet in two columns, cross country honors and relay teammates included](public/screenshots/athlete.jpg) | ![Top 10: all-time top-ten tables for every women's indoor event](public/screenshots/records.png) |
| **Events**: season leaderboards and personal bests, indoor, outdoor and cross country | **Meets**: every meet's results, places, PB / SB with the gain, and race-day weather |
| ![Events page: per-event leaderboards with ranks, PBs and banked-track markers](public/screenshots/events.png) | ![Meet page: the conference championship's events in two columns, each row lined up by name, place, badges and mark](public/screenshots/meet.png) |
| **Compare**: two or three athletes, their head-to-head record and every shared event | **Cross country meets**: places, team scores, All-Conference, course bests and race-day weather |
| ![Compare: three athletes, their head-to-head records pair by pair and in races all three ran, personal-best tally, and overlaid progression lines](public/screenshots/compare.png) | ![Cross country meet: the men's 8K at the conference championship, each Stevens runner's place, points, All-Conference team and course-best gain, beside the team standings](public/screenshots/xc-meet.png) |
| **Cross country records**: all-time lists by distance, then course records | **History**: notable alumni and head coaches |
| ![Cross country records: the men's all-time 8K list, with each runner's course and date](public/screenshots/xc-records.png) | ![Program history: notable alumni write-ups](public/screenshots/history.png) |
| **CPR club records**: Castle Point Racing, road / track / XC | |
| ![Castle Point Racing club records by surface](public/screenshots/club.png) | |

**Share cards**: every athlete, meet, Top 10 board, History page, clipping and
comparison gets its own link-preview image, drawn at build (Compare's on
request):

![Every kind of share card: the site's, athletes with and without photos in one or both sports, a track and a cross country meet with their standouts and honors, the Top 10, cross country and club boards, History's coaching timeline, the archives and a clipping, and Compare with two and three athletes](public/screenshots/share-cards.jpg)

## Features

- **Cross country** is a third season alongside indoor and outdoor, back to
  the first meet on TFRRS: a page per meet (each Stevens runner's place,
  team points, displacers, All-Conference honors, PB / SB / course-best
  badges with the gain, the team standings, and the race-day weather from
  Open-Meteo), all-time lists (men 8K and 5K, women 6K and 5K) with course
  records, an XC season in every profile (bests per distance and per course,
  championship finishes), and the schedule. From August to November the
  home page leads with cross country.
- **Home**: this season's school records and top-10 count first, then the
  next meet (dates, place, a countdown that rolls on by itself) and a recap
  of the latest meet weekend (totals, up to five standouts: school records,
  championship titles, top-10 marks, first qualifiers, biggest PB jumps, plus
  Stevens Athletics' write-ups; the same card for a cross country weekend,
  led by the team places, with name, honors, event, mark and place lined up
  in columns). Then the two latest meets (side by side on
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
  record spelled out, plus the athlete's own awards), Championships (every
  MAC, Empire 8, CTC, ECAC, AARTFC and NCAA finish, track and cross country,
  with places, medals and honors: a card per meet, two columns on a wide
  screen), a tile per event with indoor /
  outdoor / season bests and all-time ranks (relays too: the fastest team
  they ran on and its all-time place), and time-scaled progression charts
  that show how long each improvement took. A meet-by-meet results log by
  season (latest open; older seasons are drawn when opened; cross country
  seasons included), with places, PBs and how much they improved, SBs, "#N
  all-time" marks, this season's MAC / AARTFC qualifiers, their relays (leg,
  teammates, all-time place), and an event filter.
  Prev / next through the roster, share and compare buttons, and a generated
  social-share card per athlete (photo, the sports they've competed in,
  honors, top three PBs with all-time ranks).
- **Events**: season leaderboards and personal bests for every event, indoor,
  outdoor and cross country, with all-time team ranks, banked-track markers, and the MAC / AARTFC
  qualifying standards (banked and flat) marked on the list.
- **Team progression**: the team's best mark in each event, season by season,
  back to 2005.
- **Meets**: this season's schedule from stevensducks.com (finished meets
  link to their results and write-ups) with a calendar feed to subscribe to
  (`/schedule.ics`), then this season's meets and a card per earlier season,
  each with its own page (`/meet/season/2024-25`, indoor and outdoor
  together) listing every meet Stevens has results for on TFRRS. Each meet has
  results by event (two columns on a wide screen), the relays (team, round,
  place, the four runners) and badges for bests as of that meet; championships
  are tagged and their share cards lead with the titles. Track and cross
  country meet pages share one row layout (`components/ui/ResultRow.tsx`):
  name, place, badges and mark, each lined up down the list.
- **Relays** (from TFRRS meet pages, `data/relays.json`) also show in the home
  recap and latest results. All-time places follow the lists' rule: one team
  per season (indoor and outdoor apart), the season's fastest, whoever ran.
- **Top 10**: the official all-time top-ten board for every event, gender and
  season, relays included, and the cross country lists; one page each at
  `/records/<indoor|outdoor|xc>/<men|women>`, two boards across on a wide
  screen, marks lined up on the decimal point. Names link to profiles, marks
  to the TFRRS result. `/records` opens on the season's board as of the
  build (indoor Dec 1 – Mar 17, outdoor Mar 18 – Jul 31, cross country Aug –
  Nov), men in odd months and women in even ones
  ([`lib/recordsDefault.mjs`](lib/recordsDefault.mjs)).
- **CPR club records**: Castle Point Racing, the Stevens alumni running club
  (`/records/club/<men|women>`).
- **Compare**: two or three athletes (red, blue, green) side by side. A
  head-to-head record counts every race they ran on the same day in the same
  event (the faster one gets the point), pair by pair and, with three, in the
  races all three ran; each race is listed with its meet. A personal-best
  tally, then every shared event with overlaid progression lines, and the
  courses they've raced in common. A Track / XC / All toggle filters it all;
  in cross country season the XC cards come first. Shareable link, and a
  share image with all the athletes compared.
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
- **Search**: `⌘K` / `Ctrl-K` (or the search button) finds athletes (each
  with their headline event and all-time rank), meets (newest first, track
  and cross country; "MAC" and "Middle Atlantic Conference" are the same
  name), CPR club records, archive clippings and pages.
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
4. The same run fetches the **meet schedule** (track and cross country) from
   stevensducks.com ([`scraper/schedule.py`](scraper/schedule.py)) and the
   **race-day weather** of meets a week old from Open-Meteo's archive
   ([`scraper/weather.py`](scraper/weather.py), cached in `data/weather.json`;
   venues are placed by `scraper/venue_coords.csv`), and a Thursday run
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
it onto TFRRS (`list_marks.csv`); for cross country, course names
(`xc_courses.csv`), runners TFRRS gives the wrong status, such as a DNF listed as
"entered" (`xc_status.csv`), and race
distances (`xc_distances.csv`). The top-10 lists, club records, coaches,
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

- About 3,700 routes are prerendered at build: every athlete, meet and
  top-10 board, and a share image for each. Pages are Server Components that
  read `lib/data`; the interactive parts (filters, charts, search, compare)
  are small Client Components given only the data they need.
- Large client-only datasets (search index, compare data, the "on this day"
  calendar, team progression) are built from the same `lib/data` by
  `lib/publicData.ts` and written out at build as static files
  (`/search-index.json`, ...; see `app/*.json/route.ts`), fetched when needed.
- The only server-rendered routes are Compare (it reads its athletes from
  the URL) and its share image, `/api/og/compare`.
- No database. A "career best" is a `data/performances.json` row with an
  `is_*_best` flag, recomputed by the scraper on every run.
  `prisma/schema.prisma` is kept as a data-model reference only (the old
  database layout; the fields match the JSON).

## Project structure

```text
app/
  page.tsx        Home
  athlete/        Athlete picker + profile pages ([athleteId]/, with share image)
  roster/         Team roster
  events/         Event leaderboards; progression/ is the team progression page
  meet/           Meet list + one page per meet (track, and xc-<id>-… for cross country)
  records/        Top 10, cross country lists and CPR club records: [view]/[gender]/
  compare/        Head-to-head comparison (+ api/og/compare share image)
  history/        Notable alumni and head coaches
  home/[post_id]/ News posts (when there are any)
components/       Navbar, bottom tabs, search, home-page sections, shared UI
lib/              data/ (typed loaders and derived data, split by area), shared helpers
                  (format.ts marks, dates.ts dates, athlete.ts names, xc.ts cross
                  country, recordsDefault.mjs the Top 10 default, ...)
data/             The dataset (see data/README.md)
scraper/          Python data collection and fixes (see scraper/README.md)
scripts/          gen-favicon.mjs (raster icons from app/icon.svg)
public/           Icons, service worker, README screenshots
docs/             Design history (REDESIGN.md), the cross country plan (XC_PLAN.md),
                  the overnight audit (AUDIT.md) and the brand-asset brief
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
| `python scraper/schedule.py` | Fetch the meet schedule from stevensducks.com into `data/schedule.json` and `data/xc_schedule.json` |
| `python scraper/weather.py` | Fetch race-day weather for finished meets into `data/weather.json` |

## Deployment

Vercel builds and deploys every push to `master`. Data refreshes arrive the
same way: the Action commits new data and Vercel rebuilds. Nothing else is
needed at runtime beyond the Cloudinary cloud name.

## Ideas and open items

Settings only the owner can change (a Vercel deploy hook, old workflow runs) are tracked in
[`docs/TODO.md`](docs/TODO.md).

Next up, in order (best value for the effort first):

1. More Castle Point Racing: roster, race results, links to alumni profiles.
2. Email digest (needs a sending service). Its source is ready: RSS feeds
   for the team and each current athlete, built by `lib/feeds.ts` but not
   served for now (no subscribers); that file says how to put them back.
3. Real brand assets to replace the placeholders
   ([`docs/BRAND_ASSETS.md`](docs/BRAND_ASSETS.md)).

## Author

Built by [Mick Barbi](https://github.com/MickBarbi).

## License

Released under the [MIT License](LICENSE).
