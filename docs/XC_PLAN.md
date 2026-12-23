# Cross country: plan

The README's "Next up, item 1" turned into a working list. Work it top to
bottom. Each item is one small, themed commit (or a few) on a side branch.
**Nothing goes to `master` until Phase 6.** The site goes live with XC in
one push, not a drip of half-features.

Status key: `[ ]` to do, `[~]` in progress, `[x]` done, `[?]` needs your call.

## Where things stand today

- The scraper already *sees* XC. TFRRS athlete pages list XC races alongside
  track, but `tfrrs.EVENT_IDS` only knows `(Indoors)` / `(Outdoors)` names.
  So "8K (XC)" and the like are dropped silently: there are 0 XC rows in
  `performances_raw.csv`.
- `load.py` already accepts `/results/xc/<id>/` meet links.
  `backfill_old.py` already recognises `/teams/xc/` pages.
- Some athletes have a track id and a separate XC id (Mick Barbi is one).
  `athlete_aliases.csv` can fold them together once we know the pairs.
- XC-only athletes (never ran track) aren't on the `tf` team pages, so
  `roster.py` never finds them.
- The site assumes two seasons, `season: "i" | "o"`, in about 8 files, plus
  `currentSeason()` (indoor/outdoor only) and `championshipOf()`
  ("Indoor"/"Outdoor" labels).
- **TFRRS blocks this container.** Every scrape has to run in a GitHub Action.
- `stevensducks.com` (the schedule source) *is* reachable from here.
- Already XC-aware: CPR club records (road / track / XC) and the *Stute*
  archives (XC clippings).

## Decisions (all answered)

- [x] **D1. All-time lists.** Decided Dec 21: both. A distance list per
  sex with a "courses differ" note, plus course records. Lists for men's
  8K, women's 6K and women's 5K (the Empire 8 women's distance through
  2016). Adding one later (men's 5K, say) must stay a one-line change:
  `XC_LIST_DISTANCES` in `lib/xc.ts`, which the lists, the records page
  and every runner's team rank read. Other distances still show on
  profiles, meet pages and course records. Men's 5K added later the same
  day (the home opener), by that one line.
- [x] **D2. Where XC lives.** Decided Dec 21: mostly XC is a third season
  inside the existing pages (filters gain "XC" next to Indoor/Outdoor),
  no big divide. An `/xc` page for the lists and latest meet is fine, but
  details are worked out when we get there.
- [x] **D3. Linking split profiles.** Built that way: `dedupe_scan.py --xc`
  appends each track/XC pair to `athlete_aliases.csv` commented out, and
  nothing folds until you uncomment it.
- [x] **D4. How far back.** Decided Dec 21: everything TFRRS has, like track.
- [x] **D5. Home page in the fall.** Decided Dec 21: yes, lead with XC
  from Aug 15 to the end of November (`isXcSeason`). Not a rework: the
  same home page, with XC info in place of the track content. Details in
  XC-3.7.

## Phase 0: Recon (done Dec 21)

- [x] **XC-0.1** A temporary workflow (`xc-recon.yml` + `scraper/xc_recon.py`,
  both now deleted; git history has them) ran in two passes. It saved:
  - all 15 XC rosters per gender;
  - 22 athlete pages;
  - 7 XC meets, from 2010 to the 2026 NCAA meet.
- [x] **XC-0.2** Findings:
  - **Event names** in an athlete's event history are bare distances with
    no season tag: `3.2k`, `4k`, `5k`, `6k`, `8k`, and odd measured ones
    such as `8.001k`.
    - The table's CSS class says `indoor`, so it can't be trusted. An XC
      result is one whose link is `/results/xc/<meet>/…`.
    - Today `parse_history` drops them only because `EVENT_IDS` doesn't
      know the names.
    - With the names added, Mick's XC page gives 21 results, all with
      places (`"105th"`, no round). Marks parse as seconds already.
  - **Result links** are per meet, not per race: `/results/xc/26485/Meet_Name`.
    A meet page holds both genders, so a result is keyed by (meet, athlete).
  - **Meet page:** one `h3` per race, e.g. "Men's 8000 Meters Team Results
    (8k)" and "… Individual Results (8k)". The distance is in the
    parentheses.
    - Team table: `PL | Team | Total Time | Avg. Time | Score | 1–7`
      (team-scoring places of runners 1–7).
    - Individual table: `PL | NAME | YEAR | TEAM | Avg. Mile | TIME |
      SCORE`, sometimes with split columns. `SCORE` is the team-scoring
      place, blank for runners who don't score.
    - The header has the date and, from about 2014, the venue address.
      It's typo'd ("Delaware Valley Uniersity", "Dolyestown"), and the
      2010 meet has no venue at all. So the course map (XC-1.5) has to be
      keyed by meet id with the venue as a hint, not by venue text.
    - Team names: match `Stevens` exactly ("Wis.-Stevens Point" is at
      NCAAs; one old meet is "Steven's Tech Season Opener").
    - At NCAAs a Stevens individual qualifier has no team row.
  - **Team pages:** the XC page's year dropdown mixes track and XC seasons.
    - XC rosters exist for 2012–2026 (none for 2020; 2012 has 2 names).
    - The page's meet list isn't per year: it shows the latest meets of
      both sports. Meets have to be found through athlete pages, as for
      track today.
    - Results go back further than the rosters: a 2012 track athlete has
      XC results from 2010.
  - **Ids:** the XC rosters list 226 ids. 191 are already on the site
    (track and XC on one id, like Ben Adamo, so XC appears with no
    linking). The other 35:
    - **Split profiles** from two re-registration batches, 2018
      (`68775xx`/`68826xx`) and 2022 (`82623xx`). One of them is Mick
      Barbi: XC id `8262353`, 21 results 2022–25; track id `8327859`
      has no XC. Most of the 2018 batch are **empty placeholders** with no
      results at all.
    - **Real XC-only runners**, e.g. Brianna Gallo (2014, 5 meets) and
      Vincent Schlenker (2018–19, 9 meets). They need adding as athletes.
    - Name matching found 13 of the splits. It needs to cope with
      "Agaliotis , Victoria" (space before the comma) and swapped names
      ("Jeremy, Simoes").
- [x] **XC-0.3** Go. Nothing harder than expected. The recon files are deleted.

New decision from recon:

- [x] **D6. Odd distances.** Decided Dec 21: keep every label exactly as TFRRS
  has it (`8.001k`, `3.2k`, …) for now, and revisit depending on how
  common the odd ones turn out to be. The data stores the raw label, so
  folding later is a change on the site side only.
  - Dec 21 follow-up: Empire 8 women's championships were 5K until 2017
    (first 6K in 2017), so a pre-2017 Empire 8 women's "6k" is wrong. Only
    2013 (meet 6145) says 6k; it's corrected in `scraper/xc_distances.csv`.
    2015 Williams (slow, hilly course) and the others stay as TFRRS has them.

## Phase 1: Scraper collects XC (data only, site unchanged)

Layout, settled while building: XC lives in **its own files**
(`xc_results.json`, `xc_meets.json`, `xc_schedule.json`), not as a third
season in `performances.json`, so the track data and every track page stay
exactly as they are until Phase 2 deliberately reads XC. XC-only athletes are
in `athletes.json` with `"xc_only": true`, and `lib/data/core.ts` leaves them
out for now.

- [x] **XC-1.1** `tfrrs.parse_history`: a table whose links are `/results/xc/`
  is XC. Its rows get season `"x"`, no event id, and the TFRRS label in
  `distance` (D6). The cache gains a `distance` column; `load.py` writes
  XC to `xc_results.json`; `seed_cache.py` rebuilds it. Checked: track
  results identical on all 21 saved pages, and a seed + load of the
  committed data reproduces it byte for byte.
- [x] **XC-1.2** Marks: XC times parse as seconds. `parse_mark` now also
  reads times past an hour ("1:02:10"), which it used to drop. There's no
  Python test suite in the repo; checked by hand on the saved pages and
  sample strings.
- [x] **XC-1.3** `roster.py` reads the current XC pages every run, and past
  XC seasons (2012–2025) are in `rosters.txt`. An XC roster only adds
  people no track roster has (`sport` = `xc`), so track athletes' class
  year and `active` can't move. XC ids with no results are left out by
  `load.py`. A new `xc_active` column makes `history.py` re-read everyone
  on the current XC page in the fall, without touching `active`.
- [x] **XC-1.4** `scraper/xc_meets.py` → `data/xc_meets.json`: per race,
  every scored team, Stevens' row (place, score, times, runners 1–7) and
  the Stevens finishers (place, time, team-scoring place). Stevens is
  matched by its team-page link. `--add-runners` finds pre-2012 runners
  from meet pages (no rosters then), so XC goes back as far as TFRRS does.
- [x] **XC-1.5** `scraper/xc_courses.csv` (meet id → course), re-applied every
  run; `xc_meets.py` lists meets without a course. **Filling it in is
  hand work for after the backfill.**
- [x] **XC-1.6** `dedupe_scan.py --xc` (see D3).
- [x] **XC-1.7** Bests: moved to the site side (Phase 2). Which labels count
  as one distance isn't settled (D6), so PBs, season bests and course
  bests are computed from `xc_results.json` there rather than stored.
- [x] **XC-1.8** `check_data.py` and `check_refresh.py` cover XC: sanity
  (a known athlete, a meet, a readable distance, 2:20–10:00 per km), the
  track drop rules applied to XC on their own, warnings for unfetched
  meets and unknown runners, and XC in the run summary. `update-data.yml`
  runs `xc_meets.py`; `npm run data` too.
- [x] **XC-1.9** First full XC scrape (Dec 21), through a temporary
  `xc-backfill.yml` on the branch (deleted after; history has it). It
  found:
  - **2,339 results** for 196 runners at 112 meets, fall 2009 to 2026,
    every one with a place, plus team scores for 233 races (Stevens has a
    team score in 210).
  - **Coverage:** 2009 has 2 meets, 2010 has 1, 2011 has none, then 6–11
    a fall from 2012 (none in 2020). Re-reading every athlete page found
    nothing more, and pre-2012 meet pages turned up only one runner not
    already on the site, so this looks like what TFRRS has. Older XC can
    only come from another source.
  - **Labels** as TFRRS writes them (D6): 8k 1,015, 6k 749, 5k 304, 4k 68,
    3k 44, 3.2k 42, 3.04mile 29, 3mile 22, 4mile 17, 4.5k 15, 7.8k 14,
    8.001k 12, 4.1k 8.
  - **16 XC-only athletes**, and **12 track/XC pairs** appended to
    `athlete_aliases.csv` commented out for you to confirm, among them
    Mick Barbi, whose 21 XC results match TFRRS exactly.
  - **Fixed in review:**
    - 56 phantom TFRRS times at the 2013 Conn College meet: `load.py`
      drops impossible paces.
    - 109 XC results of 27 teammates sitting on Ashley Princiotta's shared
      id: added to `performance_owners.csv`, matched from the meet pages.
    - Incomplete teams listed without a place: the check was too strict.
  - Checked against the recon pages: Mick's 21 results, MAC 2025 (4th
    and 4th) and Metro Regionals 2026 (7th and 7th). Track data
    (`performances.json`) and every track athlete are byte-for-byte
    unchanged.
- [x] **XC-1.10** `schedule.py` also writes `data/xc_schedule.json` (9 meets
  this fall); `schedule.json` is untouched.

Left for you, not blocking Phase 2:

- [x] **XC-1.11** The 12 track/XC pairs: all confirmed by you and merged
  (a track profile always wins the fold, so no track athlete changed).
- [x] **XC-1.12** `xc_courses.csv`: drafted for all 112 meets (81 from the
  venue text, 16 marked "GUESS from the meet name", 15 left blank). The
  owner launches with the draft as is (Dec 23); checking it is a later
  owner task in `docs/TODO.md`, not a launch blocker.

## Phase 2: Site data layer understands three seasons

- [x] **XC-2.1** Audit: nothing to widen. XC lives in its own files
  (`xc_results.json`, `xc_meets.json`), so `performances.json` and every
  `"i" | "o"` type stay track-only, and no track page can pick up an XC row.
  The one track-side change is `core.ts` hiding `xc_only` athletes.
- [x] **XC-2.2** `currentSeason()` is unchanged. `isXcSeason()` (Aug 15 to
  Nov, `lib/xc.ts`) is there for the fall home page; wiring it waits for D5.
- [x] **XC-2.3** `xcChampionshipOf()` in `champMeet.ts`: "MAC XC",
  "NCAA Regional XC", "NCAA DIII XC" etc. CTC and Empire 8 XC by meet id so
  the shared track regex isn't widened. XC All-Americans (top 40 at NCAA DIII)
  and All-Region (top 35 at the regional) are computed in `lib/data/xc.ts`;
  `championships.ts` picks them up in Phase 3.
- [x] **XC-2.4** `lib/data/xc.ts` (re-exported from `lib/data`): meets with
  team scores and slugs, an athlete's results with PB / SB / course-best
  flags and team place, bests per distance with team rank, all-time lists
  per sex and distance, course records, championship finishes (individual
  and team). Pure helpers (distance names, tenths formatting, mile pace) in
  `lib/xc.ts`.
- [x] **XC-2.5** `xcYearOf()` uses `seasonYearOf`: fall 2024 → 2024-25.
- [x] **XC-2.6** Built master and this branch and compared every
  prerendered page: all 1,505 HTML files identical (only the `.ics`
  timestamp differs).

## Phase 3: Pages

- [x] **XC-3.1** **Athlete profile** (Dec 21; track-only profiles unchanged):
  - XC results in the results log as their own season, opened only when
    clicked (keeps today's sizes);
  - XC bests tiles (distance PB plus best per course run);
  - XC finishes in Championships;
  - XC All-American in honors.
  - **All-Conference** (researched Dec 21, from Stevens and Empire 8
    releases), by place at the conference meet:
    - MAC (2019–): top 30; first team 1–10, second 11–20, third 21–30
      (owner; matches every Stevens recap 2019–2026).
    - Empire 8, 2016–2018: first team 1–10, second 11–20 (stated in the
      2017 recaps; 2018 matches; 2016 per the owner).
    - Empire 8, 2013–2015: first team 1–7, second 8–14 (2009 Empire 8
      release; the 2014 and 2015 women's recaps match).
    - Empire 8, 2012: first team 1–8, second 9–16 (owner).
    - CTC (2009, 2012): treat as 1–7 / 8–14 (owner). ECAC is not a
      conference: no honors.
    - Caveat: the honor goes by place among conference runners, and TFRRS's
      place can count others (2013: Stengel, 16th on TFRRS, was second team;
      2018: Tantillo, 4th on TFRRS, was "second" in the recap). A computed
      honor needs an override file for those.
  - Packed through `athletePageData.ts`, so no duplicate data.
  - Built: XC seasons in Results ("Cross Country 2025", closed until
    clicked, a "Cross Country" filter chip; at-the-time PB/SB, pace, course,
    gap to PB); a Cross Country group in Bests (a tile per distance: PB,
    all-time place, best per course); XC races in Championships with their
    honor; XC titles and All-Americans count in the honors row; All-Region
    and All-Conference spelled out in Awards (not when the race was won);
    overrides in `data/xc_all_conference.json`. The 4 XC-only runners get
    pages and share cards. Honor text: "2025 MAC Cross Country Second Team
    All-Conference".
  - Follow-ups (owner, Dec 21): course rows show the runner's place on that
    course's Stevens list, best first, five then "+N more"; NCAA regional
    titles group as "NCAA Regional"; `scraper/xc_status.csv` fixes a
    TFRRS status (Shibles 2025 MAC: DNF, not ENR). Awards are grouped by
    kind (national titles, records, All-Americans, regional and conference
    titles, All-Region, All-Conference): a kind with one award shows it, a
    kind with more is one chip with a count that opens its list; the
    athlete's own awards always show. This changes the 26 track-only
    profiles with several awards of a kind (owner's choice).
  - Size: XC runners' pages grow 15-23% (Amy Regan 194 → 239 KB), part of
    it the closed seasons' rows; trimming those is XC-4.2's job.
- [x] **XC-3.2** **Meet page** for an XC meet (`/meet/xc-<id>-<name>`, same
  route as track; `app/meet/[slug]/XcMeet.tsx`), Dec 21:
  - per race: Stevens' place, score and average; the Stevens runners with
    place, team points (scorers 1-5) or "Displacer" (6-7), time, PB/SB;
  - the top 10 teams plus Stevens, highlighted;
  - course name, championship badge, TFRRS link, a share card;
  - a second race of the same sex and distance gets TFRRS's qualifier
    ("Men's 8K (Open)"); a corrected distance says what TFRRS listed.
  - TFRRS lists every entrant, so no-time rows are mostly DNS: only rows
    TFRRS marks "DNF" show. The scraper now keeps that word (`status`) and
    counts only real finishers.
  - All 112 meets were re-fetched (`xc_meets.py --all`, one workflow run)
    so the stored `finishers` counts and statuses are right; the race
    header shows the finisher count.
- [x] **XC-3.3** **Meets list:** XC meets in each competitive-year page,
  with Stevens' team places ("Men 4th of 15 · Women 4th of 14"), and an
  XC count on season cards. Late-August openers count for the fall season
  ahead (`xcYearOf`).
- [x] **XC-3.4** **XC records** (D1), Dec 21: `/records/xc/men|women`, a
  "Cross Country" choice in the Records season menu next to Indoor,
  Outdoor and CPR (`app/records/[view]/[gender]/XcRecords.tsx`):
  - a list per `XC_LIST_DISTANCES` distance: each runner's best on any
    course, top 10 then "Show all N runners", with the course under the
    name and the "courses differ" note; this/last-season accents;
  - course records: a card per course and distance, Stevens' top 5 there,
    most-raced courses first, 12 shown then "Show all";
  - a share card (the distance records, then the newest course records on
    courses with 10+ Stevens runners); a profile tile's "All-time" links here.
- [x] **XC-3.5** **Roster** (Dec 21): XC-only athletes appear (all 4 are
  former, so under Alumni / Everyone), known for their XC distance ("5K
  XC"); the event filter has a "Cross Country" group (8K XC, 6K XC, 5K XC:
  the list distances) that ranks by XC PB, through stand-in event ids
  (`xcEventId`, "8k" -> -8000). /roster grows 1.9 KB (under 1%).
- [x] **XC-3.6** **Events page** (Dec 21, the default): an "XC" season
  beside Indoor and Outdoor, with the list distances, and any other
  distance the team raced this season (owner), for the current team: this season's best or the PB, the PB beside a slower
  season best, the all-time list place; no qualifying standards. XC is the
  default mid-August to November (D5). `xcLeaderboard()` in
  lib/data/lists.ts. /events 358 -> 379 KB.
  - Owner, Dec 21: men's 5K joins `XC_LIST_DISTANCES` (the Stevens home
    opener, run every year), so it has an all-time list; the events page's
    "All-time" toggle is renamed "Personal bests" (people read it as an
    all-time list).
  - Roster (owner): the "last result was a PB" dot counts XC too, the
    latest race across track and XC.
- [x] **XC-3.7** **Home** (D5), Dec 21 (`lib/xcHome.ts`): the cards show
  whichever sport raced most recently (no date switch), so XC leads from
  the first fall meet until indoor starts:
  - weekend recap: Stevens' team place and score per race as the lead,
    then runners, honors (All-American, All-Region, All-Conference), PBs,
    SBs, top-10 times; standouts ranked record > title > All-American >
    top-10 > All-Region/Conference > PB (by %), and at a championship every
    finish (a lone national qualifier); Stevens Athletics recap links;
  - latest results: the two newest meets of either sport; an XC meet shows
    each race's team place and its first 5 Stevens runners in finish order,
    with the recap's chips (place, honor, all-time rank, PB and its gain)
    plus SB and CB (course best: beat their earlier times on that course,
    with the gain; a first run there isn't one); under the time, their
    course best, or the PB when this run is the course best (owner);
  - honor chips (`components/XcHonorChip.tsx`), all gold (owner: 3rd team
    is an honor too): fill for titles, All-American, All-Region and 1st
    Team All-Conf, a pale gold wash for 2nd Team, a gold outline for 3rd
    (silver/bronze already mean places);
  - the XC meet page uses the same chips, "at the time" (`xcRunsByResult`),
    under a PB / SB / CB key;
  - owner, Dec 21: track meet pages and the home feed's track rows also
    badge PB / SB as of the meet (`meetLogRows`, the results log), with the
    PB's gain and a key; on phones a result's mark stays top right with
    the chips beneath (track and XC); the records strip's season rolls
    over Aug 1 (`xcYearOf`), not Sept 1; schedule.ics carries the XC meets
    ("Stevens XC: ...") and is named "Stevens Track & Field and Cross
    Country";
  - next meet and the /meet schedule merge the XC schedule
    (`fullSchedule()`), tagged "Cross country";
  - school records strip: XC list records and top-10 times from the same
    competitive year count too (today's strip: 13 -> 22 top-10 marks); its
    link opens the XC board while XC is the newest.
- [x] **XC-3.8** **Compare** (Dec 21, functionality first): each XC
  distance is a "Cross Country" event (stand-in id, "8K XC") with the PB on
  any course, all-time list place, progression chart, and a "same course"
  list of the courses both ran at that distance (each one's best there),
  under a "courses differ" note; XC-only athletes can be picked.
  The compare data is now a file per athlete (XC-4.1). Left for the
  layout pass: the share card (/api/og/compare) is track-only, and the
  header's headline can pick a modest XC rank (#30) for a runner with no
  track top-10.
- [x] **XC-3.9** **Search** (Dec 21): XC meets ("Nov 1, 2025 · Cross
  country · <course>"), findable by venue ("holmdel", not its town) and a
  championship's short name ("mac xc 2025"); the XC-only runners, and any
  athlete with no track results, known by their most-raced distance ("5K
  XC"); a "Cross country records" page. /search-index.json 41.6 -> 45 KB
  gzipped. No course pages: a course finds the meets run on it.
- [x] **XC-3.10** ~~`/xc` landing page~~: dropped (owner, Dec 21). Everything
  it would gather already lives in the shared pages (records menu, meets
  list, home in the fall, events and roster filters), so it would be a
  subset of the site to keep in step, with nothing of its own.

## Later (owner, to come back to)

- Awards overlap: a group chip's count repeats the honors row above it
  ("8 School records" under "8 School Records"). Left as is for now.
- Weather for each race (owner's friend): DONE (Dec 21), ahead of the
  review. scraper/weather.py + venue_coords.csv -> data/weather.json, one
  line under the header of XC and outdoor track meet pages (owner's picks:
  both sports; the scheduled start where known, else a typical race window;
  a one-line summary). Backfilled by a temporary branch workflow
  (weather-backfill.yml, since removed: 323 race days, all but the two
  old meets with no venue); the weekly refresh adds
  new days. Venue coordinates drafted at town level, for the owner to skim.

## Phase 4: Performance budget

- [x] **XC-4.1** Measured (Dec 21) against the live build, raw / gzipped:
  - home 123.9 -> 123.0 KB (the next-meet card gets only meets not over
    at build, so it's a little smaller than live);
  - `/meet` 95 -> 138 KB (+25% gz), seasons +9-19%: the XC meets and the
    XC schedule rows, all visible content;
  - roster +1%, events +8% (+5% gz: the XC season's rows), search index
    +9% gz;
  - track-only athlete pages: at most +0.5%; the 5 heaviest pages +0-4%;
  - XC runners' pages: median +13%, max +66% (a 31-race runner with one
    track event), down from +17% / +85%. What's left is visible: the XC
    bests tiles (most of it, ~4 KB of HTML a tile), Championships, Awards
    and the closed seasons' header rows. The tiles are for the layout
    pass.
  - Compare: was one 72 KB-gzipped file of every athlete (106 KB with
    XC); now a file per athlete (/compare-data/<id>, 0.4 KB gz on
    average, 1.3 KB at most), fetched for the two picked.
- [x] **XC-4.2** On demand: the profile's XC log and tiles are packed
  (`packXc` in lib/athletePageData.ts: meets and courses once, races and
  tiles as short arrays; 60% smaller, checked to unpack identically for
  all 204 runners), closed XC seasons are drawn when opened (as track),
  and Compare fetches per athlete.

## Phase 5: Verification

- [x] **XC-5.1** `tsc`, lint, build and `check_data.py` clean (Dec 21; one
  check_data warning: a 2021 DNS runner with no profile, nothing missing).
- [x] **XC-5.2** axe sweep (light/dark × desktop/phone), with the XC pages
  added to its list.
- [x] **XC-5.3** Spot-check 10 XC results against TFRRS by hand from the
  recon pages: place, time, team score, course.
- [x] **XC-5.4** Track regression: the Phase 2.6 scripts once more, against
  live.
- [x] **XC-5.5** One "Update data" dry run on the branch to prove the weekly
  refresh handles XC end to end (scrape → check → build).

Results (Dec 21):
- 5.2: 12 pages (home, Meets, an XC and an outdoor meet, a season, two XC
  runners, XC records m/f, Events, Roster, Compare) x light/dark x
  desktop/phone, clean after three fixes (weather note link underlined;
  XC records' course/year text muted instead of subtle on current-season
  rows; the search button's name includes its shortcut, a live issue too).
- 5.3: 10 random runners, 2012-2023, against the TFRRS meet pages: place,
  time, team-scoring place, and both races' team place and score all
  match; courses agree with TFRRS's venue text.
- 5.4: track-only pages vs live: same 332, the 26 approved Awards diffs.
- 5.5: a temporary copy of update-data.yml ran every step on the branch
  (roster, histories, load, relays, XC meets, schedule, weather, safety
  check, build), all green, and would have committed nothing: a fresh
  scrape reproduces the branch's data exactly. Removed afterwards.

## Phase 6: Ship

- [x] **XC-6.1** Docs (Dec 23): README (features, every screenshot re-shot
  from the current build, and a sheet of all the share cards), CLAUDE.md
  (the XC files, the one-look rule below, where things stand),
  `scraper/README.md` and `data/README.md` (XC files and fix CSVs, already
  written as each piece landed), `docs/BRAND_ASSETS.md` (every share card).
- [x] **XC-6.3** Owner review (Dec 23): track and cross country share one
  look, so the XC-only visuals became shared ones: one result row on both
  meet pages (two event columns on a wide screen for track), one Latest
  meet card, Championships as a card per meet, and every share card naming
  the right sport (Compare redrawn for up to three athletes, the XC meet
  card linked and showing honors).
- [ ] **XC-6.2** One push to master. The next weekly refresh picks up XC from
  then on.

## Not in this project

- XC relays and splits (TFRRS rarely has them).
- Pre-TFRRS XC history beyond what the archives already cover.
- Team-score history before TFRRS.
