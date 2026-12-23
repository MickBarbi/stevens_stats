# data/

The site's entire dataset. `lib/data/` imports these at build time; there is
no database. Files are small enough to keep in git — the history *is* the backup.

## Scraper-generated (do not hand-edit)

`scraper/load.py` overwrites these on every run:

| File | Contents |
|---|---|
| `athletes.json` | One entry per athlete. `first_name`, `last_name`, `year`, `sex`, `active` come from the roster scrape. `nickname`, `bio`, `image_path`, `graduation_year`, `awards`, `status`, `year_override`, `active_override` are **preserved** across re-scrapes — edit those here. `year_override` (int) pins the class year when TFRRS is wrong. `active_override` (bool) pins `active` when TFRRS's team page disagrees with the official stevensducks.com roster (e.g. someone on this season's Stevens roster TFRRS hasn't re-added); `history.py` honours it too, so their new marks still get scraped. `"active": false` = a former athlete (dropped off the roster, or an alumnus backfilled via `scraper/rosters.txt`); they get an `/athlete` page and Top 10 links but are hidden from the roster / events / feed. `"xc_only": true` (only on those rows) = runs cross country only, no track results; they get a profile and show wherever cross country does (meet pages, the XC lists, Compare, search); track-only lists leave them out. |

Roster photos are served from Cloudinary with the athlete's **TFRRS id** as the
`public_id` (e.g. `8327859.webp`). Set `image_path` on an athlete only to point
at a differently-named upload; leave it `null` otherwise.
| `photo_rev.json` | `{ "rev": <int> }` — a cache-buster `lib/photo.ts` appends as `?v=`. `scraper/photos_upload.py` bumps it after every Cloudinary batch so replaced photos beat the `next/image` (~30-day) and browser cache. Commit it with the upload. |
| `events.json` | The 33 events (`event_id`, `event_name`, `event_season`). |
| `schedule.json` | This season's meets from stevensducks.com (`scraper/schedule.py`): `name`, `start` / `end` (a multi-day meet is one entry), `time` (first day, when listed), `city`, `venue`, `teams` (`"m"` / `"f"`), `info` (the meet's own page), `recaps` (Stevens Athletics stories: `team`, `date`, `url`), `done`. Feeds the home page's next-meet card and recap links, the Meets page schedule and `/schedule.ics`. A failed fetch keeps the last good copy. |
| `xc_results.json` | Every cross country result (`scraper/load.py`; `scraper/README.md` → Cross country): `result_id`, `athlete_id`, `meet_id` (TFRRS XC meet), `distance` (the race label as TFRRS writes it: `8k`, `6k`, `8.001k`, …), `mark` (seconds), `date`, `place`. |
| `xc_meets.json` | Cross country meets from their TFRRS pages (`scraper/xc_meets.py`, a cache: each meet fetched once): `meet`, `date`, `venue` (TFRRS's text), `course` (from `scraper/xc_courses.csv`), and per race Stevens ran: `title`, `sex`, `distance`, `teams` (every scored team: `place`, `team`, `score`, `stevens`), `stevens` (place, score, `total_time`, `avg_time`, `scorers` 1-7), `finishers`, `runners` (Stevens: `athlete_id`, `name`, `place`, `time`, `team_place`, `year`). |
| `xc_schedule.json` | This season's cross country meets from stevensducks.com, same shape as `schedule.json` (`scraper/schedule.py`). Shown with the track schedule (Meets page, next-meet card, `/schedule.ics`). |
| `weather.json` | Race-day weather for XC and outdoor track meets (`scraper/weather.py`, a cache; `scraper/README.md` → Weather), by TFRRS meet id: `sport`, `venue`, and per race day: the window (`from`, `to`, local; `timed` when it starts at the scheduled time), `lo` / `hi` (°F), `feels` (when 3°+ off), `hum` (%), `wind` / `gust` (mph), `dir`, `precip` (in), `sky`. Shown on meet pages. |
| `performances.json` | Every result, with its finishing `place` and `round` ("F" final, "P" prelim; null when TFRRS gives none) and `is_personal_best` / `is_collegiate_best` / `is_overall_best` / `is_season_best` flags. `mark` is unit-less (track = seconds, field = metres, multis = points). |

Regenerate:

```bash
python scraper/roster.py && python scraper/history.py && python scraper/load.py
```

## Hand-maintained

**`top10_exclusions.json`**: results that would place on an all-time top-10
list but don't count, so the site doesn't flag them as top-10 marks waiting
to be added. An array of:

```json
{
  "athlete_id": 7974783,
  "name": "Nicole Waletzki",
  "event_id": 21,
  "season": "outdoor",
  "mark": 10.33,
  "date": "2022-05-07",
  "reason": "wind-aided (+2.7)"
}
```

- Leave out `mark` and `date` to exclude all of the athlete's marks in that
  event and season (e.g. they competed unattached). `name` is just for reading.
- What it's for: the lists in `top10.json` are kept by hand, so a new top-10
  mark is in the results before it's on a list. The build works these out
  (`pendingTop10()` in `lib/data/topTen.ts`): the home feed and meet pages badge them
  ("#4 all-time", or SR for a new #1), and the data refresh opens a GitHub
  issue for new ones (`scraper/top10_report.py`). Once a mark is on the list,
  the badge stays; it just comes from the list.
- Common reasons not to count a mark: wind over +2.0 m/s (sprints, hurdles,
  jumps outdoors), competing unattached. TFRRS shows wind on the result page.
- A relay time is excluded by relay instead of athlete:
  `{ "relay": "4x400 Relay", "gender": "m", "season": "outdoor", "mark": 201.5,
  "date": "2026-04-18", "reason": "mixed team" }` (`mark` in seconds; leave
  out `mark` / `date` as above). The season's next-fastest team then counts.

**`xc_all_conference.json`**: All-Conference cross country honors the
place rule gets wrong. The profile works the team out from the TFRRS place at
the conference meet (`xcAllConferenceTeam` in `lib/xc.ts`: MAC 10 a team, three
teams; Empire 8 and CTC by year, docs/XC_PLAN.md XC-3.1), but TFRRS's place can
count runners from outside the conference. One row per fix:
`{ "meet_id": 6145, "athlete_id": 4173507, "team": 2, "note": "..." }`
(`team` 1-3, or 0 for no honor).

`load.py` creates the files below empty if missing and never overwrites them:

**`qualifying_standards.json`** — array of:

```json
{
  "event_id": 6,
  "gender": "m",
  "season": "indoor",
  "mac_qualifying_standard": 115.5,
  "aartfc_qualifying_standard": 113.0
}
```

- `gender` is `"m"` / `"f"`, `season` is `"indoor"` / `"outdoor"` — one row per
  combination.
- Marks use the same unit-less convention as `performances.json`.
- A row with **both** standards `null` marks the event as *not contested* at MAC
  / AARTFC for that season+gender; the events page shows a note instead of
  standard values. One `null` (and one number) just means that meet has no
  standard for it.
- Indoor races where a banked track has its own, faster standard (200, 400,
  800, Mile, 3000, 5000) also carry `mac_banked_standard` /
  `aartfc_banked_standard`. The two plain fields are the **flat** standards; on
  the standards sheet the banked one is the number in parentheses. Leave the
  banked fields out where there is only one standard.
- On the events page an athlete's name turns blue if they meet the AARTFC
  standard, red if they meet the MAC standard. Where a banked standard exists, a
  banked mark has to beat the banked standard and a flat mark the flat one, so
  either can qualify; banked marks show a small **B** (track type comes from
  `meet_tracks.json`).

**`meet_tracks.json`** — whether each indoor meet was on a banked or flat track.
Written by `scraper/track_types.py` from the "200m (Banked)" / "200m (Flat)"
line in the TFRRS meet header; a cache, so each meet is fetched once.

```json
{ "96929": { "track": "banked", "size": 200, "meet": "Armory Collegiate December Carnival" } }
```

- Keyed by the TFRRS meet id (the number after `/results/` in a result link).
- `track` is `"banked"`, `"flat"` or `null` (TFRRS didn't say, treated as flat).
  `size` is the track length in metres.
- Hand edits stick: correct an entry and it is not re-fetched.

**`archives.json`** — *Stute* clippings built by
`scraper/archives/build_archives.py` from `scraper/archives/batches/*.json`.
Don't edit it: fix the batch file and re-run the script. Each item has `id`,
`date` (`YYYY`, `YYYY-MM` or `YYYY-MM-DD`; `date_confidence`), `sport`,
`headline` (`headline_added` when the clipping had none), `summary`,
`transcription`, `names`, `notability`, notes, and `deck` / `slide` (the
source scan).

**`relays.json`** — every Stevens relay, read from TFRRS meet pages (athlete
pages don't list relays). Written by `scraper/relays.py`; a cache, so each meet
is fetched once.

```json
{ "95929": { "meet": "2026 MAC Outdoor Track Field Championships", "date": "2026-05-01", "season": "o",
  "relays": [ { "event": "4x100 Relay", "gender": "m", "team": null, "mark": 42.98, "place": 4,
    "round": "Finals", "legs": [ { "name": "Connor Robinson", "athlete_id": 8327857 } ],
    "link": "https://www.tfrrs.org/results/95929/5975210/…/Mens-4-x-100-Relay" } ] } }
```

- Keyed by the TFRRS meet id; a meet with no Stevens relays has `"relays": []`.
  `date` / `season` come from the meet's results in `performances.json`.
- `team` is `"A"` / `"B"` when Stevens ran more than one, `round` is
  `"Prelims"` / `"Finals"` when there were rounds (each round its own row),
  `mark` is seconds. `legs` are in running order (four of them; very old meets
  name no runners, so none). A leg's `athlete_id` is its TFRRS id with merged
  ids applied; it links to a profile when it's in `athletes.json`.
- All-time places are worked out on the site, one team per season: a season
  (indoor or outdoor, one year) puts its fastest team on a list, whoever ran.
  That time takes the list's entry for the year if it matches, or is a pending
  top-10 time if it beats what the list has for that year (reported like
  individual marks; see `top10_exclusions.json` for times that don't count).
- Hand edits stick: correct an entry and it is not re-fetched (add a `note`
  on the relay saying what was fixed and why). A meet with a
  relay page that failed to load lists it under `failed` and is tried again on
  the next runs (three tries in all).

The events page opens on the current season (indoor Sept–Feb, outdoor otherwise);
`currentSeason()` in `lib/data/core.ts` sets the boundary.

**`blog_posts.json`** — array of:

```json
{
  "post_id": 1,
  "title": "...",
  "subheading": "...",
  "body": "...",
  "author": "...",
  "created_on": "2026-01-15"
}
```

`post_id` must be unique; `created_on` is `YYYY-MM-DD` (newest sorts first).

**`top10.json`** — the official all-time top-10 lists. This is the source of
truth for "team rank" (the scraped data only covers the current roster, so it
can't rank against alumni or handle relays). Array of:

```json
{
  "event_id": 6,
  "event_name": "800 Meters",
  "gender": "m",
  "season": "indoor",
  "relay": false,
  "entries": [
    { "rank": 1, "athlete_id": 7892451, "name": "Jake Porco",
      "mark": "1:52.34", "date": "2023-02-18",
      "link": "https://www.tfrrs.org/results/..." },
    { "rank": 2, "athlete_id": null, "name": "Older Alum",
      "mark": "1:53.10", "date": "2015-03-01" }
  ]
}
```

Names: a linked entry or relay leg (`athlete_id` set) is **displayed with the
athlete's profile name** (`nickname` or `first_name`, then `last_name` from
`athletes.json`), so to change how someone's name reads, set their `nickname`
in `athletes.json` — the stored `name` here only shows for unlinked entries
(and helps `top10_relink.py` match them).

- `event_id` — the numeric id from `events.json` for individual events; `null`
  for relays. `event_name` is always shown as-is.
- `gender` is `"m"` / `"f"`, `season` is `"indoor"` / `"outdoor"`.
- Relay lists: `"relay": true`. Each entry has no `name` / `athlete_id` / `date`;
  instead it has `"members": [{ "name": "A", "athlete_id": 123 | null }, …]` (one
  per leg, each linked to `/athlete/<id>` when that runner is on the current
  site) and `"year"` — a relay is tracked once per season regardless of lineup.
- `athlete_id` (individual entries) links to `/athlete/<id>` when that person is
  on the current site; `null` for anyone not in the system.
- `link` (optional) makes the mark a link to the result. `mark` is the string
  as written on the official list. `date` is `YYYY-MM-DD` (individual entries). A multi-day mark (heptathlon,
  pentathlon over two days) can add `"date_end": "YYYY-MM-DD"`; `/records`
  then shows the range ("December 4–5, 2026").
- This file is generated from the official Excel lists (see
  `scraper/`-adjacent one-off scripts / the conversion in the redesign log) but
  is committed as data and can be hand-edited.
- Powers the `/records/<indoor|outdoor>/<men|women>` pages, the "Team Rank" columns on the events and athlete
  pages, and the "SR" badge (rank 1) on the home feed / athlete page.

The records board's URLs are `/records/<view>/<gender>`: view `indoor`,
`outdoor` or `club`, gender `men` or `women` (`lib/recordsPath.ts`). `/records`
redirects to `/records/indoor/men`.

**`club_records.json`** — Castle Point Racing (CPR), the Stevens alumni club's
records. Shown at `/records/club/<men|women>` ("CPR (alumni club)" in the view
dropdown), in search, and as a chip on the
athlete's profile. Hand-maintained; one row per record:

```json
{ "gender": "m", "surface": "road", "event": "Marathon", "athlete_id": 7367484,
  "name": "Ronnie Melao", "mark": "2:34:27",
  "race": "ACCR Philadelphia Marathon", "date": "2025-11-22" }
```

- `surface` is `"road"`, `"track"`, `"short_track"` or `"xc"` — the page groups
  by it, in that order. Within a surface, rows show in file order.
- `mark` is free text, shown exactly as written (one record per event, so
  nothing is compared or ranked). `date` is `YYYY-MM-DD`.
- `athlete_id` links the name to `/athlete/<id>`; `null` for someone not on the
  site. A linked record shows the athlete's profile name (TFRRS name + optional
  `nickname` in athletes.json), like the top-10 lists, so a name is changed in
  one place; `name` is only used for unlinked holders.
- Only rows that exist are shown: no placeholder for an event without a record,
  and a surface with no rows for that gender is left out.
- Never counted in Team Rank, the "SR" badge or the home records strip — those
  read `top10.json` only.

**`coaches.json`** — head-coach timeline shown on `/history` (most-recent-first
— storage order doesn't matter, the page sorts by `start_year` descending),
hand-typed from the program's newspaper archive (`scraper/archives/batches/`).
Array of:

```json
{
  "coach_id": 3,
  "name": "Al Alonso",
  "start_year": 1984,
  "start_year_approximate": false,
  "end_year": null,
  "end_year_approximate": false,
  "role": "Head Coach",
  "note": "Longest-tenured coach on record — took over cross country in 1984, a year after graduating from Stevens himself.",
  "research_note": "Longest-tenured head coach on record; still coaching as of the last archive mention.",
  "athlete_id": null
}
```

- `start_year` is always set (best-known, even if approximate); `end_year: null`
  means "still coaching as of the last archive mention," not "unknown" — use
  `end_year_approximate` for genuine uncertainty about *when* someone left.
- `start_year_approximate` / `end_year_approximate` flag each year
  independently — hire years are often solid, departure years are often
  inferred from a last mention, and those are different levels of confidence.
- `note` is the public-facing bio shown on `/history` (plain text; an
  in-site link can be written as `[Michael Hoffman](/athlete/573132)`) — written to be
  readable/interesting for a random visitor, not a research log. Pull the
  color from the actual clippings (`scraper/archives/batches/`), not just the
  bare facts.
- `research_note` is the sourcing/verification record for whoever maintains
  this file (deck + slide numbers, spelling variants, confidence caveats,
  what's still unconfirmed) — not rendered on the page.
- Gaps between entries are not stored — the `/history` page sorts coaches
  most-recent-first and derives/displays each gap from that coach's
  `start_year` against the *next-older* entry's `end_year`.
- `athlete_id` links to `/athlete/<id>` on the rare chance this person is also
  in the scraped roster system; almost always `null`.
- `assistants` (optional): `[{ "name", "years_label", "bio", "athlete_id"? }]`
  — the head coach's assistant coaches, shown under the coach's card as
  tap-to-expand chips (`bio` may be `null`: "No further info found.";
  `athlete_id` links a former Stevens athlete's profile). Wood, Harden and
  Kolibab's staffs come from the stevensducks.com roster pages (2012-13 on)
  and coach bios; McGinn and Crawford (2003-12) predate those rosters.
- A person can appear here *and* in `alumni.json` (e.g. Al Alonso, as both a
  record-setting athlete and later head coach) — that's intentional, not a
  duplicate; the two files answer different questions.

**`alumni.json`** — notable historical figures shown on `/history` (rendered
*above* the coaches list, oldest-first), hand-typed from the same archive plus
`data/top10.json` for the most recent entries. Not the roster/athlete-profile
system (`lib/athlete.ts`'s `alumniLabel`/`isFormerAthlete`) — most of these
people predate the site's scraped data (~2008+) entirely. Array of:

```json
{
  "alumnus_id": 5,
  "name": "Alex Kainer, '19",
  "sort_year": 2019,
  "years_label": "2016–19",
  "note": "Kainer swept the men's sprint records during his four years at Stevens and still holds every one of them...",
  "research_note": "From data/top10.json rank-1 entries (all still current as of the last data refresh): 60m indoor 6.93 (2018-02-24)...",
  "athlete_id": 5666139
}
```

- `sort_year` orders the list; `years_label` is the freeform display string —
  compound careers (athlete, then coach), single-year mentions, and vague
  decades ("1990s") are all valid.
- `note` / `research_note` follow the same split as `coaches.json`: `note` is
  the public-facing bio (write it to be worth reading, not just a fact dump),
  `research_note` is the sourcing record and isn't rendered.
- Deliberately kept short for now — a handful of people spanning the archive,
  mixing recent record-holders (clear numbers, straight from `top10.json`)
  with older figures who are mostly a good story rather than a stat line.
- `athlete_id` links to `/athlete/<id>`; only set for post-~2008 athletes who
  exist in the scraped roster (e.g. recent record-holders) — expect `null` for
  older entries.
