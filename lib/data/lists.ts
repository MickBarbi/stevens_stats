// The roster cards and the events page leaderboards.
// Part of lib/data: read at build time, server only (see index.ts).

import { isFormerAthlete } from "../athlete";
import { currentSeasonYear } from "../season";
import { type Athlete, type EventInfo, type Performance, activeAthletes, athletes, byName, eventNameById, events, higherIsBetterById, performances } from "./core";
import { isBanked } from "./meets";
import { teamRank } from "./topTen";

// ---- Roster cards -----------------------------------------------------------
// One entry per active athlete, carrying just what the roster card needs:
// the events they're known for, their PB in each event (for the "filter by
// event" mini-leaderboard), and whether their most recent result was a best.

type RosterMark = { event_id: number; mark: number };

export type RosterEntry = {
  athlete: Athlete;
  specialties: { event_id: number; event_name: string }[];
  recentBest: boolean;
  marks: RosterMark[];
};

export const rosterEntries = (): RosterEntry[] => {
  const byAthlete = new Map<number, Performance[]>();
  for (const p of performances) {
    const arr = byAthlete.get(p.athlete_id);
    if (arr) arr.push(p);
    else byAthlete.set(p.athlete_id, [p]);
  }

  // everyone — the roster page filters current / alumni / all
  return [...athletes].sort(byName).map((athlete) => {
    const ps = byAthlete.get(athlete.athlete_id) ?? [];

    const count = new Map<number, number>();
    for (const p of ps) count.set(p.event_id, (count.get(p.event_id) ?? 0) + 1);
    const specialties = Array.from(count.entries())
      .sort((a, b) => b[1] - a[1] || a[0] - b[0])
      .slice(0, 3)
      .map(([event_id]) => ({
        event_id,
        event_name: eventNameById.get(event_id) ?? String(event_id),
      }));

    const marks: RosterMark[] = ps
      .filter((p) => p.is_personal_best)
      .map((p) => ({ event_id: p.event_id, mark: p.mark }));

    // "on a high note" — a current athlete whose most recent result was a
    // lifetime PB. Not meaningful for alumni (their career already ended).
    let recentBest = false;
    if (!isFormerAthlete(athlete) && ps.length) {
      const latest = ps.reduce((a, b) => (b.date > a.date ? b : a));
      recentBest = latest.is_personal_best;
    }

    return { athlete, specialties, recentBest, marks };
  });
};

// ---- Events leaderboard -------------------------------------------------------
// One row per athlete per event, carrying only the marks the events page shows.
// Built from the flagged performances; indoor vs. outdoor comes from each row's
// own `season`.

export type BestCell = {
  mark: number;
  date: string;
  result_link: string | null;
  banked?: true; // indoor mark on a banked track (absent = flat or unknown)
} | null;

// Indoor bests split by track type, for banked/flat qualifying standards.
// "flat" includes marks whose track TFRRS didn't state.
type IndoorSplit = {
  flat: BestCell;
  banked: BestCell;
  season_flat: BestCell;
  season_banked: BestCell;
};

export type LeaderboardRow = {
  athlete_id: number;
  first_name: string;
  last_name: string;
  nickname: string | null;
  sex: string | null;
  indoor_best: BestCell;
  outdoor_best: BestCell;
  indoor_season_best: BestCell;
  outdoor_season_best: BestCell;
  collegiate_best: BestCell;
  personal_best: BestCell;
  // all-time team-list place for this event, precomputed so the client page
  // doesn't need teamRank() (and this module's data) in its bundle
  rank_indoor: number | null;
  rank_outdoor: number | null;
  indoor_split: IndoorSplit | null;
};

export type LeaderboardEvent = EventInfo & { rows: LeaderboardRow[] };

const cell = (p: Performance): BestCell => ({
  mark: p.mark,
  date: p.date,
  result_link: p.result_link,
  ...(isBanked(p) ? { banked: true as const } : {}),
});

export const eventLeaderboard = (): LeaderboardEvent[] => {
  const activeIds = new Set(activeAthletes().map((a) => a.athlete_id));
  const athleteById = new Map(athletes.map((a) => [a.athlete_id, a]));
  const groups = new Map<number, LeaderboardEvent>();

  for (const p of performances) {
    if (!activeIds.has(p.athlete_id)) continue;
    if (
      !p.is_overall_best &&
      !p.is_season_best &&
      !p.is_collegiate_best &&
      !p.is_personal_best
    ) {
      continue;
    }

    let group = groups.get(p.event_id);
    if (!group) {
      const info = eventNameById.has(p.event_id)
        ? events.find((e) => e.event_id === p.event_id)!
        : {
            event_id: p.event_id,
            event_name: String(p.event_id),
            event_season: "Both",
            higher_is_better: false,
          };
      group = { ...info, rows: [] };
      groups.set(p.event_id, group);
    }

    let row = group.rows.find((r) => r.athlete_id === p.athlete_id);
    if (!row) {
      const a = athleteById.get(p.athlete_id)!;
      row = {
        athlete_id: a.athlete_id,
        first_name: a.first_name,
        last_name: a.last_name,
        nickname: a.nickname,
        sex: a.sex,
        indoor_best: null,
        outdoor_best: null,
        indoor_season_best: null,
        outdoor_season_best: null,
        collegiate_best: null,
        personal_best: null,
        rank_indoor: null,
        rank_outdoor: null,
        indoor_split: null,
      };
      group.rows.push(row);
    }

    const indoor = p.season === "i";
    if (p.is_overall_best) row[indoor ? "indoor_best" : "outdoor_best"] = cell(p);
    if (p.is_season_best) row[indoor ? "indoor_season_best" : "outdoor_season_best"] = cell(p);
    if (p.is_collegiate_best) row.collegiate_best = cell(p);
    if (p.is_personal_best) row.personal_best = cell(p);
  }

  // Second pass over every indoor mark (not just the flagged bests): an
  // athlete's best banked and best flat mark can both matter for qualifying,
  // and the slower of the two is never flagged as a best.
  const seasonStart = `${currentSeasonYear() - 1}-09-01`; // mirrors load.py's cutoff
  for (const p of performances) {
    if (p.season !== "i" || !activeIds.has(p.athlete_id)) continue;
    const row = groups.get(p.event_id)?.rows.find((r) => r.athlete_id === p.athlete_id);
    if (!row) continue;
    const hib = higherIsBetterById.get(p.event_id) ?? false;
    const better = (c: BestCell) => !c || (hib ? p.mark > c.mark : p.mark < c.mark);
    const split = (row.indoor_split ??= {
      flat: null,
      banked: null,
      season_flat: null,
      season_banked: null,
    });
    const banked = isBanked(p);
    const all = banked ? "banked" : "flat";
    const ssn = banked ? "season_banked" : "season_flat";
    if (better(split[all])) split[all] = cell(p);
    if (p.date >= seasonStart && better(split[ssn])) split[ssn] = cell(p);
  }

  const out = Array.from(groups.values()).sort((a, b) => a.event_id - b.event_id);
  for (const group of out) {
    for (const row of group.rows) {
      row.rank_indoor = teamRank(row.athlete_id, group.event_id, "indoor", row.sex);
      row.rank_outdoor = teamRank(row.athlete_id, group.event_id, "outdoor", row.sex);
    }
  }
  return out;
};
