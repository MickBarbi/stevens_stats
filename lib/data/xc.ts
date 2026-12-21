// Cross country: results, meets with team scores, bests, all-time lists and
// championship finishes. Part of lib/data: read at build time, server only
// (see index.ts).
//
// XC has its own files (data/xc_results.json, xc_meets.json; scraper/README.md
// "Cross country"), so nothing here touches the track data and no track page
// changes by this module existing. A distance is the TFRRS label as written
// ("8k", "8.001k"; lib/xc.ts). Bests are worked out here rather than stored:
//   - personal best: an athlete's fastest at a distance, ever;
//   - season best: fastest at a distance in a competitive year (fall 2024
//     counts for 2025, like the indoor and outdoor seasons after it);
//   - course best: fastest at a distance on one course (xc_courses.csv).
// Ties go to the earlier race.

import rawAthletesJson from "@/data/athletes.json";
import xcMeetsJson from "@/data/xc_meets.json";
import xcResultsJson from "@/data/xc_results.json";
import { type ChampMeet, xcChampionshipOf } from "../champMeet";
import { seasonYearOf } from "../season";
import { byXcDistance, hasXcList } from "../xc";
import type { Athlete } from "./core";

// ---- Raw files ----------------------------------------------------------------
export type XcResult = {
  result_id: number;
  athlete_id: number;
  meet_id: number;
  distance: string; // TFRRS label ("8k", "6k", "8.001k", "3.04mile"), or its xc_distances.csv fix
  mark: number; // seconds
  date: string; // YYYY-MM-DD
  place: number | null; // overall place in the race
};

export type XcTeamRow = { place: number | null; team: string; score: number | null; stevens: boolean };

export type XcRunner = {
  athlete_id: number | null; // owner fixes and aliases applied (scraper/xc_meets.py)
  tfrrs_id: number | null;
  name: string; // as printed on the meet page
  place: number | null; // null: DNF
  time: number | null;
  team_place: number | null; // place among scoring teams' runners (TFRRS "SCORE")
  year: string | null;
  status?: string | null; // "DNF"/"DNS"/"ENR"/"SCR" when time is null: TFRRS's, or scraper/xc_status.csv's fix
  tfrrs_status?: string | null; // TFRRS's own, only where xc_status.csv corrected it
};

export type XcRace = {
  title: string;
  sex: "m" | "f";
  distance: string | null;
  tfrrs_distance?: string; // TFRRS's own label, only where xc_distances.csv corrected it
  teams: XcTeamRow[]; // every scored team, in order; incomplete teams have no place
  stevens: {
    place: number | null;
    score: number | null;
    total_time: string | null;
    avg_time: string | null;
    scorers: (number | null)[]; // team-scoring places of runners 1-7
  } | null;
  finishers: number;
  runners: XcRunner[];
};

type XcMeetRaw = {
  meet: string;
  date: string;
  venue: string | null;
  course: string | null;
  races: XcRace[];
};

export const xcResults = xcResultsJson as unknown as XcResult[];
const meetsRaw = xcMeetsJson as unknown as Record<string, XcMeetRaw>;

// Every athlete, the cross-country-only ones included (lib/data/core.ts
// leaves those out of `athletes` until the XC pages exist).
const allAthletes = (rawAthletesJson as unknown as Athlete[]).map((a) => ({
  ...a,
  sex: a.sex ? a.sex.toLowerCase() : null,
}));
const athleteById = new Map(allAthletes.map((a) => [a.athlete_id, a]));
export const xcAthlete = (id: number): Athlete | null => athleteById.get(id) ?? null;
export const xcOnlyAthletes = (): Athlete[] => allAthletes.filter((a) => a.xc_only);
const displayName = (a: Athlete) => `${a.nickname || a.first_name} ${a.last_name}`;

// ---- Meets --------------------------------------------------------------------
export type XcMeet = {
  meet_id: number;
  slug: string; // "xc-26485-2025-middle-atlantic-conference-..." (XC and track meet ids overlap)
  name: string;
  date: string;
  year: number; // competitive year (fall 2025 -> 2026)
  venue: string | null; // TFRRS's text
  course: string | null; // scraper/xc_courses.csv
  championship: ChampMeet | null;
  tfrrs_url: string;
  races: XcRace[];
};

export const xcMeetSlug = (meetId: number, name: string): string =>
  `xc-${meetId}-${name
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")}`;

/** Competitive year of an XC race: fall counts for the next year, like
 *  lib/season.ts, but from August (late-August openers belong to the fall
 *  season ahead, not the spring that just ended). */
export const xcYearOf = (date: string): number => {
  const d = new Date(`${date}T12:00:00`);
  return d.getMonth() >= 7 ? d.getFullYear() + 1 : seasonYearOf(d);
};

let _meets: XcMeet[] | null = null;

/** Every XC meet Stevens ran, newest first. */
export const xcMeets = (): XcMeet[] => {
  if (_meets) return _meets;
  _meets = Object.entries(meetsRaw)
    .map(([id, m]) => {
      const meet_id = Number(id);
      return {
        meet_id,
        slug: xcMeetSlug(meet_id, m.meet),
        name: m.meet,
        date: m.date,
        year: xcYearOf(m.date),
        venue: m.venue,
        course: m.course,
        championship: xcChampionshipOf(m.meet, meet_id),
        tfrrs_url: `https://www.tfrrs.org/results/xc/${meet_id}/`,
        races: m.races,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || b.meet_id - a.meet_id);
  return _meets;
};

const meetById = (): Map<number, XcMeet> => new Map(xcMeets().map((m) => [m.meet_id, m]));
let _meetById: Map<number, XcMeet> | null = null;
export const xcMeet = (id: number): XcMeet | null =>
  (_meetById ??= meetById()).get(id) ?? null;
export const xcMeetBySlug = (slug: string): XcMeet | null =>
  xcMeets().find((m) => m.slug === slug) ?? null;

// ---- Results with their bests --------------------------------------------------
export type XcResultRow = XcResult & {
  year: number;
  meet_name: string;
  meet_slug: string | null;
  course: string | null;
  championship: ChampMeet | null;
  team_place: number | null; // from the meet page; null when not scoring / no page
  is_pb: boolean;
  is_sb: boolean;
  is_course_best: boolean;
};

const faster = (a: XcResult, b: XcResult) => a.mark - b.mark || a.date.localeCompare(b.date);

let _rows: XcResultRow[] | null = null;

/** Every XC result, with its meet, team-scoring place and best flags. */
export const xcResultRows = (): XcResultRow[] => {
  if (_rows) return _rows;
  const best = new Map<string, XcResult>();
  const keep = (k: string, r: XcResult) => {
    const cur = best.get(k);
    if (!cur || faster(r, cur) < 0) best.set(k, r);
  };
  for (const r of xcResults) {
    const m = xcMeet(r.meet_id);
    keep(`pb|${r.athlete_id}|${r.distance}`, r);
    keep(`sb|${r.athlete_id}|${r.distance}|${xcYearOf(r.date)}`, r);
    if (m?.course) keep(`cb|${r.athlete_id}|${r.distance}|${m.course}`, r);
  }
  _rows = xcResults.map((r) => {
    const m = xcMeet(r.meet_id);
    const year = xcYearOf(r.date);
    const runner = m?.races
      .flatMap((race) => race.runners)
      .find((u) => u.athlete_id === r.athlete_id && u.time != null && Math.abs(u.time - r.mark) < 0.05);
    return {
      ...r,
      year,
      meet_name: m?.name ?? `Meet ${r.meet_id}`,
      meet_slug: m?.slug ?? null,
      course: m?.course ?? null,
      championship: m?.championship ?? null,
      team_place: runner?.team_place ?? null,
      is_pb: best.get(`pb|${r.athlete_id}|${r.distance}`) === r,
      is_sb: best.get(`sb|${r.athlete_id}|${r.distance}|${year}`) === r,
      is_course_best: m?.course != null && best.get(`cb|${r.athlete_id}|${r.distance}|${m.course}`) === r,
    };
  });
  return _rows;
};

/** One athlete's XC results, newest first. */
export const xcResultsForAthlete = (id: number): XcResultRow[] =>
  xcResultRows()
    .filter((r) => r.athlete_id === id)
    .sort((a, b) => b.date.localeCompare(a.date) || a.meet_id - b.meet_id);

export type XcBest = {
  distance: string;
  result: XcResultRow; // the PB
  races: number; // races at that distance
  team_rank: number | null; // place on the all-time list, if the distance has one (XC_LIST_DISTANCES)
};

/** An athlete's personal best at each distance, longest distance first. */
export const xcBestsForAthlete = (id: number): XcBest[] => {
  const rows = xcResultsForAthlete(id);
  const a = xcAthlete(id);
  return rows
    .filter((r) => r.is_pb)
    .map((r) => ({
      distance: r.distance,
      result: r,
      races: rows.filter((x) => x.distance === r.distance).length,
      team_rank: a?.sex && hasXcList(a.sex, r.distance)
        ? (xcAllTime(a.sex, r.distance).find((e) => e.athlete_id === id)?.rank ?? null)
        : null,
    }))
    .sort((x, y) => byXcDistance(x.distance, y.distance));
};

// ---- All-time lists ----------------------------------------------------------------
export type XcListEntry = {
  rank: number; // ties share a rank
  athlete_id: number;
  name: string;
  result: XcResultRow;
};

const rankEntries = (rows: XcResultRow[]): XcListEntry[] => {
  const out: XcListEntry[] = [];
  rows.forEach((r, i) => {
    const prev = out[i - 1];
    const a = xcAthlete(r.athlete_id);
    out.push({
      rank: prev && prev.result.mark === r.mark ? prev.rank : i + 1,
      athlete_id: r.athlete_id,
      name: a ? displayName(a) : String(r.athlete_id),
      result: r,
    });
  });
  return out;
};

const listCache = new Map<string, XcListEntry[]>();

/** Team all-time list for one distance and gender: each runner's best, fastest
 *  first. Every course counts: courses differ, so this is a list of times,
 *  not a ranking of runs (course records are xcCourseRecords). */
export const xcAllTime = (sex: string, distance: string): XcListEntry[] => {
  const key = `${sex}|${distance}`;
  const hit = listCache.get(key);
  if (hit) return hit;
  const list = rankEntries(
    xcResultRows()
      .filter((r) => r.is_pb && r.distance === distance && xcAthlete(r.athlete_id)?.sex === sex)
      .sort(faster)
  );
  listCache.set(key, list);
  return list;
};

/** Distances run by each gender, most-raced first, with the race count. */
export const xcDistances = (): { sex: string; distance: string; results: number }[] => {
  const n = new Map<string, number>();
  for (const r of xcResults) {
    const sex = xcAthlete(r.athlete_id)?.sex;
    if (sex) n.set(`${sex}|${r.distance}`, (n.get(`${sex}|${r.distance}`) ?? 0) + 1);
  }
  return [...n.entries()]
    .map(([k, results]) => {
      const [sex, distance] = k.split("|");
      return { sex, distance, results };
    })
    .sort((a, b) => a.sex.localeCompare(b.sex) || b.results - a.results);
};

export type XcCourseRecord = {
  course: string;
  sex: string;
  distance: string;
  entries: XcListEntry[]; // each runner's best there, fastest first
};

/** Stevens' fastest runners on each course, per distance and gender. Only
 *  meets with a course in xc_courses.csv count. */
export const xcCourseRecords = (): XcCourseRecord[] => {
  const groups = new Map<string, XcResultRow[]>();
  for (const r of xcResultRows()) {
    const sex = xcAthlete(r.athlete_id)?.sex;
    if (!r.is_course_best || !r.course || !sex) continue;
    const k = `${r.course}|${sex}|${r.distance}`;
    groups.set(k, [...(groups.get(k) ?? []), r]);
  }
  return [...groups.entries()]
    .map(([k, rows]) => {
      const [course, sex, distance] = k.split("|");
      return { course, sex, distance, entries: rankEntries(rows.sort(faster)) };
    })
    .sort((a, b) => a.course.localeCompare(b.course) || a.sex.localeCompare(b.sex) ||
      byXcDistance(a.distance, b.distance));
};

// ---- Championships -----------------------------------------------------------------
export type XcChampFinish = {
  result: XcResultRow;
  meet: ChampMeet;
  title: boolean; // won the race
  all_american: boolean; // top 40 at the NCAA DIII championship
  all_region: boolean; // top 35 at an NCAA regional
};

// NCAA DIII cross country: the top 40 finishers are All-Americans and the top
// 35 at each regional are All-Region.
const XC_AA_PLACES = 40;
const XC_ALL_REGION_PLACES = 35;

/** An athlete's championship races, newest first. */
export const xcChampFinishesFor = (id: number): XcChampFinish[] =>
  xcResultsForAthlete(id)
    .filter((r) => r.championship && r.place != null)
    .map((r) => {
      const meet = r.championship as ChampMeet;
      const place = r.place as number;
      return {
        result: r,
        meet,
        title: place === 1,
        all_american: meet.level === "national" && place <= XC_AA_PLACES,
        all_region: meet.label === "NCAA Regional XC" && place <= XC_ALL_REGION_PLACES,
      };
    });

export type XcTeamFinish = {
  meet: XcMeet;
  race: XcRace;
  place: number;
  score: number | null;
  teams: number; // scored teams in the race
};

/** Stevens' team places at championships, newest first. */
export const xcTeamChampFinishes = (): XcTeamFinish[] =>
  xcMeets()
    .filter((m) => m.championship)
    .flatMap((m) =>
      m.races
        .filter((r) => r.stevens?.place != null)
        .map((race) => ({
          meet: m,
          race,
          place: race.stevens?.place as number,
          score: race.stevens?.score ?? null,
          teams: race.teams.filter((t) => t.place != null).length,
        }))
    );

// ---- Athlete profile ---------------------------------------------------------------
// The profile's cross country: a results log by season and a bests tile per
// distance. Like the track log (resultsLog.ts), badges are "at the time": a
// PB beat every earlier time at that distance (a first race at a distance is
// one), "current" if it's still the best, "past" if later beaten.

type BestState = "current" | "past" | null;
const tenths = (x: number) => Math.round(x * 10) / 10;

export type XcLogRow = {
  result_id: number;
  meet_id: number;
  meet_name: string;
  meet_slug: string | null;
  champ: string | null; // "MAC XC" at a championship
  date: string;
  distance: string;
  course: string | null;
  mark: number;
  place: number | null;
  pb: BestState;
  pb_delta: number | null; // improvement on the previous best (null for a first race)
  sb: BestState; // shown as the track log shows it (not on a current PB)
  off_pb: number | null; // how far short of the current PB
};

export type XcLogSeason = {
  key: string; // "2026-x": competitive year, like the track log's "2026-i"
  label: string; // "Cross Country 2025"
  rows: XcLogRow[]; // newest first
  pb_count: number;
};

/** An athlete's XC races by season, newest first. */
export const xcLogForAthlete = (id: number): XcLogSeason[] => {
  const asc = [...xcResultsForAthlete(id)].reverse();
  const best = new Map<string, number>(); // distance -> best so far
  const seasonBest = new Map<string, number>(); // distance|year -> best so far
  const pbMark = new Map(asc.filter((r) => r.is_pb).map((r) => [r.distance, r.mark]));
  const seasons = new Map<number, XcLogSeason>();
  for (const r of asc) {
    const prev = best.get(r.distance);
    const sk = `${r.distance}|${r.year}`;
    const prevS = seasonBest.get(sk);
    const isPb = prev == null || r.mark < prev;
    const isSb = prevS == null || r.mark < prevS;
    if (isPb) best.set(r.distance, r.mark);
    if (isSb) seasonBest.set(sk, r.mark);
    const pb: BestState = isPb ? (r.is_pb ? "current" : "past") : null;
    const sb: BestState =
      pb === "current" ? null : pb === "past" ? (r.is_sb ? "current" : null) : isSb ? (r.is_sb ? "current" : "past") : null;
    const pbNow = pbMark.get(r.distance)!;
    let s = seasons.get(r.year);
    if (!s) seasons.set(r.year, (s = { key: `${r.year}-x`, label: `Cross Country ${r.year - 1}`, rows: [], pb_count: 0 }));
    s.rows.unshift({
      result_id: r.result_id,
      meet_id: r.meet_id,
      meet_name: r.meet_name,
      meet_slug: r.meet_slug,
      champ: r.championship?.label ?? null,
      date: r.date,
      distance: r.distance,
      course: r.course,
      mark: r.mark,
      place: r.place,
      pb,
      pb_delta: isPb && prev != null ? tenths(prev - r.mark) : null,
      sb,
      off_pb: r.is_pb ? null : tenths(r.mark - pbNow),
    });
    if (pb) s.pb_count += 1;
  }
  return [...seasons.values()].sort((a, b) => b.key.localeCompare(a.key));
};

export type XcBestTile = {
  distance: string;
  mark: number; // the PB
  meet_id: number;
  date: string;
  rank: number | null; // all-time list place (XC_LIST_DISTANCES only)
  races: number;
  spark: number[]; // each new best, oldest first (the tile's trend line)
  /** best per course, with its place among Stevens runners there at this
   *  distance (xcCourseRecords): best place first, then fastest */
  courses: { course: string; mark: number; meet_id: number; rank: number }[];
};

let _courseRank: Map<string, number> | null = null;
/** "athlete|course|distance" -> place on that course's Stevens list. */
const courseRank = (): Map<string, number> => {
  if (_courseRank) return _courseRank;
  _courseRank = new Map();
  for (const c of xcCourseRecords())
    for (const e of c.entries) _courseRank.set(`${e.athlete_id}|${c.course}|${c.distance}`, e.rank);
  return _courseRank;
};

/** A tile per distance for the profile's Bests: the PB, its all-time place,
 *  and the best time on each course run at that distance. */
export const xcBestTilesForAthlete = (id: number): XcBestTile[] => {
  const rows = xcResultsForAthlete(id);
  return xcBestsForAthlete(id).map((b) => {
    const at = rows.filter((r) => r.distance === b.distance);
    const spark: number[] = [];
    for (const r of [...at].reverse()) if (!spark.length || r.mark < spark[spark.length - 1]) spark.push(r.mark);
    return {
      distance: b.distance,
      mark: b.result.mark,
      meet_id: b.result.meet_id,
      date: b.result.date,
      rank: b.team_rank,
      races: b.races,
      spark,
      courses: at
        .filter((r) => r.is_course_best && r.course)
        .map((r) => ({
          course: r.course!,
          mark: r.mark,
          meet_id: r.meet_id,
          rank: courseRank().get(`${id}|${r.course}|${r.distance}`) ?? 0,
        }))
        .sort((x, y) => x.rank - y.rank || x.mark - y.mark),
    };
  });
};
