# scraper/ — Stevens Stats data collection

One scraper that rebuilds the whole dataset from TFRRS.

TFRRS keeps every athlete's full career history on their profile page, and
`load.py` recomputes every best-flag from the full list each run, so there is no
"apply just this meet" step to get wrong (missed meets, meet-name matching,
indoor marks leaking into outdoor records, running-best ordering — all gone).

What *is* incremental is which athletes get re-fetched. `performances_raw.csv` is
a persistent cache; `history.py` re-scrapes only the active roster by default and
splices the results back in. Graduated athletes don't compete any more, so
there's no reason to pull a few hundred alumni pages every week. Run
`history.py --all` after a season ends for a full reconciliation.

```
roster.py   team pages (+ merge)  ───► data/roster_raw.csv        (track + XC rosters)
history.py  active athletes' pages ──► data/performances_raw.csv   (a persistent cache)
                                       data/scrape_state.json
load.py     the two files above  ────► data/athletes.csv  data/events.csv
                                       data/performances.csv  + ../data/*.json
                                       (cross country -> ../data/xc_results.json)
xc_meets.py XC meet pages ──────────► ../data/xc_meets.json      (team scores, cached)
weather.py  Open-Meteo archive ─────► ../data/weather.json       (race-day weather, cached)
            (--push) ───────────────► SQL Server (the site's database)
```

A "career best" is not its own table: it's a `performances` row with an
`is_*_best` flag set. `load.py` recomputes those flags from the full list every
run, so `performances` is the only thing that has to be loaded.

## Running it on GitHub (no laptop needed)

**Schedule:** every refresh also runs `schedule.py`, which reads the men's and
women's track & field schedules on stevensducks.com into `data/schedule.json`
(one entry per meet, two-day meets joined, both teams merged). A Thursday
workflow, `update-schedule.yml` ("Update schedule"), re-fetches it alone and
commits only if it changed, to catch midweek changes before a weekend. If the
site is down or its layout changes, `schedule.py` keeps the committed file,
leaves a warning on the run and exits 0: the results refresh is never held up
by the schedule. Check it by hand with `python scraper/schedule.py --check`.

`.github/workflows/update-data.yml` does the whole refresh on GitHub's servers:
**Actions → Update data → Run workflow** (works from the GitHub mobile app). It
also runs Sunday evening and Monday morning (US Eastern; GitHub often starts
scheduled runs a few hours late). It commits the new `data/*.json` to
`master` only if something changed, after checking the site
still builds, and Vercel deploys the push. Tick *full_sweep* to re-scrape
alumni too (`--all`).

**Safety net:** before anything is built or committed, `check_refresh.py`
compares the new data with what's committed and stops the run (nothing is
published) if an athlete disappears, an athlete with 3+ results loses more than
half of them, more than 25 results vanish, the result count shrinks by over 1%,
or a value looks wrong (unknown athlete/event, bad or future date, top-10 link
to a missing athlete). That's what a TFRRS layout change looks like: pages still
load but parse as empty. A failed run shows a red X (GitHub emails you) with
the reasons on its summary page; every run's summary also lists the new
results. After a deliberate big change, tick *allow_drops* (bad values still
fail). Run it locally with `python scraper/check_refresh.py`.

**New top-10 marks:** after the push, `top10_report.py` reads the list the
build wrote (`/top10-pending.json`: results that would make an all-time top-10
list but aren't on `data/top10.json` yet), puts every one on the run's summary
page, and opens a GitHub issue for the ones this refresh added. Check each on
TFRRS (wind, unattached), then add it to `data/top10.json` or, if it doesn't
count, to `data/top10_exclusions.json` (see `data/README.md`). Locally:
`npm run build && python scraper/top10_report.py`.

**On every push:** `.github/workflows/checks.yml` runs `check_data.py`
(consistency across the data files: top-10 athlete links, genders and rank
order, `list_marks.csv` / `athlete_aliases.csv` / `performance_owners.csv`
pointing at real athletes and list entries, linked athletes in club records,
coaches and alumni) plus the site's type check, lint and build. Run
`python scraper/check_data.py` after editing `data/top10.json` by hand.

Because `scraper/data/` is git-ignored, the runner starts with no cache;
`seed_cache.py` rebuilds `roster_raw.csv` + `performances_raw.csv` from the
committed site JSON first (lossless: seed → `load.py` reproduces the JSON
byte-for-byte). Hand-edits to `data/athletes.json` survive as usual.

## Setup

```bash
cd scraper
python -m venv .venv && .venv\Scripts\activate      # optional
pip install -r requirements.txt                      # pyodbc only needed for --push
```

## Run

Run from anywhere (`python scraper/roster.py` from the repo root works too);
output always lands in `scraper/data/`, which is git-ignored.

```bash
python roster.py                 # ~90 current athletes + merges in known ids, a few sec
python history.py                # active roster only, ~1.5 sec/page
python history.py --all          # every athlete (full sweep — do this after each season)
python load.py                   # writes the 3 import-ready CSVs + the site JSON
python load.py --push            # also writes them into SQL Server
```

`history.py` selection:

```bash
python history.py                       # active=1 in roster_raw.csv (default)
python history.py --all                 # everyone in roster_raw.csv
python history.py --missing             # + anyone with no cached rows yet (backfill)
python history.py --stale 90            # + anyone not scraped in 90 days
python history.py --ids 8327859 7892451 # exactly these, ignore the roster
python history.py --limit 5             # first 5 of the selection (smoke test)
python history.py --resume              # skip ids already scraped today (resume a run)
python load.py --since 2025-09-01       # season-best cutoff (see below)
```

It writes `data/scrape_state.json` (`{athlete_id: {last_scraped, n}}`) alongside
the CSV; `--stale` and `--resume` read it. On a fatal error mid-run the cache is
flushed every 25 athletes, so `--resume` picks up where it stopped.

### Backfilling alumni

Past-season roster pages have their own (unguessable) TFRRS URLs. Paste them,
one per line, into `scraper/rosters.txt`:

```
m  https://www.tfrrs.org/.../roster/...     # men's indoor 2023
f  https://www.tfrrs.org/.../roster/...     # women's outdoor 2022
```

Then:

```bash
python roster.py                     # merges the new ids into roster_raw.csv
python history.py --missing --resume # scrape only the ids with no cached rows
python load.py                       # rebuild; alumni come out as active:false
python top10_relink.py               # re-link the record board (no xlsx needed)
# or: python top10_from_xlsx.py <xlsx>   # full rebuild of top10.json from the workbook
```

`top10_relink.py` re-resolves the names already in `data/top10.json` against the
grown roster — use it after a backfill when you don't have the workbook handy.
Names with no profile (pre-TFRRS record holders) and TFRRS duplicate-id people
stay unlinked; it lists them.

`roster.py` now **merges** with the existing `roster_raw.csv` (recomputing
`active` from the current team pages), so once you've scraped a season's URL once
you can delete it from `rosters.txt` and those athletes stay in the file. Pass
`--no-merge` for the old from-scratch behaviour. Alumni get an `/athlete/<id>`
page and Top 10 links but stay out of the roster, events leaderboards and home
feed (those filter on `active`). Fill in `graduation_year` / `status` / `bio` by
hand in `data/athletes.json` — the merge preserves them.

### Athletes from before the rosters (pre fall 2009)

TFRRS's oldest Stevens roster page is 2009-10, so earlier alumni are on no
roster. `backfill_old.py` finds them from old event results pages instead:
it reads every pre-2010 result page our athletes' histories link to, takes the
rows whose team link is exactly Stevens' team page (`NJ_college_{m,f}_Stevens`
— *not* any URL ending in "Stevens": Thaddeus Stevens, a PA junior college,
ran many of the same meets), rejects anyone whose own profile names another
team, and adds the rest to `roster_raw.csv` as alumni. Their histories link
more old meets, so repeat until a round finds nobody:

```bash
python backfill_old.py && python history.py --ids $(cat data/backfill_new_ids.txt)
# ...repeat, then:
python load.py && python dedupe_scan.py && python top10_relink.py
```

Done once (Dec 2026: 48 athletes, 5 of them duplicate ids). Only re-run if
older results get added to TFRRS.

### Duplicate athletes (one person, two+ TFRRS ids)

TFRRS re-issues an athlete id on re-registration and did a mass split around
2012, so a backfill pulls in the same person twice: id-A (2009-2012) + id-B
(2012-2013), same events, back-to-back years.

```bash
python dedupe_scan.py            # cluster by name, show the candidates
python dedupe_scan.py --write    # (re)generate athlete_aliases.csv
```

Cross country ids: `python dedupe_scan.py --xc` lists only clusters with an
XC-only athlete (TFRRS gave some runners a separate XC id in 2018 and 2022),
track id as canonical; `--xc --write` *appends* them to `athlete_aliases.csv`
commented out under a REVIEW heading and never rewrites the rest. Uncomment
the pairs that are one person.

Careful: aliases already folded by `load.py` no longer show up as clusters, so
`--write` on a loaded dataset *drops* them. To add new ones, run without
`--write` and append the rows by hand.

`athlete_aliases.csv` is `alias_id,canonical_id,note`. `--write` pre-fills it
(canonical = the id with the most marks) and comments out clusters whose
segments have a multi-year gap or heavy overlap — those might be two different
people, so check and uncomment. `load.py` then, every run: remaps each alias's
performances to the canonical before flags/ids, gives the alias no
`athletes.json` row, and lets the canonical inherit any `status` / `bio` / …
that was set on an alias. Re-run `top10_relink.py` afterwards.

### Shared TFRRS ids (one id holding several people's results)

Before TFRRS's 2012 profile split, some results were filed under a teammate's
id. Stevens has one known case: **2672028** (Ashley Princiotta) also holds
2010-2012 results of Kelly Freed, Amira Dardir, Laura Lemke, Maura Quinn, Amber
Rorick and Christine Hecker, whose own ids only start 2012-12-01.

`performance_owners.csv` pins each such result to its owner:
`tfrrs_athlete_id,result_link,mark,owner_id,...`. `load.py` moves a cached row
to `owner_id` when all three of id, result page and mark match (the mark matters:
one page can carry two people under the shared id); nothing else is touched, and
a later re-scrape of the shared id is re-sorted the same way. The list was built
by reading every result page linked from 2672028 and taking the name printed on
the row with that mark (all 174 rows matched exactly one name; 43 are
Princiotta's own and stay). Tell-tale of another case: one athlete with two
different marks in the same distance race on the same day.

### Meets filed under the wrong season

A result's indoor/outdoor season comes from the section of the TFRRS profile it
sits in. If TFRRS files a whole meet under the wrong one, add it to
`meet_seasons.csv` (`meet_id,season,meet,note`; season `i`/`o`) and `load.py`
sets the season of every result whose link has that meet id. Known case: the
NYU Fastrack Invitational of 2008-02-29 (meet 8473), listed under "Outdoors".
After adding an indoor meet, run `track_types.py` so it gets a banked/flat entry.

### Top-10 marks that aren't on TFRRS

Some 2006-2010 list marks come from meets that never made it onto TFRRS, so
the profile would show a worse best (or nothing) next to the athlete's
all-time rank. `list_marks.csv` holds those marks
(`athlete_id,event_id,season,mark,date,...`, mark written exactly as on the
list) and `load.py` adds each as a performance with no result link and
`"source": "list"`; the profile shows them unlinked with an asterisk and a
footnote. `seed_cache.py` leaves them out of the cache (load re-adds them).
`load.py` warns if a row stops matching `data/top10.json`, and skips it with a
note if TFRRS ever shows the same mark (the row can then be deleted). Add a row
only after checking the athlete's TFRRS profile really lacks the mark — check
the other season too, see above.

### New season roll-over (each fall, once TFRRS + stevensducks.com update)

```bash
python roster.py && python history.py --missing && python load.py
```

Then diff the old vs. new `roster_raw.csv` (back it up first — it's git-ignored)
and, in `../data/athletes.json`:

- athletes who dropped off: `status` = `"graduated"` (+ `graduation_year`) or
  `"left"` / `"transferred"`. Check their result span, not just TFRRS's class
  label — TFRRS often lags a year (a "JR-3" with four seasons of marks graduated).
- cross-check class years against the Sidearm roster for the new season and set
  `year_override` where TFRRS is behind; set `active_override: true` for anyone
  on the Stevens roster but missing from TFRRS's team page.
- photos: add the new season's explicit `/roster/YYYY-YY` URLs to the top of
  `photo_rosters.txt` (the bare `/roster` URL lags for weeks), then
  `photos.py` and `photos_upload.py --only <active ids>`.

Season-best flags and "this season" roll over on their own on Sept 1
(`load.py`'s default cutoff; `lib/season.ts` on the site).

### Roster photos → Cloudinary

Separate from the TFRRS pipeline. Pulls headshots off the official Stevens site
(`stevensducks.com`, a Sidearm build) and uploads them to Cloudinary keyed by
TFRRS id, which is exactly what the site fetches
(`res.cloudinary.com/<cloud>/image/upload/.../<athlete_id>`) — so no code or
data change is needed once it runs.

```bash
python photos.py                 # scrape photo_rosters.txt, match names, download
python photos.py --dry-run       #   match + coverage report only
python photos_upload.py          # push data/photos/* to Cloudinary (overwrites)
python photos_upload.py --dry-run
python photos_upload.py --only 8919566,9251050
```

- `photo_rosters.txt` — the roster pages to scrape, **freshest first** (first
  page an athlete appears on wins). Track before cross-country; XC is the
  fallback headshot source for distance runners. URLs here *are* guessable
  (`/sports/{mens,womens}-track-and-field/roster/2023-24`), unlike TFRRS's.
- Name → id matching reuses the alias / accent-folding rules from
  `top10_from_xlsx.py`, plus a tiny `NAME_OVERRIDES` map in `photos.py` for
  preferred names that share no prefix (e.g. roster "Sarah" vs. data "Lillian").
  `photos.py` prints every athlete left without a photo and every roster name
  that matched nobody.
- `photos_upload.py` needs `CLOUDINARY_API_KEY` / `CLOUDINARY_API_SECRET` (plus
  `NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME`) in `../.env`. It uploads with
  `public_id=<athlete_id>`, `overwrite=True`, `invalidate=True`, and stores the
  athlete's name as the Cloudinary display name + context caption.
- Output (`data/photos/`, `data/photos_manifest.csv`) is git-ignored like the
  rest of `scraper/data/`.

## What the files contain

`load.py` produces rows that match `stevens_stats/prisma/schema.prisma` exactly:

- **athletes.csv** — `athlete_id` is the TFRRS id. `year` is the class year as an
  int (FR=1 … 5); set `year_override` in `data/athletes.json` to pin it when
  TFRRS is wrong (e.g. a 5th-year still listed SO-2). `active` is 1 for the
  current roster, 0 otherwise (see *Backfilling alumni*). The scrape owns
  `first_name`, `last_name`, `year`, `sex`, `active`; everything else in
  `athletes.json` (`nickname`, `bio`, `image_path`, `graduation_year`, `awards`,
  `status`, `year_override`, `active_override`) is hand-maintained and preserved across re-scrapes
  and `--push`.
- **events.csv** — the 33 reference rows, derived from the event map in
  `tfrrs.py`. Static; only changes if you add an event.
- **performances.csv** — one row per valid result, ever. `mark` is stored
  unit-less: track = seconds (`1:56.98` → `116.98`), field = metres, multis =
  points. `performance_id` is assigned deterministically (sorted by athlete,
  event, date, mark) so re-runs are stable. The four `is_*_best` columns mark
  which rows are that athlete's best for the event (see schema.prisma for what
  each means); indoor vs. outdoor is read from the row's own `season`. On
  `--push`, rows are MERGEd on `(athlete_id, event_id, date, mark, season)` —
  new rows inserted, existing rows' flags refreshed.

### Season-best cutoff (`--since`)

`is_season_best` marks the best mark on/after a cutoff date. Default is **Sept 1
of the current academic year**. A backfill run in the pre-season will
legitimately set `is_season_best` on nothing — that's correct, the season hasn't
started. Pass `--since YYYY-MM-DD` to override.

## Database connection for `--push`

`load.py` reads, in order:

1. `STEVENS_DATABASE_URL` — a Prisma-style `sqlserver://…` URL.
2. else `STEVENS_DB_SERVER` / `STEVENS_DB_NAME` / `STEVENS_DB_USER` /
   `STEVENS_DB_PASSWORD` (defaults to the local `MICKLAPTOP\TEW_SQLEXPRESS`
   instance the old tools used).

`STEVENS_DB_DRIVER` defaults to `ODBC Driver 17 for SQL Server`.

If you are not on SQL Server, skip `--push` and import the CSVs directly
(`BULK INSERT`, `prisma db seed`, `\copy`, etc.) — the column names line up.

## Banked vs. flat (indoor)

```bash
python track_types.py                  # new indoor meets only (cached)
python track_types.py --retry-unknown  # re-check meets stored as unknown
```

Reads the indoor meet ids from `../data/performances.json`, fetches each new
meet page once and records `"banked"` / `"flat"` from its header ("200m
(Banked)") in `../data/meet_tracks.json`. Part of `npm run data` and the GitHub
Action. The events page uses it to hold banked marks to the banked standard.

## Places

`history.py` also reads each result's finishing place from the athlete page's
"Meet Results" tab (`tfrrs.parse_places`): "1st (F)", "3rd (P)", "14th". It's
matched to the event-history row by result link + mark (a prelim and a final
share a link) and saved as `place` (an integer) and `round` ("F", "P", … or
blank) in `performances_raw.csv` and `../data/performances.json`. Caches from
before places were read have blank columns; `history.py --all` fills them.

The site turns places into honors (`lib/championships.ts`): a meet is a
championship by its name (`lib/champMeet.ts`: MAC, Empire 8, CTC, ECAC DIII,
AARTFC, NCAA DIII; entry lists and "Challenge Cup" invites aren't), 1st in a
final there is a title, top 8 in an NCAA final is an All-American. Relay
places come from `relays.json`.

## Relays

```bash
python relays.py              # new meets only (cached)
python relays.py --meet 95929 # re-fetch one meet
python relays.py --workers 6  # a backfill: several meets at a time
```

Athlete pages don't list relays, so `relays.py` reads them from the meets: for
every meet in `../data/performances.json` not yet in `../data/relays.json`,
it opens the meet page, follows each relay event and keeps the Stevens rows
(event, A/B team, round, time, place, the four runners with their TFRRS ids).
Part of `npm run data` and the GitHub Action, after `track_types.py`. The
first full run (2005 on, ~420 meets) takes over an hour; a weekly run fetches
only that weekend's meets.

TFRRS prints several decoy TIME cells per row and hides all but one with a
`<style>` rule (`.round_… { display: none }`); the time is the cell whose class
isn't hidden. Each round has a full-width summary table followed by one table
per heat repeating it with last names only; only the summaries are read.

## Cross country

TFRRS lists XC races on the same athlete pages as track, so `history.py`
already reads them: a table whose results link to `/results/xc/<meet>/` is
XC (its CSS class says "indoor"; ignore that). Those rows have season `x`, no
event id, and the race label as TFRRS writes it in `distance` (`8k`, `6k`,
`8.001k`, `3.2k`; kept as is, the site decides how they group). `load.py`
writes them to `../data/xc_results.json` (`result_id`, `athlete_id`,
`meet_id`, `distance`, `mark` in seconds, `date`, `place`), leaving
`performances.json` to track.

Athletes: `roster.py` also reads the XC team pages (the current one every run,
past seasons from `rosters.txt`, 2012 on). An XC roster only *adds* people no
track roster has (`sport` = `xc` in `roster_raw.csv`), so track athletes keep
their track class year and `active`. `load.py` gives an XC-only athlete with
results `"xc_only": true` and leaves out XC ids with no results (TFRRS's empty
re-registration ids). `xc_active` marks everyone on the current XC page, so
`history.py` re-reads them weekly in the fall even before the indoor roster
is up.

Team scores: `xc_meets.py` (new meets only, cached like `relays.json`):

```bash
python xc_meets.py                # new meets only
python xc_meets.py --meet 26485   # re-fetch one meet
python xc_meets.py --all           # re-fetch every meet (after a parser change)
python xc_meets.py --add-runners  # + Stevens runners with unknown ids
```

For each race Stevens ran it keeps every scored team (place, name, score),
Stevens' row (place, score, times, runners 1-7) and the Stevens finishers
(place, time, team-scoring place). Stevens is matched by its XC team-page
link, not the name ("Wis.-Stevens Point" runs at NCAAs).

Courses: `xc_courses.csv` (`meet_id,course,note`), by hand, because TFRRS's
venue text is typo'd or missing. `xc_meets.py` copies it into
`xc_meets.json` every run and lists the meets without one.

Wrong distances: `xc_distances.csv` (`meet_id,tfrrs,distance,note`) gives a
race its real distance where TFRRS's label is wrong (only with evidence;
otherwise TFRRS's label stands). `load.py` applies it to `xc_results.json`
and `xc_meets.py` to the race (keeping TFRRS's label as `tfrrs_distance`).
Today: the 2013 Empire 8 women's race, labelled 6k but a 5K (Empire 8
women ran 5K until 2017), and the 2026 Border Battle men's 8K, labelled
8.001k (folded into 8K; the meet page notes only real corrections).

Wrong statuses: `xc_status.csv` (`meet_id,tfrrs_id,status,note`) gives a
runner with no time their real status where TFRRS's is wrong (a DNF listed
as "ENR"); `xc_meets.py` applies it every run, keeping TFRRS's as
`tfrrs_status`. Meet pages show only DNF rows.

Before 2012 there are no XC rosters. `--add-runners` appends Stevens runners
found on meet pages to `roster_raw.csv`; then `history.py --missing`,
`load.py`, and `xc_meets.py --add-runners` again, until it adds no one.

## Weather

`weather.py` keeps the race-day weather for every XC meet and every outdoor
track meet in `../data/weather.json`, from Open-Meteo's historical archive
(archive-api.open-meteo.com: free, no key, hourly back to 1940 from the ERA5
reanalysis). The meet pages show it as one line under the header.

```bash
python weather.py                    # what's missing (new venues, then days)
python weather.py --max-minutes 8    # stop after 8 minutes (the weekly run)
python weather.py --meet 26485       # forget a meet and fetch it again
```

- **Where:** an XC meet's course (`xc_courses.csv`); a track meet's venue is
  read once from its TFRRS header. `venue_coords.csv` maps each venue text to
  coordinates (town or campus is close enough: the model's grid is several
  miles across). A venue missing from it is listed at the end of the run;
  add it and the next run fetches its meets. Fixed a venue's coordinates?
  `--meet` its meets to refetch them.
- **When:** the scheduled start (this season's stevensducks.com schedule,
  stored with the day so it survives the season roll-over) for 3 hours (XC)
  or 6 (track); otherwise a typical race window, XC 10 AM-1 PM, track
  11 AM-5 PM. The page says which.
- **Cached:** each race day is fetched once, when it's 6+ days old (the
  archive lags ~5 days), so a meet's weather shows up on the second weekly
  run after it. A run that hits Open-Meteo's free request limit, or its time
  budget, keeps what it has and the next run continues. The weekly run
  never fails on it.

## If TFRRS changes its HTML

Everything fragile is in `tfrrs.py`:

- `parse_roster` — looks for the team-page table whose header is `NAME | YEAR`.
- `parse_history` — reads the per-event tables inside `<div id="event-history">`;
  each row is `mark | meet | date` with a link to the meet result.
- `parse_mark`, `parse_meet_date` — cell-text clean-up (wind readings, date
  ranges like `Feb 28-Mar 1, 2025`).
- `parse_meet_track` — the "<size>m (Banked|Flat)" cell in a meet page's header.
- `EVENT_IDS` — event name → the site's `event_id`. Add new events here; the
  `Events` table is seeded from this map on `--push`.
- `HIGHER_IS_BETTER_EVENTS` — which events score "bigger is better" (jumps,
  throws, multis). Used when flagging bests.
