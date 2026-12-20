// Build-time data access for the static site. Everything here is read from the
// JSON files in /data, which the scraper (scraper/load.py) regenerates. No
// database and no network at request time — pages import these helpers and Next
// prerenders every route.

import athletesJson from "@/data/athletes.json";
import eventsJson from "@/data/events.json";
import performancesJson from "@/data/performances.json";
import standardsJson from "@/data/qualifying_standards.json";
import postsJson from "@/data/blog_posts.json";
import topTenJson from "@/data/top10.json";
import coachesJson from "@/data/coaches.json";
import alumniJson from "@/data/alumni.json";
import meetTracksJson from "@/data/meet_tracks.json";
import top10ExclusionsJson from "@/data/top10_exclusions.json";
import scheduleJson from "@/data/schedule.json";
import relaysJson from "@/data/relays.json";
import type { LinkedMeet, Schedule } from "./schedule";
import { alumniLabel, isFormerAthlete } from "./athlete";
import { seasonYearOf, currentSeasonYear } from "./season";
import { formatMark, listMarkValue, markKind } from "./format";
import { championshipOf } from "./champMeet";
import { clubRecords as clubRecordsRaw, type ClubRecord } from "./clubRecords";

// Re-exported so existing server-side imports keep working. Client components
// import these straight from "@/lib/athlete" / "@/lib/season" instead, so they
// don't drag this module's JSON into their bundle.
export { alumniLabel, isFormerAthlete, seasonYearOf };

export type Athlete = {
  athlete_id: number;
  first_name: string;
  last_name: string;
  year: number;
  sex: string | null;
  active: boolean;
  nickname: string | null;
  bio: string | null;
  image_path: string | null;
  graduation_year: number | null;
  awards: string[];
  // former athletes only, hand-set in athletes.json:
  // "graduated" | "left" | "transferred" | null
  status: string | null;
};


export type EventInfo = {
  event_id: number;
  event_name: string;
  event_season: string; // "Indoor" | "Outdoor" | "Both"
  higher_is_better: boolean; // jumps / throws / multis; false for races
};

export type Performance = {
  performance_id: number;
  athlete_id: number;
  event_id: number;
  mark: number;
  season: string; // "i" | "o"
  date: string; // YYYY-MM-DD
  result_link: string | null;
  // finishing place from the athlete's TFRRS "Meet Results" tab, and the
  // round it was in ("F" final, "P" prelim, ...; null when TFRRS gives none).
  // null for results scraped before places were read and for list marks.
  place: number | null;
  round: string | null;
  is_personal_best: boolean;
  is_collegiate_best: boolean;
  is_overall_best: boolean;
  is_season_best: boolean;
  // "list": a top-10 list mark from a meet that isn't on TFRRS
  // (scraper/list_marks.csv). No result link.
  source?: "list";
};

export type QualifyingStandard = {
  event_id: number;
  gender: string;
  season: string;
  mac_qualifying_standard: number | null;
  aartfc_qualifying_standard: number | null;
  // Indoor events where a banked track has its own (faster) standard. A
  // banked mark must beat these; a flat (or unknown-track) mark the two above.
  mac_banked_standard?: number | null;
  aartfc_banked_standard?: number | null;
};

export type BlogPost = {
  post_id: number;
  title: string;
  subheading: string;
  body: string;
  author: string;
  created_on: string;
};

// Program history (hand-maintained; see data/README.md) — coaches.json / alumni.json
export type CoachAssistant = {
  name: string;
  years_label: string;
  bio: string | null;
  athlete_id?: number; // a former Stevens athlete: links to their profile
};

export type Coach = {
  coach_id: number;
  name: string;
  start_year: number;
  start_year_approximate: boolean;
  end_year: number | null;
  end_year_approximate: boolean;
  role: string;
  note: string;
  research_note: string;
  athlete_id: number | null;
  assistants?: CoachAssistant[];
};

export type NotableAlumnus = {
  alumnus_id: number;
  name: string;
  sort_year: number;
  years_label: string;
  note: string;
  research_note: string;
  athlete_id: number | null;
};

// `sex` is stored "M"/"F" but every comparison (filters, top10.json,
// qualifying_standards.json, the dropdowns) uses "m"/"f" — normalise on load.
export const athletes = (athletesJson as unknown as Athlete[]).map((a) => ({
  ...a,
  sex: a.sex ? a.sex.toLowerCase() : null,
}));
export const events = eventsJson as unknown as EventInfo[];
export const performances = performancesJson as unknown as Performance[];

// Castle Point Racing records show a linked athlete's profile name (TFRRS name
// + optional nickname), like the top-10 lists, so a name is managed in one
// place. The stored `name` is the fallback for unlinked holders. Server-side:
// the records board and the search palette get this list as a prop.
export const clubRecords: ClubRecord[] = (() => {
  const byId = new Map(athletes.map((a) => [a.athlete_id, a]));
  return clubRecordsRaw.map((r) => {
    const a = r.athlete_id != null ? byId.get(r.athlete_id) : undefined;
    return a ? { ...r, name: `${a.nickname || a.first_name} ${a.last_name}` } : r;
  });
})();
export const qualifyingStandards = standardsJson as unknown as QualifyingStandard[];
export const blogPosts = postsJson as unknown as BlogPost[];
export const coaches = coachesJson as unknown as Coach[];
export const notableAlumni = alumniJson as unknown as NotableAlumnus[];

/** The most recent result date in the dataset — "results current as of …". */
export const latestMarkDate = (): string | null => {
  let d: string | null = null;
  for (const p of performances) if (d === null || p.date > d) d = p.date;
  return d;
};

const eventNameById = new Map(events.map((e) => [e.event_id, e.event_name]));
const higherIsBetterById = new Map(events.map((e) => [e.event_id, e.higher_is_better]));

// Canonical meet running order: track short->long, then hurdles, then the
// steeple, then the field events (jumps, throws) and finally the multis.
// events.json's ids are almost this order already; this list also slots the
// few out-of-sequence add-ons (55 / 300 / 500 m, 55 H) into their real place.
const EVENT_ORDER = new Map<number, number>(
  [
    1, 32, 2, 3, 30, 4, 31, 5, 6, 7, 8, 9, 10, 11, 12, 13, 33, 14, 15, 16, 17,
    18, 19, 20, 21, 22, 23, 24, 25, 26, 27, 28, 29,
  ].map((id, i) => [id, i])
);
const eventOrder = (id: number): number => EVENT_ORDER.get(id) ?? 99;

const byName = (a: { last_name: string; first_name: string }, b: typeof a) =>
  a.last_name.localeCompare(b.last_name) || a.first_name.localeCompare(b.first_name);

export const activeAthletes = (): Athlete[] =>
  athletes.filter((a) => !isFormerAthlete(a)).sort(byName);

export const getAthlete = (id: number): Athlete | null =>
  athletes.find((a) => a.athlete_id === id) ?? null;

export type PickerAthlete = Pick<
  Athlete,
  | "athlete_id"
  | "first_name"
  | "last_name"
  | "nickname"
  | "active"
  | "status"
  | "image_path"
>;

const toPicker = ({
  athlete_id,
  first_name,
  last_name,
  nickname,
  active,
  status,
  image_path,
}: Athlete): PickerAthlete => ({
  athlete_id,
  first_name,
  last_name,
  nickname,
  active,
  status,
  image_path,
});

// Everyone, current team first then former athletes — each block alphabetical.
export const athletePickerList = (): PickerAthlete[] =>
  [...athletes]
    .sort(
      (a, b) => Number(isFormerAthlete(a)) - Number(isFormerAthlete(b)) || byName(a, b)
    )
    .map(toPicker);

/** Previous / next athlete in the roster order (wraps around). */
export const adjacentActiveAthletes = (
  id: number
): { prev: PickerAthlete | null; next: PickerAthlete | null } => {
  const list = activeAthletes();
  const i = list.findIndex((a) => a.athlete_id === id);
  if (i === -1 || list.length < 2) return { prev: null, next: null };
  return {
    prev: toPicker(list[(i - 1 + list.length) % list.length]),
    next: toPicker(list[(i + 1) % list.length]),
  };
};

export type ProgressionPerformance = Performance & {
  event_name: string;
  higher_is_better: boolean;
};

export const progressionForAthlete = (id: number): ProgressionPerformance[] =>
  performances
    .filter((p) => p.athlete_id === id)
    .map((p) => ({
      ...p,
      event_name: eventNameById.get(p.event_id) ?? String(p.event_id),
      higher_is_better: higherIsBetterById.get(p.event_id) ?? false,
    }))
    .sort((a, b) => a.date.localeCompare(b.date));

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

// ---- Indoor track type (banked / flat) ---------------------------------------
// data/meet_tracks.json, written by scraper/track_types.py from the "200m
// (Banked)" / "200m (Flat)" line on each TFRRS meet page. Keyed by meet id.
type MeetTrack = { track: "banked" | "flat" | null; size: number | null; meet: string };
const meetTracks = meetTracksJson as unknown as Record<string, MeetTrack>;
const MEET_ID_RE = /tfrrs\.org\/results\/(\d+)\//;

/** true when this is an indoor mark from a meet TFRRS lists as banked. */
const isBanked = (p: Pick<Performance, "season" | "result_link">): boolean => {
  if (p.season !== "i" || !p.result_link) return false;
  const id = MEET_ID_RE.exec(p.result_link)?.[1];
  return id != null && meetTracks[id]?.track === "banked";
};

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

// ---- Blog ------------------------------------------------------------------
export const sortedPosts = (): BlogPost[] =>
  [...blogPosts].sort((a, b) => b.created_on.localeCompare(a.created_on));

export const getPost = (id: number): BlogPost | null =>
  blogPosts.find((p) => p.post_id === id) ?? null;

// ---- Program history --------------------------------------------------------
// Most recent first — visitors care about the current/last coach more than
// the earliest one, and it puts the still-active entry at the top.
export const sortedCoaches = (): Coach[] =>
  [...coaches].sort((a, b) => b.start_year - a.start_year);

export const sortedAlumni = (): NotableAlumnus[] =>
  [...notableAlumni].sort((a, b) => a.sort_year - b.sort_year);

// ---- Season -----------------------------------------------------------------
export type Season = "indoor" | "outdoor";

export const seasonName = (flag: string): Season =>
  flag === "i" ? "indoor" : "outdoor";

// Which season the events page defaults to. Indoor from the start of the
// academic year (Sept, the pre-season, when indoor is next up) through Feb;
// March on (including the outdoor openers) defaults to outdoor.
export const currentSeason = (date: Date = new Date()): Season =>
  [8, 9, 10, 11, 0, 1].includes(date.getMonth()) ? "indoor" : "outdoor";

// ---- Official all-time top-10 lists ---------------------------------------
// Hand-maintained (data/top10.json). Includes events and athletes not in the
// scraped data (alumni, relays), so this — not the scraped performances — is
// the source of truth for "team rank". See data/README.md.

type RelayMember = {
  name: string;
  athlete_id: number | null; // links to /athlete/<id> when the leg is in the system
};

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
const top10Exclusions = top10ExclusionsJson as unknown as Top10Exclusion[];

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
const allTimeOf = (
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
  now: Date = new Date()
): { seasonYear: number; records: SeasonRecord[]; topTenCount: number } => {
  const yr = currentSeasonYear(now);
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

// ---- Meets ---------------------------------------------------------------
// Every meet Stevens has results from, recovered from the TFRRS results-page
// link carried on each performance:
//   tfrrs.org/results/<meetId>/<resultId>/<Meet_Name_Slug>/<Event-Slug>
// The <meetId> groups all of a meet's events; the name slug gives a readable
// title. In the scraped data each meet id maps to a single date.

const MEET_LINK_RE = /tfrrs\.org\/results\/(\d+)\/\d+\/([^/]+)\//;

const cleanMeetName = (rawSlug: string): string =>
  decodeURIComponent(rawSlug)
    .replace(/_/g, " ")
    .replace(/\s+/g, " ")
    .replace(/\bTF\b/g, "Track & Field") // TFRRS abbreviates "Track & Field"
    .replace(/\bTrack Field\b/g, "Track & Field") // the "&" is dropped in some
    .trim();

const meetSlug = (meetId: string, name: string): string =>
  `${meetId}-${name
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")}`;

/** Meet identity for one performance's results link, or null if it doesn't
 *  point at a TFRRS meet result. */
export const parseMeetLink = (
  link: string | null | undefined
): { meetId: string; name: string; slug: string } | null => {
  const m = link?.match(MEET_LINK_RE);
  if (!m) return null;
  const name = cleanMeetName(m[2]);
  return { meetId: m[1], name, slug: meetSlug(m[1], name) };
};

export type MeetResult = {
  performance_id: number;
  athlete_id: number;
  athlete_name: string;
  sex: string | null;
  event_id: number;
  event_name: string;
  higher_is_better: boolean;
  mark: number;
  season: string; // "i" | "o"
  pb_mark: number | null;
  is_personal_best: boolean;
  is_season_best: boolean;
  is_overall_best: boolean;
  team_rank: number | null; // all-time team-list place for the event/season
  all_time_rank: number | null; // this result's place on that list (see allTimeRankOf)
  all_time_pending: boolean; // ...and it's not on the list yet
  result_link: string | null;
  place: number | null; // see LogRow.place
  prelim: boolean;
  round: string | null; // this row's own round ("F" / "P" / null)
};

export type Meet = {
  slug: string;
  meet_id: string;
  name: string;
  date: string; // YYYY-MM-DD
  tfrrs_url: string;
  result_count: number;
  athlete_count: number;
  event_count: number;
  results: MeetResult[];
};

let _meets: Meet[] | null = null;

export const allMeets = (): Meet[] => {
  if (_meets) return _meets;

  const athleteById = new Map(athletes.map((a) => [a.athlete_id, a]));
  const pbByKey = new Map<string, number>();
  for (const p of performances) {
    if (p.is_personal_best) pbByKey.set(`${p.athlete_id}|${p.event_id}`, p.mark);
  }

  const groups = new Map<
    string,
    { meet_id: string; rawSlug: string; date: string; results: MeetResult[] }
  >();

  for (const p of performances) {
    const m = p.result_link?.match(MEET_LINK_RE);
    if (!m) continue;
    const [, meetId, rawSlug] = m;

    let g = groups.get(meetId);
    if (!g) {
      g = { meet_id: meetId, rawSlug, date: p.date, results: [] };
      groups.set(meetId, g);
    }
    if (p.date < g.date) g.date = p.date; // defensive; data has one date per meet

    const a = athleteById.get(p.athlete_id);
    g.results.push({
      performance_id: p.performance_id,
      athlete_id: p.athlete_id,
      athlete_name: a
        ? `${a.nickname ?? a.first_name} ${a.last_name}`
        : String(p.athlete_id),
      sex: a?.sex ?? null,
      event_id: p.event_id,
      event_name: eventNameById.get(p.event_id) ?? String(p.event_id),
      higher_is_better: higherIsBetterById.get(p.event_id) ?? false,
      mark: p.mark,
      season: p.season,
      pb_mark: pbByKey.get(`${p.athlete_id}|${p.event_id}`) ?? null,
      is_personal_best: p.is_personal_best,
      is_season_best: p.is_season_best,
      is_overall_best: p.is_overall_best,
      team_rank: teamRank(
        p.athlete_id,
        p.event_id,
        seasonName(p.season),
        a?.sex ?? null
      ),
      ...allTimeOf(p, a?.sex ?? null),
      result_link: p.result_link,
      place: p.place,
      prelim: p.round === "P",
      round: p.round,
    });
  }

  _meets = Array.from(groups.values())
    .map((g) => {
      const name = cleanMeetName(g.rawSlug);
      // One row per athlete per event: at championship meets TFRRS records a
      // separate mark for prelims and finals, and a "how did we do" recap wants
      // the athlete's best mark from the meet, not every round. Keep the best
      // mark's row but carry any best-flag that landed on another round.
      const best = new Map<string, MeetResult>();
      const rounds = new Map<string, MeetResult[]>();
      for (const r of g.results) {
        const rk = `${r.athlete_id}|${r.event_id}`;
        rounds.set(rk, [...(rounds.get(rk) ?? []), r]);
      }
      for (const r of g.results) {
        const k = `${r.athlete_id}|${r.event_id}`;
        const cur = best.get(k);
        const better =
          !cur || (r.higher_is_better ? r.mark > cur.mark : r.mark < cur.mark);
        const keep = better ? r : cur!;
        const drop = better ? cur : r;
        best.set(k, {
          ...keep,
          is_personal_best: keep.is_personal_best || !!drop?.is_personal_best,
          is_season_best: keep.is_season_best || !!drop?.is_season_best,
          is_overall_best: keep.is_overall_best || !!drop?.is_overall_best,
        });
      }
      // the place shown is the final's, whichever round had the best mark
      for (const [k, r] of best) {
        const placed = rounds.get(k)!.filter((x) => x.place != null);
        const fin = placed.filter((x) => x.round !== "P").sort((x, y) => x.place! - y.place!)[0];
        const pre = placed.sort((x, y) => x.place! - y.place!)[0];
        const use = fin ?? pre;
        best.set(k, { ...r, place: use?.place ?? null, prelim: !fin && !!pre });
      }
      const results = Array.from(best.values());
      return {
        slug: meetSlug(g.meet_id, name),
        meet_id: g.meet_id,
        name,
        date: g.date,
        tfrrs_url: `https://www.tfrrs.org/results/${g.meet_id}`,
        result_count: results.length,
        athlete_count: new Set(results.map((r) => r.athlete_id)).size,
        event_count: new Set(results.map((r) => r.event_id)).size,
        results,
      };
    })
    .sort((a, b) => b.date.localeCompare(a.date) || a.name.localeCompare(b.name));

  return _meets;
};

let _meetIdx: Map<string, Meet> | null = null;

export const meetBySlug = (slug: string): Meet | null => {
  if (!_meetIdx) _meetIdx = new Map(allMeets().map((m) => [m.slug, m]));
  return _meetIdx.get(slug) ?? null;
};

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
            ? { name: `${a.nickname ?? a.first_name} ${a.last_name}`, athlete_id: a.athlete_id }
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

  const scoreOf = new Map(
    rowsAt(allMeets().filter((m) => recent.has(m.meet_id))).map((r) => [
      `${r.athlete_id}|${r.event_id}|${r.meet_id}`,
      highlightScore(r),
    ])
  );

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
        meet: meet ? { name: meet.name, slug: meet.slug } : null,
        highlight: (meet && scoreOf.get(`${p.athlete_id}|${p.event_id}|${meet.meetId}`)) || 0,
      };
    });
};

// ---- Results log (athlete profile) ----------------------------------------
// Every meet an athlete competed in, newest season first. Built here (server)
// so the profile's client code never imports lib/data. Badges are worked out
// "at the time": a PB is a mark better than every earlier mark in the event
// (a first time in an event is a PB), an SB better than every earlier mark
// that season (a season's first mark is an SB). Each is "current" if it's
// still the best (the athlete's PB now / that season's best) or "past" if it
// was later beaten, so an old PB still reads as one, but differently.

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
      pb_delta: pb && prev != null ? Math.abs(p.mark - prev) : null,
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
      r.off_pb = r.pb === "current" || gap < 0.005 ? null : gap;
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

// ---- Schedule (stevensducks.com) -------------------------------------------
// data/schedule.json lists the season's meets as the athletics site names
// them; each finished one is linked here to our meet page(s) for it. TFRRS
// often dates a two-day meet by its last day and names it differently
// ("Crowell Invitational & Multi" vs "Army Crowell Invitational"), so a
// match needs a date within a day of the schedule's and, when two meets are
// that close, the most shared words in the name.

export const schedule = scheduleJson as unknown as Schedule;

const GENERIC = new Set(
  "the and of at invitational invite inv meet open classic college university indoor outdoor track field championships championship multi tf t f".split(" ")
);
const nameWords = (name: string) =>
  new Set(
    name
      .toLowerCase()
      .split(/[^a-z0-9]+/)
      .filter((w) => w && !GENERIC.has(w) && !/^\d+$/.test(w))
  );
const shiftDay = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

let _linked: LinkedMeet[] | null = null;

export const linkedSchedule = (): LinkedMeet[] => {
  if (_linked) return _linked;
  const out: LinkedMeet[] = schedule.meets.map((m) => ({ ...m, results: [] }));
  for (const meet of allMeets()) {
    const near = out.filter(
      (m) => meet.date >= shiftDay(m.start, -1) && meet.date <= shiftDay(m.end, 1)
    );
    if (near.length === 0) continue;
    const words = nameWords(meet.name);
    const scored = near
      .map((m) => ({ m, score: [...nameWords(m.name)].filter((w) => words.has(w)).length }))
      .sort((a, b) => b.score - a.score);
    // one candidate: take it; several: only a clear name match
    const pick =
      near.length === 1
        ? scored[0].m
        : scored[0].score > 0 && scored[0].score > (scored[1]?.score ?? 0)
          ? scored[0].m
          : null;
    pick?.results.push({ name: meet.name, slug: meet.slug });
  }
  _linked = out;
  return out;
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
 *  RSS feed's items. Keyed by the week's Sunday, so a week's item keeps its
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
    const name = `${a.nickname ?? a.first_name} ${a.last_name}`;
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
    const title = won(
      championshipOf(r.meet_name, r.season)?.label ?? null,
      r.place,
      !!r.round && !/^f/i.test(r.round)
    );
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
