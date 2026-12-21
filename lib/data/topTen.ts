// The official all-time top-10 lists, all-time ranks (including marks not
// on a list yet) and this season's highlights.
// Part of lib/data: read at build time, server only (see index.ts).

import topTenJson from "@/data/top10.json";
import top10ExclusionsJson from "@/data/top10_exclusions.json";
import { seasonYearOf, currentSeasonYear } from "../season";
import { formatMark, listMarkValue, markKind } from "../format";
import { type Performance, type RelayMember, type Season, athletes, higherIsBetterById, performances, seasonName } from "./core";

// ---- Official all-time top-10 lists ---------------------------------------
// Hand-maintained (data/top10.json). Includes events and athletes not in the
// scraped data (alumni, relays), so this — not the scraped performances — is
// the source of truth for "team rank". See data/README.md.

export type TopTenEntry = {
  rank: number;
  athlete_id?: number | null; // individual: links to /athlete/<id> when in the system
  name?: string; // individual
  members?: RelayMember[]; // relay legs
  mark: string; // as written on the official list
  date?: string; // individual
  date_end?: string; // individual, multi-day (e.g. heptathlon): last day, YYYY-MM-DD
  year?: number; // relay — tracked one per season, not one per lineup
  link?: string; // results page for the mark
  meet?: string;
};

export type TopTenList = {
  event_id: number | null; // null for relays
  event_name: string;
  gender: string; // "m" | "f"
  season: Season;
  relay: boolean;
  entries: TopTenEntry[];
};

export const topTen = topTenJson as unknown as TopTenList[];

// A linked entry (or relay leg) shows the athlete's profile name, so a name is
// managed in one place (athletes.json: TFRRS name + optional nickname). The
// stored `name` is only the fallback for unlinked entries.
{
  const shown = new Map(athletes.map((a) => [a.athlete_id, `${a.nickname || a.first_name} ${a.last_name}`]));
  for (const list of topTen)
    for (const e of list.entries)
      for (const m of list.relay ? e.members ?? [] : [e])
        if (m.athlete_id != null) m.name = shown.get(m.athlete_id) ?? m.name;
}

// Attach the TFRRS results-page link to each individual entry, matched to a
// scraped performance by (athlete_id, event_id) + a near-exact mark, with the
// date as a tie-breaker (the official list and TFRRS sometimes disagree by a
// day or two on multi-day meets). Entries without a linked athlete or a
// matching scraped row just stay unlinked.
{
  const dayGap = (a: string, b: string) =>
    Math.abs(Date.parse(a) - Date.parse(b)) / 86_400_000;

  const perfByAthleteEvent = new Map<string, Performance[]>();
  for (const p of performances) {
    const k = `${p.athlete_id}|${p.event_id}`;
    const bucket = perfByAthleteEvent.get(k);
    if (bucket) bucket.push(p);
    else perfByAthleteEvent.set(k, [p]);
  }
  for (const list of topTen) {
    if (list.relay || list.event_id == null) continue;
    for (const e of list.entries) {
      if (e.link || !e.athlete_id || !e.date) continue;
      const cands = perfByAthleteEvent.get(`${e.athlete_id}|${list.event_id}`);
      if (!cands) continue;
      const target = listMarkValue(e.mark);
      const match = cands
        .filter(
          (p) =>
            p.result_link != null &&
            Math.abs(p.mark - target) <= 0.03 &&
            dayGap(p.date, e.date!) <= 3
        )
        .sort((a, b) => dayGap(a.date, e.date!) - dayGap(b.date, e.date!))[0];
      if (match) e.link = match.result_link ?? undefined;
    }
  }
}

const topTenIndex = new Map<string, TopTenList>();
for (const list of topTen) {
  if (list.event_id != null && !list.relay) {
    topTenIndex.set(`${list.event_id}|${list.gender}|${list.season}`, list);
  }
}

/** The athlete's place on the official all-time list for this event, or null. */
export const teamRank = (
  athleteId: number,
  eventId: number,
  season: Season,
  gender: string | null
): number | null => {
  if (!gender) return null;
  const list = topTenIndex.get(`${eventId}|${gender}|${season}`);
  const entry = list?.entries.find((e) => e.athlete_id === athleteId);
  return entry ? entry.rank : null;
};

// ---- Top-10 marks not on the list yet ------------------------------------
// The lists are maintained by hand, so a new top-10 mark exists in the data
// before it's on the list. A result is "pending" when it's the athlete's best
// eligible mark in that event x season, it beats the mark the list has for
// them (or they're not on the list), and it would place in the top 10 against
// everyone else on the list. Marks that don't count (wind-aided, unattached)
// are in data/top10_exclusions.json. Used by the home feed badges and by the
// data refresh, which reports new ones (/top10-pending.json).

type Top10Exclusion = {
  athlete_id?: number; // individual
  event_id?: number; // individual
  relay?: string; // a relay ("4x400 Relay"), with gender: no athlete_id / event_id
  gender?: string;
  season: Season;
  mark?: number; // omitted = all of the athlete's marks in this event/season
  date?: string;
  reason: string;
};
export const top10Exclusions = top10ExclusionsJson as unknown as Top10Exclusion[];

const excluded = (p: Performance): boolean =>
  top10Exclusions.some(
    (x) =>
      x.relay == null &&
      x.athlete_id === p.athlete_id &&
      x.event_id === p.event_id &&
      x.season === seasonName(p.season) &&
      (x.mark == null || Math.abs(x.mark - p.mark) < 0.005) &&
      (x.date == null || x.date === p.date)
  );

export type PendingTop10 = {
  performance_id: number;
  athlete_id: number;
  name: string;
  event_id: number;
  event_name: string;
  gender: string;
  season: Season;
  mark: number;
  mark_display: string;
  date: string;
  result_link: string | null;
  rank: number; // where it would place
  list_rank: number | null; // the athlete's current place, if on the list
};

let _pending: PendingTop10[] | null = null;

export const pendingTop10 = (): PendingTop10[] => {
  if (_pending) return _pending;
  const athleteById = new Map(athletes.map((a) => [a.athlete_id, a]));
  const best = new Map<string, Performance>(); // athlete|event|season -> best eligible
  for (const p of performances) {
    if (excluded(p)) continue;
    const k = `${p.athlete_id}|${p.event_id}|${p.season}`;
    const cur = best.get(k);
    const hib = higherIsBetterById.get(p.event_id) ?? false;
    if (!cur || (hib ? p.mark > cur.mark : p.mark < cur.mark)) best.set(k, p);
  }
  const out: PendingTop10[] = [];
  for (const p of best.values()) {
    const a = athleteById.get(p.athlete_id);
    if (!a?.sex) continue;
    const season = seasonName(p.season);
    const list = topTenIndex.get(`${p.event_id}|${a.sex}|${season}`);
    if (!list) continue;
    const hib = higherIsBetterById.get(p.event_id) ?? false;
    const better = (x: number, y: number) => (hib ? x > y + 0.005 : x < y - 0.005);
    const mine = list.entries.find((e) => e.athlete_id === p.athlete_id);
    if (mine && !better(p.mark, listMarkValue(mine.mark))) continue; // list is current
    const rank =
      1 +
      list.entries.filter(
        (e) => e.athlete_id !== p.athlete_id && better(listMarkValue(e.mark), p.mark)
      ).length;
    if (rank > 10) continue;
    out.push({
      performance_id: p.performance_id,
      athlete_id: p.athlete_id,
      name: `${a.nickname ?? a.first_name} ${a.last_name}`,
      event_id: p.event_id,
      event_name: list.event_name,
      gender: a.sex,
      season,
      mark: p.mark,
      mark_display: formatMark(p.mark, markKind(p.event_id)),
      date: p.date,
      result_link: p.result_link,
      rank,
      list_rank: mine?.rank ?? null,
    });
  }
  _pending = out.sort((x, y) => y.date.localeCompare(x.date) || x.rank - y.rank);
  return _pending;
};

let _pendingById: Map<number, PendingTop10> | null = null;

/** All-time place of this exact result: its spot on the list if it's the mark
 *  the list has for the athlete, or where it would place if it's a pending
 *  top-10 mark (all_time_pending); otherwise null. */
export const allTimeOf = (
  p: Performance,
  gender: string | null
): { all_time_rank: number | null; all_time_pending: boolean } => {
  _pendingById ??= new Map(pendingTop10().map((x) => [x.performance_id, x]));
  const pending = _pendingById.get(p.performance_id);
  if (pending) return { all_time_rank: pending.rank, all_time_pending: true };
  const credited = listCredit().get(p.performance_id);
  return {
    all_time_rank: credited && credited.gender === gender ? credited.rank : null,
    all_time_pending: false,
  };
};

// The one result each linked list entry is credited to. An athlete can hit
// the same mark more than once (5.25 in 2014 and again in 2015); the list
// names one meet, so only that result is "#N all-time": the one the entry
// links to, else the one on its date(s), else the first time they did it.
let _listCredit: Map<number, { rank: number; gender: string }> | null = null;
const listCredit = () => {
  if (_listCredit) return _listCredit;
  _listCredit = new Map();
  const byKey = new Map<string, Performance[]>();
  for (const p of performances) {
    const k = `${p.athlete_id}|${p.event_id}|${seasonName(p.season)}`;
    (byKey.get(k) ?? byKey.set(k, []).get(k)!).push(p);
  }
  for (const list of topTenIndex.values()) {
    for (const e of list.entries) {
      if (e.athlete_id == null) continue;
      const value = listMarkValue(e.mark);
      const same = (byKey.get(`${e.athlete_id}|${list.event_id}|${list.season}`) ?? [])
        .filter((p) => Math.abs(p.mark - value) < 0.005)
        .sort((x, y) => x.date.localeCompare(y.date) || x.performance_id - y.performance_id);
      const pick =
        (e.link && same.find((p) => p.result_link === e.link)) ||
        (e.date && same.find((p) => p.date >= e.date! && p.date <= (e.date_end ?? e.date!))) ||
        same[0];
      if (pick) _listCredit.set(pick.performance_id, { rank: e.rank, gender: list.gender });
    }
  }
  return _listCredit;
};

// ---- This season's highlights (Home strip) ------------------------------

export type SeasonRecord = {
  event_name: string;
  gender: string; // "m" | "f"
  season: Season;
  relay: boolean;
  name: string; // individual name, or "A, B, C, D" for a relay
  members: RelayMember[] | null;
  athlete_id: number | null;
  mark: string;
  date: string | null; // YYYY-MM-DD; null for relays (tracked by year)
  link: string | null;
};

const entrySeasonYear = (e: TopTenEntry): number | null => {
  if (e.date) {
    const d = new Date(`${e.date}T00:00:00`);
    return Number.isNaN(d.getTime()) ? null : seasonYearOf(d);
  }
  return e.year ?? null;
};

/** School records (all-time #1) set in the current season year, newest first,
 *  plus a count of every top-10 mark from the same season. Both are empty
 *  between seasons — the Home strip hides itself then. */
export const seasonHighlights = (
  now: Date = new Date(),
  year?: number // the competitive year, when the caller rolls it over itself
): { seasonYear: number; records: SeasonRecord[]; topTenCount: number } => {
  const yr = year ?? currentSeasonYear(now);
  const records: SeasonRecord[] = [];
  let topTenCount = 0;

  for (const list of topTen) {
    for (const e of list.entries) {
      if (entrySeasonYear(e) !== yr) continue;
      topTenCount += 1;
      if (e.rank !== 1) continue;
      records.push({
        event_name: list.event_name,
        gender: list.gender,
        season: list.season,
        relay: list.relay,
        name: e.name ?? (e.members ?? []).map((m) => m.name).join(", "),
        members: e.members ?? null,
        athlete_id: e.athlete_id ?? null,
        mark: e.mark,
        date: e.date ?? null,
        link: e.link ?? null,
      });
    }
  }

  records.sort(
    (a, b) =>
      (b.date ?? "").localeCompare(a.date ?? "") ||
      a.event_name.localeCompare(b.event_name)
  );
  return { seasonYear: yr, records, topTenCount };
};
