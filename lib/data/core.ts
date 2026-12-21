// The raw data (data/*.json) and its types, the event lookups every other
// module shares, athlete lookups, seasons, and an athlete's progression.
// Part of lib/data: read at build time, server only (see index.ts).

import "server-only"; // a client component importing a value from here fails the build

import athletesJson from "@/data/athletes.json";
import eventsJson from "@/data/events.json";
import performancesJson from "@/data/performances.json";
import standardsJson from "@/data/qualifying_standards.json";
import postsJson from "@/data/blog_posts.json";
import coachesJson from "@/data/coaches.json";
import alumniJson from "@/data/alumni.json";
import { isFormerAthlete } from "../athlete";
import { clubRecords as clubRecordsRaw, type ClubRecord } from "../clubRecords";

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
  // runs cross country only (no track results); set by scraper/load.py
  xc_only?: boolean;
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
// Cross-country-only athletes stay off the site until the XC pages exist
// (docs/XC_PLAN.md, Phase 3).
export const athletes = (athletesJson as unknown as Athlete[])
  .filter((a) => !a.xc_only)
  .map((a) => ({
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

export const eventNameById = new Map(events.map((e) => [e.event_id, e.event_name]));
export const higherIsBetterById = new Map(events.map((e) => [e.event_id, e.higher_is_better]));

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
export const eventOrder = (id: number): number => EVENT_ORDER.get(id) ?? 99;

export const byName = (a: { last_name: string; first_name: string }, b: typeof a) =>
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

export const toPicker = ({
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

// ---- Season -----------------------------------------------------------------
export type Season = "indoor" | "outdoor";

export const seasonName = (flag: string): Season =>
  flag === "i" ? "indoor" : "outdoor";

// Which season the events page defaults to. Indoor from the start of the
// academic year (Sept, the pre-season, when indoor is next up) through Feb;
// March on (including the outdoor openers) defaults to outdoor.
export const currentSeason = (date: Date = new Date()): Season =>
  [8, 9, 10, 11, 0, 1].includes(date.getMonth()) ? "indoor" : "outdoor";

export type RelayMember = {
  name: string;
  athlete_id: number | null; // links to /athlete/<id> when the leg is in the system
};
