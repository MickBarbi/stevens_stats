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

## Decisions for you (answer before Phase 3)

- [?] **D1. All-time lists.** XC courses differ, so an 8K at one course isn't
  an 8K at another. Options:
  - (a) Per-course records only.
  - (b) A per-distance list (men 8K, women 6K) with a "courses differ" note.
  - (c) Both.
  - *Recommend (c):* the distance list is what people look for first, and
    course records give the fair comparison.
- [?] **D2. Where XC lives in the nav.** Options:
  - a third season everywhere (filters gain "XC" next to Indoor/Outdoor);
  - a separate `/xc` section;
  - *recommend* both: XC as a season in the existing pages, plus an `/xc`
    landing page (latest meet, team scores, distance lists).
- [?] **D3. Linking split profiles.** When we find a track id and an XC id
  that are the same person, every pair is added to
  `athlete_aliases.csv` by hand-reviewed list, **not** automatically. Same
  rule as today's dedupe scan. OK?
- [?] **D4. How far back.** TFRRS XC for Stevens likely goes back about as far
  as track (around 2005). Take everything TFRRS has? *Recommend yes.*
- [?] **D5. Home page in the fall.** During XC season (Sept–Nov), should the
  home page lead with XC (latest meet, team score, standouts) the way it
  leads with track in spring? *Recommend yes.*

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

New decision from recon (add to the list above when we get there):

- [?] **D6. Odd distances.** TFRRS labels some races `8.001k`, `3.2k`, `4k`.
  Fold measured oddities into the nearest standard distance (8.001k → 8k)
  and keep genuinely short races (3.2k, 4k) as their own distances, or keep
  every label as TFRRS has it?

## Phase 1: Scraper collects XC (data only, site unchanged)

- [ ] **XC-1.1** `tfrrs.py`:
  - an XC result is one with a `/results/xc/` link. Give it season `"x"`
    and map its bare distance (`5k`, `8k`, …; D6 for the odd ones) to new
    event ids from 40, with `event_season: "XC"`.
- [ ] **XC-1.2** Marks: XC times parse like track times (already handled).
  Add unit tests for "25:41.3", "1:02:10" and DNF.
- [ ] **XC-1.3** `roster.py`: also read the XC rosters (config_hnd per XC
  season, 2012–2026) so XC-only athletes get ids, names, sex and class.
  Skip ids whose page has no results (the empty 2018 placeholders).
- [ ] **XC-1.4** New `scraper/xc_meets.py`, the XC counterpart of `relays.py`
  and cached per meet the same way. For each XC meet Stevens ran, read:
  - meet name and date;
  - the course/venue (if TFRRS has it);
  - the team scores table: every team's place and score, Stevens'
    scoring five and displacers;
  - the race distance per gender.

  Writes `data/xc_meets.json`.
- [ ] **XC-1.5** Course names: venue text is typo'd and missing on old meets.
  Add a hand-kept `scraper/xc_courses.csv` (meet id → canonical course
  name), like `meet_seasons.csv`. `xc_meets.py` lists any unmapped meet with
  its venue text as a hint.
- [ ] **XC-1.6** `dedupe_scan.py`: add a track-id ↔ XC-id pass. Same name, same
  sex, overlapping years, one side XC-only. It writes candidates under
  `# REVIEW` in `athlete_aliases.csv` for you to confirm (D3).
- [ ] **XC-1.7** Bests flags in `load.py`:
  - PB, SB and collegiate best per **distance** for XC (`is_*_best` as
    today);
  - course bests computed on the site side from `xc_meets.json` + courses,
    not stored.
- [ ] **XC-1.8** Safety nets:
  - `check_refresh.py`: XC counts mustn't drop sharply.
  - `check_data.py`: every XC result's meet is in `xc_meets.json`, every
    course maps, aliases still resolve.
- [ ] **XC-1.9** First full XC scrape via the Action on the side branch.
  Commit the data there only, then review:
  - row counts;
  - Mick's merged profile;
  - a handful of known results.
- [ ] **XC-1.10** `schedule.py`: add the stevensducks.com cross-country
  schedule (reachable from here) so the fall schedule fills in.

## Phase 2: Site data layer understands three seasons

- [ ] **XC-2.1** Audit and widen every `"i" | "o"` assumption (`core.ts`,
  `meets.ts`, `relays.ts`, `topTen.ts`, `resultsLog.ts`, the 8 files that
  test `season === …`). Use a `Season` type with `"x"`, and give
  `seasonName()` an "XC" label.
  - **Rule:** track pages keep behaving exactly as now. XC rows are
    filtered out wherever a page is track-only (Top 10, Events
    qualifiers, relays).
- [ ] **XC-2.2** `currentSeason()`: Sept–Nov returns XC. Check every caller
  (2 today).
- [ ] **XC-2.3** `champMeet.ts`: XC championships (MAC XC, NCAA Regionals /
  Mideast or Atlantic, NCAA DIII XC), labelled "MAC XC" etc. Teach
  `lib/championships.ts` XC All-Americans (NCAA DIII XC top 40).
- [ ] **XC-2.4** `lib/data/xc.ts`:
  - meets with team scores;
  - course list and course bests;
  - distance lists (D1);
  - helpers the pages share.
- [ ] **XC-2.5** Competitive-year grouping: fall XC belongs to the same year
  as the following indoor/outdoor (fall 2024 → 2024-25). Matches the
  meets-by-season pages.
- [ ] **XC-2.6** Run the existing scripts (`fn.js`, `ev2.js`, `prof.js`,
  `three_*.js`) against live. Every track page must be **identical** before
  any XC UI goes in.

## Phase 3: Pages (after D1, D2, D5)

- [ ] **XC-3.1** **Athlete profile:**
  - XC results in the results log as their own season, opened only when
    clicked (keeps today's sizes);
  - XC bests tiles (distance PB plus best per course run);
  - XC finishes in Championships;
  - XC All-American in honors.
  - Packed through `athletePageData.ts`, so no duplicate data.
- [ ] **XC-3.2** **Meet page** for an XC meet:
  - the team scores table (Stevens highlighted, scoring five and
    displacers);
  - individual results with team-scoring places;
  - course name.
- [ ] **XC-3.3** **Meets list:** XC meets in each competitive-year page
  (already grouped by year), plus an XC count on season cards.
- [ ] **XC-3.4** **XC records** (D1): distance all-time lists and course
  records, in the Records area next to Top 10 and CPR.
- [ ] **XC-3.5** **Roster:** XC-only athletes appear, with an "XC" event
  group in the filter.
- [ ] **XC-3.6** **Events page:** decide whether XC distances appear (they have
  no qualifying standards). *Default:* yes, under an "XC" season filter,
  no qualifier colouring.
- [ ] **XC-3.7** **Home** (D5): fall recap with team place/score as the lead
  stat.
- [ ] **XC-3.8** **Compare:** XC distances compared only when both athletes
  ran the same course, or by distance with a note.
- [ ] **XC-3.9** **Search** index: XC meets and courses.
- [ ] **XC-3.10** `/xc` landing page (D2), if chosen.

## Phase 4: Performance budget

- [ ] **XC-4.1** Measure HTML size before and after for:
  - home, `/meet`, a season page;
  - the 5 heaviest athletes;
  - roster and events.
  - **Budget:** no track-only page grows more than 5%. Athlete pages for
    XC runners grow only by what's visible when the page opens.
- [ ] **XC-4.2** Anything heavy loads on demand, like the alumni roster and
  the archives index.

## Phase 5: Verification

- [ ] **XC-5.1** `tsc`, lint, build and `check_data.py` clean.
- [ ] **XC-5.2** axe sweep (light/dark × desktop/phone), with the XC pages
  added to its list.
- [ ] **XC-5.3** Spot-check 10 XC results against TFRRS by hand from the
  recon pages: place, time, team score, course.
- [ ] **XC-5.4** Track regression: the Phase 2.6 scripts once more, against
  live.
- [ ] **XC-5.5** One "Update data" dry run on the branch to prove the weekly
  refresh handles XC end to end (scrape → check → build).

## Phase 6: Ship

- [ ] **XC-6.1** Docs:
  - README features, screenshots (an XC meet page) and the Open ideas list;
  - `scraper/README.md` (new files and the courses CSV);
  - `data/README.md`;
  - CLAUDE.md.
- [ ] **XC-6.2** One push to master. The next weekly refresh picks up XC from
  then on.

## Not in this project

- XC relays and splits (TFRRS rarely has them).
- Pre-TFRRS XC history beyond what the archives already cover.
- Team-score history before TFRRS.
