// An athlete's meet-by-meet results log (the profile).
// Part of lib/data: read at build time, server only (see index.ts).

import { seasonYearOf, currentSeasonYear } from "../season";
import { championshipOf } from "../champMeet";
import { type Performance, type RelayMember, eventNameById, eventOrder, getAthlete, higherIsBetterById, performances, qualifyingStandards, seasonName } from "./core";
import { isBanked, parseMeetLink } from "./meets";
import { relaysForAthlete } from "./relays";
import { allTimeOf } from "./topTen";

// ---- Results log (athlete profile) ----------------------------------------
// Every meet an athlete competed in, newest season first. Built here (server)
// so the profile's client code never imports lib/data. Badges are worked out
// "at the time": a PB is a mark better than every earlier mark in the event
// (a first time in an event is a PB), an SB better than every earlier mark
// that season (a season's first mark is an SB). Each is "current" if it's
// still the best (the athlete's PB now / that season's best) or "past" if it
// was later beaten, so an old PB still reads as one, but differently.

/** Marks are in hundredths (or whole points), so a gap between two is too;
 *  rounding drops float noise (0.10999999999999943) from the page data. */
const hundredths = (x: number) => Math.round(x * 100) / 100;

export type LogRow = {
  performance_id: number;
  event_id: number;
  event_name: string;
  mark: number;
  result_link: string | null;
  list: boolean; // from the top-10 list, not on TFRRS
  pb: BestState; // personal best at the time
  pb_delta: number | null; // improvement on the previous best (null for a first time)
  // season best at the time. Not shown on a current PB (that says more), nor
  // as "past" on a past PB; a past PB that's still the season's best keeps
  // its solid SB, so the season's real best always stands out.
  sb: BestState;
  off_pb: number | null; // how far short of the athlete's current PB (null on the PB itself)
  all_time_rank: number | null;
  all_time_pending: boolean;
  qualifier: "mac" | "aartfc" | null; // this season's standard met (current season only)
  other_rounds: number[]; // the athlete's other marks in this event at this meet
  place: number | null; // finishing place: the final's when there were rounds
  prelim: boolean; // ...and that place was in the prelims (didn't make the final)
};

type BestState = "current" | "past" | null;

export type LogMeet = {
  key: string;
  name: string;
  slug: string | null; // meet page, if it's a TFRRS meet
  champ: string | null; // "MAC Outdoor" at a championship meet
  date: string; // first day
  banked: boolean;
  rows: LogRow[];
  relays: LogRelay[];
};

/** A relay the athlete ran, from their side: which leg, and with whom. */
export type LogRelay = {
  key: string;
  event: string; // "4x400 Relay"
  mark: number;
  link: string;
  leg: number; // 1-4
  team: string | null;
  round: string | null;
  place: number | null;
  teammates: RelayMember[];
  all_time_rank: number | null;
  all_time_pending: boolean;
};

/** The results log's event filter uses this id for "Relays". */
const RELAYS_FILTER = -1;

export type LogSeason = {
  key: string; // e.g. "2027-i"
  label: string; // e.g. "Indoor 2026–27"
  meets: LogMeet[];
  pb_count: number;
  top10_count: number;
};

export type ResultsLog = {
  seasons: LogSeason[];
  events: { event_id: number; event_name: string; count: number }[]; // meet order
};

const _logs = new Map<number, ResultsLog>();

/** Memoized: the weekend recaps (home and the feeds) ask for the same
 *  athletes' logs many times over in one build. */
export const resultsLogForAthlete = (id: number): ResultsLog => {
  let log = _logs.get(id);
  if (!log) _logs.set(id, (log = buildResultsLog(id)));
  return log;
};

/** The place to show for an athlete's rounds of one event at one meet: the
 *  final's when they made it, else the best they got. */
const placeOf = (rounds: Performance[]): { place: number | null; prelim: boolean } => {
  const placed = rounds.filter((r) => r.place != null);
  const final = placed.filter((r) => r.round !== "P").sort((x, y) => x.place! - y.place!)[0];
  if (final) return { place: final.place, prelim: false };
  const pre = placed.sort((x, y) => x.place! - y.place!)[0];
  return pre ? { place: pre.place, prelim: true } : { place: null, prelim: false };
};

const buildResultsLog = (id: number): ResultsLog => {
  const a = getAthlete(id);
  if (!a) return { seasons: [], events: [] };
  const mine = performances.filter((p) => p.athlete_id === id);
  const hibOf = (eventId: number) => higherIsBetterById.get(eventId) ?? false;
  const better = (eventId: number, x: number, y: number) =>
    hibOf(eventId) ? x > y : x < y;
  const seasonKey = (p: Performance) =>
    `${seasonYearOf(new Date(`${p.date}T00:00:00`))}-${p.season}`;

  // one entry per meet + event: the best round leads, the others ride along
  const meetKeyOf = (p: Performance) =>
    parseMeetLink(p.result_link)?.meetId ?? `list-${p.date}`;
  const byMeetEvent = new Map<string, { best: Performance; others: Performance[] }>();
  for (const p of mine) {
    const k = `${meetKeyOf(p)}|${p.event_id}`;
    const cur = byMeetEvent.get(k);
    if (!cur) byMeetEvent.set(k, { best: p, others: [] });
    else if (better(p.event_id, p.mark, cur.best.mark)) {
      cur.others.push(cur.best);
      cur.best = p;
    } else cur.others.push(p);
  }

  // PB / SB at the time, walking the results oldest first
  const entries = [...byMeetEvent.values()].sort(
    (x, y) =>
      x.best.date.localeCompare(y.best.date) ||
      x.best.performance_id - y.best.performance_id
  );
  const bestSoFar = new Map<number, number>();
  const seasonBestSoFar = new Map<string, number>();
  const thisSeasonYear = currentSeasonYear();
  const std = (eventId: number, season: string) =>
    qualifyingStandards.find(
      (q) => q.event_id === eventId && q.gender === a.sex && q.season === seasonName(season)
    );

  const meets = new Map<string, LogMeet & { season: string }>();
  const latestPb = new Map<number, LogRow>(); // event -> the row with the PB now
  const latestSb = new Map<string, LogRow>(); // season|event -> that season's best
  for (const { best: p, others } of entries) {
    const prev = bestSoFar.get(p.event_id);
    const pb = prev == null || better(p.event_id, p.mark, prev);
    if (pb) bestSoFar.set(p.event_id, p.mark);
    const sk = `${seasonKey(p)}|${p.event_id}`;
    const prevSeason = seasonBestSoFar.get(sk);
    const sb = prevSeason == null || better(p.event_id, p.mark, prevSeason);
    if (sb) seasonBestSoFar.set(sk, p.mark);

    // qualifying marks: this season only (the standards are this season's)
    let qualifier: LogRow["qualifier"] = null;
    const banked = isBanked(p);
    const s = seasonYearOf(new Date(`${p.date}T00:00:00`)) === thisSeasonYear
      ? std(p.event_id, p.season)
      : undefined;
    if (s) {
      // a banked mark is held to the banked standard where there is one
      const line = (flat?: number | null, bank?: number | null) =>
        banked && bank != null ? bank : flat ?? null;
      const aLine = line(s.aartfc_qualifying_standard, s.aartfc_banked_standard);
      const mLine = line(s.mac_qualifying_standard, s.mac_banked_standard);
      const meets = (l: number | null) => l != null && !better(p.event_id, l, p.mark);
      if (meets(aLine) && meets(mLine)) {
        // both met: show the harder one
        qualifier = better(p.event_id, aLine!, mLine!) ? "aartfc" : "mac";
      } else if (meets(aLine)) qualifier = "aartfc";
      else if (meets(mLine)) qualifier = "mac";
    }

    const meetRef = parseMeetLink(p.result_link);
    const mk = meetKeyOf(p);
    let m = meets.get(mk);
    if (!m) {
      m = {
        key: mk,
        name: meetRef?.name ?? "Meet not on TFRRS",
        slug: meetRef?.slug ?? null,
        champ: meetRef ? championshipOf(meetRef.name, p.season)?.label ?? null : null,
        date: p.date,
        banked,
        rows: [],
        relays: [],
        season: seasonKey(p),
      };
      meets.set(mk, m);
    }
    if (p.date < m.date) m.date = p.date;
    m.banked ||= banked;
    const row: LogRow = {
      performance_id: p.performance_id,
      event_id: p.event_id,
      event_name: eventNameById.get(p.event_id) ?? String(p.event_id),
      mark: p.mark,
      result_link: p.result_link,
      list: p.source === "list",
      pb: pb ? "past" : null,
      pb_delta: pb && prev != null ? hundredths(Math.abs(p.mark - prev)) : null,
      sb: sb ? "past" : null,
      off_pb: null, // filled in once the current PB is known
      ...allTimeOf(p, a.sex),
      qualifier,
      other_rounds: others.map((o) => o.mark),
      ...placeOf([p, ...others]),
    };
    m.rows.push(row);
    if (pb) latestPb.set(p.event_id, row);
    if (sb) latestSb.set(sk, row);
  }
  // the last PB / SB set is the one that still stands
  for (const r of latestPb.values()) r.pb = "current";
  for (const m of meets.values()) {
    for (const r of m.rows) {
      const gap = Math.abs(r.mark - bestSoFar.get(r.event_id)!);
      r.off_pb = r.pb === "current" || gap < 0.005 ? null : hundredths(gap);
    }
  }
  for (const r of latestSb.values()) r.sb = "current";
  for (const m of meets.values()) {
    for (const r of m.rows) {
      if (r.pb === "current" || (r.pb === "past" && r.sb === "past")) r.sb = null;
    }
  }

  // relays: into the meet's card (or a card of their own, at a meet where the
  // athlete ran only a relay)
  const relays = relaysForAthlete(id);
  for (const r of relays) {
    let m = meets.get(r.meet_id);
    if (!m) {
      m = {
        key: r.meet_id,
        name: r.meet_name,
        slug: r.meet_slug,
        champ: championshipOf(r.meet_name, r.season)?.label ?? null,
        date: r.date,
        banked: isBanked({ season: r.season, result_link: r.link }),
        rows: [],
        relays: [],
        season: `${r.season_year}-${r.season}`,
      };
      meets.set(r.meet_id, m);
    }
    m.relays.push({
      key: r.key,
      event: r.event,
      mark: r.mark,
      link: r.link,
      leg: r.legs.findIndex((l) => l.athlete_id === id) + 1,
      team: r.team,
      round: r.round,
      place: r.place,
      teammates: r.legs.filter((l) => l.athlete_id !== id),
      all_time_rank: r.all_time_rank,
      all_time_pending: r.all_time_pending,
    });
  }

  const seasons = new Map<string, LogSeason>();
  for (const m of meets.values()) {
    const { season, ...meet } = m;
    meet.rows.sort((x, y) => eventOrder(x.event_id) - eventOrder(y.event_id));
    let s = seasons.get(season);
    if (!s) {
      const [year, flag] = season.split("-");
      const y = Number(year);
      s = {
        key: season,
        label:
          flag === "i" ? `Indoor ${y - 1}–${String(y).slice(2)}` : `Outdoor ${y}`,
        meets: [],
        pb_count: 0,
        top10_count: 0,
      };
      seasons.set(season, s);
    }
    s.meets.push(meet);
    s.pb_count += meet.rows.filter((r) => r.pb).length;
    s.top10_count +=
      meet.rows.filter((r) => r.all_time_rank != null).length +
      meet.relays.filter((r) => r.all_time_rank != null).length;
  }

  const order = (k: string) => {
    const [y, f] = k.split("-");
    return Number(y) * 2 + (f === "o" ? 1 : 0);
  };
  const eventCount = new Map<number, number>();
  for (const { best } of entries) {
    eventCount.set(best.event_id, (eventCount.get(best.event_id) ?? 0) + 1);
  }
  return {
    seasons: [...seasons.values()]
      .sort((x, y) => order(y.key) - order(x.key))
      .map((s) => ({
        ...s,
        meets: s.meets.sort(
          (x, y) => y.date.localeCompare(x.date) || x.name.localeCompare(y.name)
        ),
      })),
    events: [...eventCount]
      .sort((x, y) => eventOrder(x[0]) - eventOrder(y[0]))
      .map(([event_id, count]) => ({
        event_id,
        event_name: eventNameById.get(event_id) ?? String(event_id),
        count,
      }))
      .concat(
        relays.length > 0
          ? [{ event_id: RELAYS_FILTER, event_name: "Relays", count: relays.length }]
          : []
      ),
  };
};
