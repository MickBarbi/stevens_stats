// Every Stevens relay, and each relay's all-time place.
// Part of lib/data: read at build time, server only (see index.ts).

import relaysJson from "@/data/relays.json";
import { seasonYearOf } from "../season";
import { listMarkValue } from "../format";
import { type RelayMember, type Season, athletes, seasonName } from "./core";
import { meetBySlug, parseMeetLink } from "./meets";
import { type TopTenList, top10Exclusions, topTen } from "./topTen";
import { profileName } from "../athlete";

// ---- Relays ---------------------------------------------------------------
// Stevens relays from TFRRS meet pages (scraper/relays.py -> data/relays.json;
// athlete pages don't list relays). One row per team per round.
//
// All-time lists count relays one per season: a season (indoor or outdoor,
// one year) puts at most one team on a list, its fastest, whoever ran it.
// So only a season's fastest relay can have an all-time place: the list's
// entry for that year if it's the same mark, or where it would place
// ("pending") if it's faster than what the list has for that year.

type RelayRaw = {
  event: string;
  gender: string;
  team: string | null;
  mark: number;
  place: number | null;
  round: string | null;
  legs: { name: string; athlete_id: number | null }[];
  link: string;
};
type RelayMeetRaw = { meet: string; date: string; season: string; relays: RelayRaw[] };

export type RelayResult = {
  key: string; // unique: meet, gender, event, team, round
  meet_id: string;
  meet_name: string;
  meet_slug: string | null;
  date: string; // the meet's first day
  season: string; // "i" | "o"
  season_year: number;
  event: string; // "4x400 Relay"
  gender: string; // "m" | "f"
  team: string | null; // "A" / "B" when Stevens ran more than one
  round: string | null; // "Prelims" / "Finals" when there were rounds
  mark: number; // seconds
  place: number | null;
  legs: RelayMember[]; // running order; athlete_id only when they have a profile
  link: string; // the TFRRS event page
  season_best: boolean; // the season's fastest Stevens team in this relay
  all_time_rank: number | null;
  all_time_pending: boolean; // a top-10 time the list doesn't have yet
};

const relayListIndex = new Map<string, TopTenList>();
for (const list of topTen) {
  if (list.relay) relayListIndex.set(`${list.event_name}|${list.gender}|${list.season}`, list);
}
export const relayList = (event: string, gender: string, season: Season) =>
  relayListIndex.get(`${event}|${gender}|${season}`) ?? null;

let _relays: RelayResult[] | null = null;

/** Every Stevens relay, newest first (then men, then event order). */
export const relayResults = (): RelayResult[] => {
  if (_relays) return _relays;
  const byId = new Map(athletes.map((a) => [a.athlete_id, a]));
  const out: RelayResult[] = [];
  for (const [meet_id, m] of Object.entries(relaysJson as unknown as Record<string, RelayMeetRaw>)) {
    const meet = parseMeetLink(m.relays[0]?.link);
    for (const r of m.relays) {
      out.push({
        key: [meet_id, r.gender, r.event, r.team ?? "", r.round ?? ""].join("|"),
        meet_id,
        meet_name: meet?.name ?? m.meet,
        meet_slug: meet && meetBySlug(meet.slug) ? meet.slug : null,
        date: m.date,
        season: m.season,
        season_year: seasonYearOf(new Date(`${m.date}T00:00:00`)),
        event: r.event,
        gender: r.gender,
        team: r.team,
        round: r.round,
        mark: r.mark,
        place: r.place,
        legs: r.legs.map((l) => {
          const a = l.athlete_id != null ? byId.get(l.athlete_id) : undefined;
          return a
            ? { name: profileName(a), athlete_id: a.athlete_id }
            : { name: l.name, athlete_id: null };
        }),
        link: r.link,
        season_best: false,
        all_time_rank: null,
        all_time_pending: false,
      });
    }
  }

  // one per season: the fastest team of each relay x gender x season x year
  // (relay times that don't count are in top10_exclusions.json)
  const relayExcluded = (r: RelayResult) =>
    top10Exclusions.some(
      (x) =>
        x.relay === r.event &&
        x.gender === r.gender &&
        x.season === seasonName(r.season) &&
        (x.mark == null || Math.abs(x.mark - r.mark) < 0.005) &&
        (x.date == null || x.date === r.date)
    );
  const fastest = new Map<string, RelayResult>();
  for (const r of out) {
    if (relayExcluded(r)) continue;
    const k = `${r.event}|${r.gender}|${r.season}|${r.season_year}`;
    const cur = fastest.get(k);
    if (!cur || r.mark < cur.mark) fastest.set(k, r);
  }
  for (const r of fastest.values()) {
    r.season_best = true;
    const list = relayList(r.event, r.gender, seasonName(r.season));
    if (!list) continue;
    const mine = list.entries.find((e) => e.year === r.season_year);
    const listed = mine ? listMarkValue(mine.mark) : null;
    if (listed != null && Math.abs(r.mark - listed) <= 0.03) {
      r.all_time_rank = mine!.rank; // the list's entry for this season
      continue;
    }
    if (listed != null && r.mark > listed) continue; // the list has a faster one (not on TFRRS)
    const rank =
      1 +
      list.entries.filter(
        (e) => e.year !== r.season_year && listMarkValue(e.mark) < r.mark - 0.005
      ).length;
    if (rank <= 10) {
      r.all_time_rank = rank;
      r.all_time_pending = true;
    }
  }

  _relays = out.sort(
    (a, b) =>
      b.date.localeCompare(a.date) ||
      a.gender.localeCompare(b.gender) * -1 || // men first, like the meet pages
      relayOrder(a.event) - relayOrder(b.event) ||
      (a.team ?? "").localeCompare(b.team ?? "") ||
      (a.round === "Finals" ? -1 : 0) - (b.round === "Finals" ? -1 : 0)
  );
  return _relays;
};

export const relaysForMeet = (meetId: string): RelayResult[] =>
  relayResults().filter((r) => r.meet_id === meetId);

export const relaysForAthlete = (id: number): RelayResult[] =>
  relayResults().filter((r) => r.legs.some((l) => l.athlete_id === id));

export type RelayBest = {
  event: string;
  mark: number; // fastest relay they've been on, indoor or out
  link: string | null; // TFRRS page (null when the time is only on the list)
  seasons: {
    season: Season;
    mark: number;
    link: string | null;
    rank: number | null; // all-time place of their best team on that list
    pending: boolean;
  }[];
};

const relayOrder = (e: string) => {
  const n = e.match(/^4x(\d+)/);
  return n ? Number(n[1]) : e.startsWith("Distance") ? 5000 : 9000;
};

/** The profile's relay tiles: per relay, the fastest team the athlete was on,
 *  indoor and outdoor, with its all-time place. Built from both the scraped
 *  relays and the lists, so a relay from before TFRRS still shows. */
export const relayBestsFor = (id: number): RelayBest[] => {
  const byEvent = new Map<string, RelayBest>();
  const seasonRow = (event: string, season: Season) => {
    let b = byEvent.get(event);
    if (!b) byEvent.set(event, (b = { event, mark: Infinity, link: null, seasons: [] }));
    let s = b.seasons.find((x) => x.season === season);
    if (!s) b.seasons.push((s = { season, mark: Infinity, link: null, rank: null, pending: false }));
    return s;
  };
  for (const r of relaysForAthlete(id)) {
    const s = seasonRow(r.event, seasonName(r.season));
    if (r.mark < s.mark) Object.assign(s, { mark: r.mark, link: r.link });
    if (r.all_time_rank != null && (s.rank == null || r.all_time_rank < s.rank))
      Object.assign(s, { rank: r.all_time_rank, pending: r.all_time_pending });
  }
  for (const p of relayListPlaces(id)) {
    const s = seasonRow(p.event, p.season);
    const v = listMarkValue(p.mark);
    if (v < s.mark - 0.005) Object.assign(s, { mark: v, link: null });
    if (s.rank == null || p.rank < s.rank) Object.assign(s, { rank: p.rank, pending: false });
  }
  for (const b of byEvent.values()) {
    b.seasons.sort((x, y) => (x.season === "indoor" ? -1 : 1) - (y.season === "indoor" ? -1 : 1));
    const best = b.seasons.reduce((x, y) => (y.mark < x.mark ? y : x));
    b.mark = best.mark;
    b.link = best.link;
  }
  return [...byEvent.values()].sort((x, y) => relayOrder(x.event) - relayOrder(y.event));
};

/** An athlete's places on the all-time relay lists, from the lists themselves
 *  (so relays from before TFRRS count too): best place per relay x season. */
const relayListPlaces = (
  id: number
): { event: string; season: Season; rank: number; mark: string; year: number | null }[] => {
  const best = new Map<string, { event: string; season: Season; rank: number; mark: string; year: number | null }>();
  for (const list of relayListIndex.values()) {
    for (const e of list.entries) {
      if (!(e.members ?? []).some((m) => m.athlete_id === id)) continue;
      const k = `${list.event_name}|${list.season}`;
      const cur = best.get(k);
      if (!cur || e.rank < cur.rank)
        best.set(k, { event: list.event_name, season: list.season, rank: e.rank, mark: e.mark, year: e.year ?? null });
    }
  }
  return [...best.values()];
};
