// The home page's latest-results feed and the weekend recap (also the team
// feed's weekly items, lib/feeds.ts).
// Part of lib/data: read at build time, server only (see index.ts).

import { type LinkedMeet } from "../schedule";
import { championshipOf } from "../champMeet";
import { type Performance, type PickerAthlete, type RelayMember, activeAthletes, eventNameById, eventOrder, getAthlete, higherIsBetterById, performances, seasonName, toPicker } from "./core";
import { type Meet, allMeets, linkedSchedule, parseMeetLink, shiftDay } from "./meets";
import { relayResults } from "./relays";
import { type LogRow, resultsLogForAthlete } from "./resultsLog";
import { allTimeOf, teamRank } from "./topTen";
import { profileName } from "../athlete";

// ---- Latest results feed (home dashboard) --------------------------------

export type FeedResult = Performance & {
  athlete: PickerAthlete;
  event_name: string;
  higher_is_better: boolean;
  pb_mark: number | null; // athlete's all-time best for this event, for context
  team_rank: number | null;
  all_time_rank: number | null;
  all_time_pending: boolean;
  meet: { name: string; slug: string } | null;
  highlight: number; // how notable, for the home preview (highlightScore)
};

/** A result's PB / SB flags as of its meet, when the log has it. */
const atTheTime = (p: Performance, log: LogRow | undefined) =>
  log
    ? { is_personal_best: log.pb != null, is_season_best: log.pb == null && log.sb != null }
    : { is_personal_best: p.is_personal_best, is_season_best: p.is_season_best };

/** The home feed: every active-athlete mark from the last `meetCount` meets the
 *  team competed at (so a full-squad meet isn't cut off at an arbitrary count),
 *  with prelim + final collapsed to the athlete's best mark in each event. */
export const latestResults = (meetCount = 2): FeedResult[] => {
  const activeById = new Map(activeAthletes().map((a) => [a.athlete_id, a]));

  const pbByKey = new Map<string, number>();
  for (const p of performances) {
    if (p.is_personal_best) pbByKey.set(`${p.athlete_id}|${p.event_id}`, p.mark);
  }

  const active = performances.filter(
    (p) => activeById.has(p.athlete_id) && p.result_link
  );

  // the most recent `meetCount` meets, by their latest result date
  const meetLatest = new Map<string, string>();
  for (const p of active) {
    const m = parseMeetLink(p.result_link);
    if (!m) continue;
    const cur = meetLatest.get(m.meetId);
    if (!cur || p.date > cur) meetLatest.set(m.meetId, p.date);
  }
  const recent = new Set(
    [...meetLatest]
      .sort((a, b) => b[1].localeCompare(a[1]))
      .slice(0, meetCount)
      .map(([id]) => id)
  );

  // one row per athlete/event/meet — merge the rounds, keep the best mark
  // the place shown is the final's, whichever round had the best mark
  const finalFirst = (a: Performance, b: Performance) =>
    a.place != null && a.round !== "P" ? a : b.place != null && b.round !== "P" ? b : a.place != null ? a : b;
  const keep = (a: Performance, b: Performance): Performance => ({
    ...a,
    place: finalFirst(a, b).place,
    round: finalFirst(a, b).round,
    is_personal_best: a.is_personal_best || b.is_personal_best,
    is_season_best: a.is_season_best || b.is_season_best,
    is_overall_best: a.is_overall_best || b.is_overall_best,
  });
  const best = new Map<string, Performance>();
  for (const p of active) {
    const m = parseMeetLink(p.result_link);
    if (!m || !recent.has(m.meetId)) continue;
    const k = `${p.athlete_id}|${p.event_id}|${m.meetId}`;
    const cur = best.get(k);
    if (!cur) {
      best.set(k, p);
      continue;
    }
    const hib = higherIsBetterById.get(p.event_id) ?? false;
    const better = hib ? p.mark > cur.mark : p.mark < cur.mark;
    best.set(k, better ? keep(p, cur) : keep(cur, p));
  }

  const recentRows = rowsAt(allMeets().filter((m) => recent.has(m.meet_id)));
  const scoreOf = new Map(
    recentRows.map((r) => [`${r.athlete_id}|${r.event_id}|${r.meet_id}`, highlightScore(r)])
  );
  // PB / SB as of the meet (the results log), like the meet pages
  const logOf = new Map(recentRows.map((r) => [`${r.athlete_id}|${r.event_id}|${r.meet_id}`, r]));

  return [...best.values()]
    // newest day first, then the usual meet event order, best mark first
    .sort(
      (a, b) =>
        b.date.localeCompare(a.date) ||
        eventOrder(a.event_id) - eventOrder(b.event_id) ||
        (higherIsBetterById.get(a.event_id) ? b.mark - a.mark : a.mark - b.mark) ||
        a.performance_id - b.performance_id
    )
    .map((p) => {
      const a = activeById.get(p.athlete_id)!;
      const meet = parseMeetLink(p.result_link);
      return {
        ...p,
        athlete: toPicker(a),
        event_name: eventNameById.get(p.event_id) ?? String(p.event_id),
        higher_is_better: higherIsBetterById.get(p.event_id) ?? false,
        pb_mark: pbByKey.get(`${p.athlete_id}|${p.event_id}`) ?? null,
        team_rank: teamRank(p.athlete_id, p.event_id, seasonName(p.season), a.sex),
        ...allTimeOf(p, a.sex),
        ...atTheTime(p, meet ? logOf.get(`${p.athlete_id}|${p.event_id}|${meet.meetId}`) : undefined),
        meet: meet ? { name: meet.name, slug: meet.slug } : null,
        highlight: (meet && scoreOf.get(`${p.athlete_id}|${p.event_id}|${meet.meetId}`)) || 0,
      };
    });
};

// ---- Weekend recap (home) --------------------------------------------------
// The latest weekend of meets in one card: totals and a few standouts. Badges
// come from the results log (resultsLogForAthlete), so a PB here is the same
// "at the time" PB the profile shows.

export type RecapStandout = {
  athlete_id: number | null; // null for a relay
  name: string; // the athlete, or "Men's 4x400 Relay"
  relay: RelayMember[] | null; // a relay's legs
  event_name: string;
  event_id: number;
  mark: number;
  result_link: string | null;
  kind: "sr" | "top10" | "title" | "qual" | "pb";
  title: string | null; // "MAC Outdoor Champion": won it at a championship
  rank: number | null; // all-time place for sr/top10
  pending: boolean; // a top-10 mark not on the list yet
  qualifier: "mac" | "aartfc" | null;
  pb_delta: number | null;
  place: number | null;
  prelim: boolean; // the place is a prelim's (didn't make the final)
  date: string; // the meet's date
};

export type WeekendRecap = {
  start: string;
  end: string;
  meets: { name: string; slug: string }[];
  recaps: LinkedMeet["recaps"]; // Stevens Athletics stories for these meets
  athletes: number;
  results: number;
  relays: number; // Stevens relay teams that ran
  pbs: number;
  sbs: number;
  titles: number; // championship wins (a relay counts once)
  records: number;
  top10: number;
  qualifiers: number; // first qualifying mark of the season in an event
  standouts: RecapStandout[];
  marks: RecapStandout[]; // every school-record / top-10 mark, best first
};

/** The latest weekend: the newest meet and any in the two days before it. */
export const weekendRecap = (limit = 5): WeekendRecap | null => {
  const meets = allMeets();
  if (meets.length === 0) return null;
  const end = meets[0].date; // newest first
  const start = shiftDay(end, -2); // Fri-Sun
  return recapOf(meets.filter((m) => m.date >= start && m.date <= end), limit);
};

/** One recap per week (Monday-Sunday) the team competed, newest first — the
 *  team feed's items (lib/feeds.ts). Keyed by the week's Sunday, so a week's item keeps its
 *  id when a late meet is added to it. */
export const weeklyRecaps = (
  weeks = 15,
  limit = 5
): (WeekendRecap & { week: string })[] => {
  const byWeek = new Map<string, Meet[]>();
  for (const m of allMeets()) {
    const dow = new Date(`${m.date}T00:00:00Z`).getUTCDay(); // 0 = Sunday
    const sunday = shiftDay(m.date, (7 - dow) % 7);
    if (!byWeek.has(sunday)) {
      if (byWeek.size === weeks) break; // meets are newest first
      byWeek.set(sunday, []);
    }
    byWeek.get(sunday)!.push(m);
  }
  return [...byWeek].map(([week, ms]) => ({ ...recapOf(ms, limit), week }));
};

/** "MAC Outdoor Champion" when a final was won at a championship. */
const won = (champ: string | null, place: number | null, prelim: boolean) =>
  champ && place === 1 && !prelim ? `${champ} Champion` : null;
const titleBonus = (title: string | null) =>
  !title ? 0 : title.startsWith("NCAA") ? 5000 : 3500;

/** Every athlete's logged row at these meets (rounds merged, as on the
 *  profile), with what the recap and the home preview score it on: whether
 *  it was the season's first qualifying mark in the event, and the meet's
 *  championship, if any. */
type MeetRow = LogRow & {
  athlete_id: number;
  name: string;
  first_qual: boolean;
  date: string;
  champ: string | null;
  meet_id: string;
};
const rowsAt = (meets: Meet[]): MeetRow[] => {
  const meetIds = new Set(meets.map((m) => m.meet_id));
  const athleteIds = new Set(meets.flatMap((m) => m.results.map((r) => r.athlete_id)));
  const rows: MeetRow[] = [];
  for (const id of athleteIds) {
    const a = getAthlete(id);
    if (!a) continue;
    const name = profileName(a);
    for (const season of resultsLogForAthlete(id).seasons) {
      // oldest first, to tell a first qualifying mark from a repeat
      const qualified = new Set<number>();
      const meetsOldFirst = [...season.meets].reverse();
      for (const m of meetsOldFirst) {
        for (const r of m.rows) {
          const first = r.qualifier != null && !qualified.has(r.event_id);
          if (r.qualifier) qualified.add(r.event_id);
          if (meetIds.has(m.key))
            rows.push({ ...r, athlete_id: id, name, first_qual: first, date: m.date, champ: m.champ, meet_id: m.key });
        }
      }
    }
  }
  return rows;
};

/** A meet's results "as of the meet", from the results log: whether each
 *  was a PB or SB that day (and the PB's gain), keyed "athlete|event". The
 *  meet page badges these, like the XC meet page. */
export const meetLogRows = (meet: Meet): Map<string, LogRow> =>
  new Map(rowsAt([meet]).map((r) => [`${r.athlete_id}|${r.event_id}`, r]));

/** How notable a result is: bigger = more. Tiers keep the order SR > title >
 *  top 10 > first qualifier > PB, and within a tier better rank / bigger %
 *  improvement. A title also lifts whatever else the mark was. Null when the
 *  result isn't a standout. */
const standoutScore = (
  r: MeetRow
): { kind: RecapStandout["kind"]; title: string | null; score: number } | null => {
  const title = won(r.champ, r.place, r.prelim);
  const bonus = titleBonus(title);
  if (r.all_time_rank === 1) return { kind: "sr", title, score: 4000 + bonus };
  if (title)
    return { kind: "title", title, score: bonus + (r.all_time_rank != null ? 100 - r.all_time_rank : 0) };
  if (r.all_time_rank != null) return { kind: "top10", title, score: 3000 - r.all_time_rank };
  if (r.first_qual) return { kind: "qual", title, score: r.qualifier === "aartfc" ? 2001 : 2000 };
  if (r.pb && r.pb_delta != null && r.pb_delta > 0) {
    const hib = higherIsBetterById.get(r.event_id) ?? false;
    const prev = hib ? r.mark - r.pb_delta : r.mark + r.pb_delta;
    return { kind: "pb", title, score: 1000 + (r.pb_delta / prev) * 100 };
  }
  return null;
};

/** The home preview's order: the recap's standouts first, then any other PB
 *  (a first-time mark), a season best, and a scoring place, so a quiet meet
 *  still fills its preview with its best days rather than event order. */
const highlightScore = (r: MeetRow): number => {
  const s = standoutScore(r);
  if (s) return s.score;
  if (r.pb) return 900;
  if (r.sb === "current" || r.sb === "past") return 500 + (r.place != null && r.place <= 8 ? 9 - r.place : 0);
  if (r.place != null && r.place <= 8 && !r.prelim) return 100 + (9 - r.place) * 10;
  return 0;
};

const recapOf = (weekend: Meet[], limit: number): WeekendRecap => {
  const end = weekend[0].date; // newest first
  const meetIds = new Set(weekend.map((m) => m.meet_id));
  const athleteIds = new Set(weekend.flatMap((m) => m.results.map((r) => r.athlete_id)));
  const all = rowsAt(weekend);

  type Scored = RecapStandout & { score: number };
  const candidates: Scored[] = all.flatMap((r): Scored[] => {
    const s = standoutScore(r);
    if (!s) return [];
    return [
      {
        athlete_id: r.athlete_id,
        name: r.name,
        event_name: r.event_name,
        event_id: r.event_id,
        mark: r.mark,
        result_link: r.result_link,
        rank: r.all_time_rank,
        pending: r.all_time_pending,
        qualifier: r.qualifier,
        pb_delta: r.pb && r.pb_delta != null ? r.pb_delta : null,
        place: r.place,
        prelim: r.prelim,
        date: r.date,
        relay: null,
        title: s.title,
        kind: s.kind,
        score: s.score,
      },
    ];
  });
  // relays: a top-10 time is a standout like any other (relays are timed
  // events, so event_id 0 just formats the mark as a time)
  const weekRelays = relayResults().filter((r) => meetIds.has(r.meet_id));
  for (const r of weekRelays) {
    const prelim = !!r.round && !/^f/i.test(r.round);
    const title = won(championshipOf(r.meet_name, r.season)?.label ?? null, r.place, prelim);
    if (r.all_time_rank == null && !title) continue;
    candidates.push({
      athlete_id: null,
      name: `${r.gender === "m" ? "Men's" : "Women's"} ${r.event}`,
      relay: r.legs,
      event_name: r.event,
      event_id: 0,
      mark: r.mark,
      result_link: r.link,
      kind: r.all_time_rank === 1 ? "sr" : title ? "title" : "top10",
      title,
      rank: r.all_time_rank,
      pending: r.all_time_pending,
      qualifier: null,
      pb_delta: null,
      place: r.place,
      prelim,
      date: r.date,
      score:
        (r.all_time_rank === 1 ? 4000 : title ? 0 : 3000 - r.all_time_rank!) + titleBonus(title),
    });
  }
  candidates.sort((x, y) => y.score - x.score);
  // at most two standouts per athlete, so one big day doesn't fill the card
  const perAthlete = new Map<number, number>();
  const standouts: RecapStandout[] = [];
  for (const c of candidates) {
    if (c.athlete_id != null) {
      const n = perAthlete.get(c.athlete_id) ?? 0;
      if (n >= 2) continue;
      perAthlete.set(c.athlete_id, n + 1);
    }
    const { score, ...rest } = c;
    void score;
    standouts.push(rest);
    if (standouts.length === limit) break;
  }

  const slugs = new Set(weekend.map((m) => m.slug));
  const recaps = linkedSchedule()
    .filter((m) => m.results.some((r) => slugs.has(r.slug)))
    .flatMap((m) => m.recaps);

  return {
    start: weekend.at(-1)!.date,
    end,
    meets: [...weekend].reverse().map((m) => ({ name: m.name, slug: m.slug })),
    recaps,
    athletes: new Set([...athleteIds, ...weekRelays.flatMap((r) => r.legs.map((l) => l.athlete_id ?? -1))].filter((x) => x !== -1)).size,
    results: all.length,
    relays: weekRelays.length,
    pbs: all.filter((r) => r.pb).length,
    sbs: all.filter((r) => !r.pb && r.sb === "current").length,
    records: candidates.filter((c) => c.kind === "sr").length,
    top10: candidates.filter((c) => c.kind === "sr" || c.kind === "top10").length,
    qualifiers: all.filter((r) => r.first_qual).length,
    titles: candidates.filter((c) => c.title).length,
    standouts,
    marks: candidates
      .filter((c) => c.kind === "sr" || c.kind === "top10")
      .map(({ score, ...rest }) => (void score, rest)),
  };
};
