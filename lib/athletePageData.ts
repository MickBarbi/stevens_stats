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
// and bests tiles) travels as built: those rows aren't performances. Only a
// runner with XC results has the `xc` key, so track-only pages are unchanged.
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
  XcLogSeason,
} from "@/lib/data";

/** an athlete's cross country, when they have any */
export type AthleteXc = { seasons: XcLogSeason[]; bests: XcBestTile[] };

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
  xc?: AthleteXc;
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
    ...(xc ? { xc } : {}),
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
    xc: data.xc ?? null,
  };
};
