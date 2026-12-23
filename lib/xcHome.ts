// The home page in the fall (XC_PLAN D5, XC-3.7): the weekend recap and the
// latest-results groups for cross country meets. The home cards show
// whichever sport raced most recently, so XC leads from the first fall meet
// until indoor track starts, with no date switch to keep in step.
// Server only (reads lib/data and the honors in lib/championships).

import { honorsFor } from "./championships";
import {
  allMeets,
  linkedXcSchedule,
  shiftDay,
  xcAllTime,
  xcAthlete,
  xcLogForAthlete,
  xcMeets,
  xcResultsForAthlete,
  type XcLogRow,
  type XcMeet,
} from "./data";
import { type ScheduleRecap } from "./schedule";
import { XC_LIST_DISTANCES, formatXcTime, hasXcList, xcDistanceName, xcMeetUrl, xcRaceName } from "./xc";
import { profileName } from "./athlete";

/** true when the newest meet is a cross country one. */
export const xcIsLatest = (): boolean => {
  const xc = xcMeets()[0]?.date;
  const track = allMeets()[0]?.date;
  return !!xc && (!track || xc >= track);
};

const nameOf = (id: number) => {
  const a = xcAthlete(id);
  return a ? profileName(a) : String(id);
};

/** A result's place on its all-time list (list distances only), today. */
const listRank = (athleteId: number, resultId: number, distance: string): number | null => {
  const sex = xcAthlete(athleteId)?.sex;
  if (!sex || !hasXcList(sex, distance)) return null;
  const e = xcAllTime(sex, distance).find((x) => x.result.result_id === resultId);
  return e && e.rank <= 10 ? e.rank : null;
};

/** "MAC Champion", "All-American", "First Team All-Conference": what a
 *  championship race earned (lib/championships.ts works the honors out). */
const honorAt = (athleteId: number, meetId: number, place: number | null): string | null => {
  const f = honorsFor(athleteId).finishes.find((x) => x.key === `xc|${meetId}`);
  if (!f) return null;
  if (place === 1) return `${f.meet.label} Champion`;
  return f.xc?.honor ?? null;
};

/** One Stevens runner's race, with its "at the time" PB/SB from the log. */
export type XcRun = XcLogRow & {
  athlete_id: number;
  name: string;
  rank: number | null;
  honor: string | null;
  cb: boolean; // beat the runner's earlier times on this course at this distance
  cb_delta: number | null; // by how much
  cb_prev: number | null; // their best on this course at this distance before this race
};

/** Course best at the time (a first run on a course isn't one: the PB badge
 *  already marks a first race), and the best there before this race. */
const courseBest = (id: number, r: XcLogRow): { cb: boolean; cb_delta: number | null; cb_prev: number | null } => {
  if (!r.course) return { cb: false, cb_delta: null, cb_prev: null };
  const there = xcResultsForAthlete(id).filter((x) => x.course === r.course && x.distance === r.distance);
  const before = there.filter((x) => x.date < r.date).map((x) => x.mark);
  const prev = before.length > 0 ? Math.min(...before) : null;
  return {
    cb: prev != null && r.mark < prev,
    cb_delta: prev != null && r.mark < prev ? Math.round((prev - r.mark) * 10) / 10 : null,
    cb_prev: prev,
  };
};

const runsAt = (meets: XcMeet[]): XcRun[] => {
  const ids = new Set(meets.map((m) => m.meet_id));
  const athletes = new Set(
    meets.flatMap((m) => m.races.flatMap((r) => r.runners.map((u) => u.athlete_id))).filter((x) => x != null)
  ) as Set<number>;
  const out: XcRun[] = [];
  for (const id of athletes)
    for (const s of xcLogForAthlete(id))
      for (const r of s.rows)
        if (ids.has(r.meet_id))
          out.push({
            ...r,
            athlete_id: id,
            name: nameOf(id),
            rank: listRank(id, r.result_id, r.distance),
            honor: r.champ ? honorAt(id, r.meet_id, r.place) : null,
            ...courseBest(id, r),
          });
  return out;
};

/** A meet's Stevens runs by result id, with the same "at the time" PB, SB,
 *  CB, honor and all-time rank as the home page (the XC meet page). */
export const xcRunsByResult = (meet: XcMeet): Map<number, XcRun> =>
  new Map(runsAt([meet]).map((r) => [r.result_id, r]));

// ---- Weekend recap -------------------------------------------------------------

export type XcRecapRace = {
  meet_slug: string;
  name: string; // "Men's 8K"
  place: number;
  teams: number;
  score: number | null;
};

export type XcRecapStandout = {
  athlete_id: number;
  name: string;
  distance: string;
  mark: number;
  link: string; // TFRRS results
  place: number | null;
  kind: "sr" | "title" | "honor" | "top10" | "pb" | "champ"; // champ: ran a championship
  title: string | null; // "MAC Champion", "All-American", ...
  rank: number | null;
  pb_delta: number | null;
};

export type XcWeekendRecap = {
  start: string;
  end: string;
  meets: { name: string; slug: string }[];
  recaps: ScheduleRecap[];
  races: XcRecapRace[]; // Stevens' team places, the lead
  runners: number;
  pbs: number;
  sbs: number;
  records: number;
  top10: number;
  honors: number;
  standouts: XcRecapStandout[];
};

// All-American above a top-10 mark; All-Region and All-Conference below it,
// first team before second (then the better place)
const HONOR_SCORE: Record<string, number> = {
  "All-American": 3600,
  "All-Region": 2600,
  "First Team All-Conference": 2550,
  "Second Team All-Conference": 2540,
  "Third Team All-Conference": 2530,
};

const score = (r: XcRun): { kind: XcRecapStandout["kind"]; score: number } | null => {
  const won = r.place === 1 && r.honor != null;
  const bonus = won ? (r.honor!.startsWith("NCAA") ? 5000 : 3500) : 0;
  if (r.rank === 1) return { kind: "sr", score: 4000 + bonus };
  if (won) return { kind: "title", score: bonus + (r.rank != null ? 100 - r.rank : 0) };
  if (r.honor)
    return { kind: "honor", score: (HONOR_SCORE[r.honor] ?? 2500) - (r.place ?? 0) / 1000 + (r.rank != null ? 100 - r.rank : 0) };
  if (r.rank != null) return { kind: "top10", score: 3000 - r.rank };
  if (r.pb && r.pb_delta != null && r.pb_delta > 0)
    return { kind: "pb", score: 1000 + (r.pb_delta / (r.mark + r.pb_delta)) * 100 };
  // at a championship every Stevens finish is news (a lone qualifier at the
  // nationals), the best place first
  if (r.champ && r.place != null) return { kind: "champ", score: 500 - Math.min(r.place, 499) };
  return null;
};

/** The latest XC weekend: the newest meet (up to `upTo`) and any in the two
 *  days before. */
export const xcWeekendRecap = (limit = 5, upTo?: string): XcWeekendRecap | null => {
  const all = xcMeets().filter((m) => !upTo || m.date <= upTo);
  if (all.length === 0) return null;
  const end = all[0].date;
  const weekend = all.filter((m) => m.date >= shiftDay(end, -2) && m.date <= end);
  const runs = runsAt(weekend);

  const races: XcRecapRace[] = [...weekend].reverse().flatMap((m) =>
    m.races
      .filter((r) => r.stevens?.place != null)
      .sort((a, b) => (a.sex === b.sex ? 0 : a.sex === "m" ? -1 : 1))
      .map((r) => ({
        meet_slug: m.slug,
        name: xcRaceName(r, m.races, m.name),
        place: r.stevens!.place!,
        teams: r.teams.filter((t) => t.place != null).length,
        score: r.stevens!.score,
      }))
  );

  const scored = runs
    .map((r) => ({ r, s: score(r) }))
    .filter((x) => x.s != null)
    .sort((a, b) => b.s!.score - a.s!.score);
  const standouts: XcRecapStandout[] = [];
  const seen = new Set<number>();
  for (const { r, s } of scored) {
    if (seen.has(r.athlete_id)) continue; // one race a weekend, one line each
    seen.add(r.athlete_id);
    standouts.push({
      athlete_id: r.athlete_id,
      name: r.name,
      distance: r.distance,
      mark: r.mark,
      link: xcMeetUrl(r.meet_id),
      place: r.place,
      kind: s!.kind,
      title: r.honor,
      rank: r.rank,
      pb_delta: r.pb && r.pb_delta != null && r.pb_delta > 0 ? r.pb_delta : null,
    });
    if (standouts.length === limit) break;
  }

  const slugs = new Set(weekend.map((m) => m.slug));
  const recaps = linkedXcSchedule()
    .filter((m) => m.results.some((r) => slugs.has(r.slug)))
    .flatMap((m) => m.recaps);

  return {
    start: weekend.at(-1)!.date,
    end,
    meets: [...weekend].reverse().map((m) => ({ name: m.name, slug: m.slug })),
    recaps,
    races,
    runners: new Set(runs.map((r) => r.athlete_id)).size,
    pbs: runs.filter((r) => r.pb).length,
    sbs: runs.filter((r) => !r.pb && r.sb != null).length,
    records: runs.filter((r) => r.rank === 1).length,
    top10: runs.filter((r) => r.rank != null).length,
    honors: runs.filter((r) => r.honor).length,
    standouts,
  };
};

// ---- Latest results ----------------------------------------------------------------

export const XC_PREVIEW = 5; // runners shown per race; the meet page has the rest

export type XcFeedRow = {
  result_id: number;
  athlete_id: number;
  name: string;
  distance: string;
  mark: number;
  place: number | null;
  rank: number | null;
  honor: string | null; // "MAC Champion", "All-Region", "Second Team All-Conference"
  pb: boolean;
  pb_delta: number | null; // a PB's gain on the one before
  sb: boolean; // not exclusive with cb: a PB covers both
  cb: boolean;
  cb_delta: number | null;
  // under the time, the best to compare with: the course best, or the PB
  // when this run is the course best
  ref: { label: "Course best"; mark: number } | null;
  link: string;
};

export type XcFeedRace = {
  name: string; // "Men's 8K"
  place: number | null;
  teams: number;
  score: number | null;
  runners: number; // every Stevens finisher
  preview: XcFeedRow[]; // the first XC_PREVIEW, in finish order
};

export type XcFeedMeet = {
  meet: { name: string; slug: string };
  date: string;
  races: XcFeedRace[];
};

/** The newest `count` XC meets for the home feed, newest first. */
export const xcLatestResults = (count = 2): XcFeedMeet[] =>
  xcMeets()
    .slice(0, count)
    .map((m) => {
      const runs = runsAt([m]);
      const races = [...m.races]
        .sort((a, b) => (a.sex === b.sex ? 0 : a.sex === "m" ? -1 : 1))
        .map((race) => {
          // a runner's log row for this race: same meet, same time
          const rows = race.runners
            .filter((u) => u.athlete_id != null && u.time != null)
            .map((u) => ({ u, r: runs.find((r) => r.athlete_id === u.athlete_id && Math.abs(r.mark - u.time!) < 0.05) }))
            .filter((x) => x.r)
            .sort((a, b) => (a.u.place ?? 1e9) - (b.u.place ?? 1e9))
            .map(({ r }): XcFeedRow => ({
              result_id: r!.result_id,
              athlete_id: r!.athlete_id,
              name: r!.name,
              distance: r!.distance,
              mark: r!.mark,
              place: r!.place,
              rank: r!.rank,
              honor: r!.honor,
              pb: !!r!.pb,
              pb_delta: r!.pb && r!.pb_delta != null && r!.pb_delta > 0 ? r!.pb_delta : null,
              sb: !r!.pb && r!.sb != null,
              cb: !r!.pb && r!.cb,
              cb_delta: !r!.pb && r!.cb ? r!.cb_delta : null,
              // always the course best (owner's call): the runner's best here
              // before this race; nothing on a first run on the course
              ref: r!.cb_prev != null ? { label: "Course best", mark: r!.cb_prev } : null,
              link: xcMeetUrl(m.meet_id),
            }));
          return {
            name: xcRaceName(race, m.races, m.name),
            place: race.stevens?.place ?? null,
            teams: race.teams.filter((t) => t.place != null).length,
            score: race.stevens?.score ?? null,
            runners: rows.length,
            preview: rows.slice(0, XC_PREVIEW),
          };
        })
        .filter((r) => r.runners > 0);
      return { meet: { name: m.name, slug: m.slug }, date: m.date, races };
    })
    .filter((m) => m.races.length > 0);

// ---- School records strip ------------------------------------------------------------

export type XcSeasonRecord = {
  event_name: string; // "8K"
  gender: string;
  athlete_id: number;
  name: string;
  mark: string;
  date: string;
  link: string;
  meet: { name: string; slug: string } | null;
};

/** XC school records (list #1s) and top-10 list times from competitive year
 *  `year`, for the home strip beside the track ones. */
export const xcSeasonHighlights = (year: number): { records: XcSeasonRecord[]; topTenCount: number } => {
  const records: XcSeasonRecord[] = [];
  let topTenCount = 0;
  for (const sex of ["m", "f"] as const)
    for (const d of XC_LIST_DISTANCES[sex])
      for (const e of xcAllTime(sex, d)) {
        if (e.rank > 10) break;
        if (e.result.year !== year) continue;
        topTenCount += 1;
        if (e.rank === 1)
          records.push({
            event_name: xcDistanceName(d),
            gender: sex,
            athlete_id: e.athlete_id,
            name: e.name,
            mark: formatXcTime(e.result.mark),
            date: e.result.date,
            link: xcMeetUrl(e.result.meet_id),
            meet: e.result.meet_slug ? { name: e.result.meet_name, slug: e.result.meet_slug } : null,
          });
      }
  return { records, topTenCount };
};
