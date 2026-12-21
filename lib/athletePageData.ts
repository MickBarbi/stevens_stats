// An athlete page's data, packed for the trip from server to browser.
//
// The profile needs every result twice over: as progression rows (best-mark
// tiles, charts) and as the meet-by-meet results log. Both come from the
// same performances, so sending both repeated each result's event name, mark
// and TFRRS link (and the event's name and direction on every progression
// row). Packed, each result travels once: the log's rows keep only what's
// the log's own (PB / SB at the time, ranks, places...) and point at their
// performance; event details go once per event. The profile unpacks it back
// into the same ProgressionPerformance[] and ResultsLog it always used.
// Championship finishes work the same way: an individual finish points at
// its result (relays aren't performances, so they travel whole), and only
// the parts of the honors the page shows are sent. Cross country (its log
// and bests tiles) is packed the same way: each meet and course travels
// once, in a table, and races and tiles are short arrays pointing into it.
// Only a runner with XC results has the `xc` key, so track-only pages are
// unchanged.
//
// No data imports (type-only), so the client profile can use it.

import type { ChampFinish, Honors } from "@/lib/championships";
import { formatMark, markKind, shortEventName } from "@/lib/format";
import type {
  LogMeet,
  LogRow,
  LogSeason,
  Performance,
  ProgressionPerformance,
  ResultsLog,
  XcBestTile,
  XcLogRow,
  XcLogSeason,
} from "@/lib/data";
import { xcMeetSlug } from "@/lib/xc";

/** an athlete's cross country, when they have any */
export type AthleteXc = { seasons: XcLogSeason[]; bests: XcBestTile[] };

type BestState = XcLogRow["pb"];
const STATE: BestState[] = [null, "current", "past"];
const stateCode = (b: BestState) => STATE.indexOf(b);

/** meet id -> [name, championship, date, course (index, -1 none), has a page] */
type PackedXcMeet = [string, string | null, string, number, 0 | 1];
/** result id, meet id, distance, time, place, pb, pb gain, sb, off pb, date (when not the meet's) */
type PackedXcRow = [number, number, string, number, number | null, number, number | null, number, number | null, string?];
/** distance, pb, meet id, date, rank, races, spark, courses [course, time, meet id, rank] */
type PackedXcTile = [string, number, number, string, number | null, number, number[], [number, number, number, number][]];
type PackedXc = {
  meets: Record<number, PackedXcMeet>;
  courses: string[];
  seasons: [number, number, PackedXcRow[]][]; // year, pb count, rows (newest first)
  bests: PackedXcTile[];
};

const packXc = (xc: AthleteXc): PackedXc => {
  const courses: string[] = [];
  const courseIdx = (c: string | null) => {
    if (c == null) return -1;
    const i = courses.indexOf(c);
    return i >= 0 ? i : courses.push(c) - 1;
  };
  const meets: PackedXc["meets"] = {};
  const seasons = xc.seasons.map((s): PackedXc["seasons"][number] => {
    const year = Number(s.key.slice(0, 4));
    // the profile labels and keys a season by its year; fail the build if
    // that stops being true rather than ship a page that differs
    if (s.key !== `${year}-x` || s.label !== `Cross Country ${year - 1}`)
      throw new Error(`XC season ${s.key} "${s.label}" doesn't pack`);
    const rows = s.rows.map((r): PackedXcRow => {
      if (!meets[r.meet_id])
        meets[r.meet_id] = [r.meet_name, r.champ, r.date, courseIdx(r.course), r.meet_slug ? 1 : 0];
      const m = meets[r.meet_id];
      if (m[3] !== courseIdx(r.course) || (m[4] === 1) !== (r.meet_slug != null))
        throw new Error(`XC meet ${r.meet_id} differs between rows`);
      const row: PackedXcRow = [r.result_id, r.meet_id, r.distance, r.mark, r.place, stateCode(r.pb), r.pb_delta, stateCode(r.sb), r.off_pb];
      if (r.date !== m[2]) row.push(r.date);
      return row;
    });
    return [year, s.pb_count, rows];
  });
  const bests = xc.bests.map((b): PackedXcTile => [
    b.distance, b.mark, b.meet_id, b.date, b.rank, b.races, b.spark,
    b.courses.map((c) => [courseIdx(c.course), c.mark, c.meet_id, c.rank]),
  ]);
  return { meets, courses, seasons, bests };
};

const unpackXc = (x: PackedXc): AthleteXc => ({
  seasons: x.seasons.map(([year, pb_count, rows]) => ({
    key: `${year}-x`,
    label: `Cross Country ${year - 1}`,
    rows: rows.map(([result_id, meet_id, distance, mark, place, pb, pb_delta, sb, off_pb, date]) => {
      const [meet_name, champ, meetDate, course, page] = x.meets[meet_id];
      return {
        result_id,
        meet_id,
        meet_name,
        meet_slug: page ? xcMeetSlug(meet_id, meet_name) : null,
        champ,
        date: date ?? meetDate,
        distance,
        course: course >= 0 ? x.courses[course] : null,
        mark,
        place,
        pb: STATE[pb],
        pb_delta,
        sb: STATE[sb],
        off_pb,
      };
    }),
    pb_count,
  })),
  bests: x.bests.map(([distance, mark, meet_id, date, rank, races, spark, courses]) => ({
    distance,
    mark,
    meet_id,
    date,
    rank,
    races,
    spark,
    courses: courses.map(([c, m, id, r]) => ({ course: x.courses[c], mark: m, meet_id: id, rank: r })),
  })),
});

type PackedRow = Omit<LogRow, "event_id" | "event_name" | "mark" | "result_link">;
type PackedFinish =
  | ChampFinish // a relay
  | Pick<ChampFinish, "key" | "meet" | "meet_slug"> & { performance_id: number };
/** what the profile shows of the honors */
export type PageHonors = Pick<Honors, "summary" | "awards" | "finishes">;
type PackedMeet = Omit<LogMeet, "rows"> & { rows: PackedRow[] };
type PackedSeason = Omit<LogSeason, "meets"> & { meets: PackedMeet[] };

export type AthletePageData = {
  /** the athlete's performances, oldest first (athlete_id implied) */
  perfs: Omit<Performance, "athlete_id">[];
  /** event id -> [name, higher is better] */
  events: Record<number, [string, boolean]>;
  log: { seasons: PackedSeason[]; events: ResultsLog["events"] };
  honors: Omit<PageHonors, "finishes"> & { finishes: PackedFinish[] };
  xc?: PackedXc;
};

/** Server side: pack the progression, log and honors for the page. */
export const packAthletePage = (
  progression: ProgressionPerformance[],
  log: ResultsLog,
  honors: Honors,
  xc?: AthleteXc
): AthletePageData => {
  const events: AthletePageData["events"] = {};
  const ids = new Set<number>();
  const perfs = progression.map((p) => {
    events[p.event_id] = [p.event_name, p.higher_is_better];
    ids.add(p.performance_id);
    // eslint-disable-next-line @typescript-eslint/no-unused-vars
    const { athlete_id, event_name, higher_is_better, ...rest } = p;
    return rest;
  });
  const seasons = log.seasons.map((s) => ({
    ...s,
    meets: s.meets.map((m) => ({
      ...m,
      rows: m.rows.map((r) => {
        // every log row is one of the athlete's performances; if that ever
        // stops being true, fail the build rather than ship a broken page
        if (!ids.has(r.performance_id))
          throw new Error(`log row ${r.performance_id} has no performance`);
        // eslint-disable-next-line @typescript-eslint/no-unused-vars
        const { event_id, event_name, mark, result_link, ...rest } = r;
        return rest;
      }),
    })),
  }));
  const finishes = honors.finishes.map((f): PackedFinish => {
    if (f.performance_id == null) return f;
    if (!ids.has(f.performance_id))
      throw new Error(`finish ${f.key} has no performance`);
    return { key: f.key, meet: f.meet, meet_slug: f.meet_slug, performance_id: f.performance_id };
  });
  return {
    perfs,
    events,
    log: { seasons, events: log.events },
    honors: { summary: honors.summary, awards: honors.awards, finishes },
    ...(xc ? { xc: packXc(xc) } : {}),
  };
};

/** Browser side: the progression, log and honors the profile renders. */
export const unpackAthletePage = (
  data: AthletePageData,
  athleteId: number
): {
  progression: ProgressionPerformance[];
  log: ResultsLog;
  honors: PageHonors;
  xc: AthleteXc | null;
} => {
  const progression = data.perfs.map((p) => {
    const [event_name, higher_is_better] = data.events[p.event_id];
    return { ...p, athlete_id: athleteId, event_name, higher_is_better };
  });
  const byId = new Map(progression.map((p) => [p.performance_id, p]));
  const seasons = data.log.seasons.map((s) => ({
    ...s,
    meets: s.meets.map((m) => ({
      ...m,
      rows: m.rows.map((r): LogRow => {
        const p = byId.get(r.performance_id)!;
        return {
          ...r,
          event_id: p.event_id,
          event_name: p.event_name,
          mark: p.mark,
          result_link: p.result_link,
        };
      }),
    })),
  }));
  // rebuilt exactly as lib/championships.ts builds an individual finish
  const finishes = data.honors.finishes.map((f): ChampFinish => {
    if (!("performance_id" in f) || "relay" in f) return f as ChampFinish;
    const p = byId.get(f.performance_id)!;
    return {
      ...f,
      date: p.date,
      year: Number(p.date.slice(0, 4)),
      event: shortEventName(p.event_name),
      relay: false,
      place: p.place!,
      final: p.round !== "P",
      mark: formatMark(p.mark, markKind(p.event_id)),
      link: p.result_link,
      teammates: [],
    };
  });
  return {
    progression,
    log: { seasons, events: data.log.events },
    honors: { ...data.honors, finishes },
    xc: data.xc ? unpackXc(data.xc) : null,
  };
};
