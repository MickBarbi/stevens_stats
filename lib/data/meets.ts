// Meets (from TFRRS result links), their indoor track type, and the
// season schedule linked to them.
// Part of lib/data: read at build time, server only (see index.ts).

import meetTracksJson from "@/data/meet_tracks.json";
import scheduleJson from "@/data/schedule.json";
import xcScheduleJson from "@/data/xc_schedule.json";
import { type LinkedMeet, type Schedule, type ScheduleMeet } from "../schedule";
import { type Performance, athletes, eventNameById, higherIsBetterById, latestMarkDate, performances, seasonName } from "./core";
import { allTimeOf, teamRank } from "./topTen";
import { xcMeets } from "./xc";
import { profileName } from "../athlete";

// ---- Indoor track type (banked / flat) ---------------------------------------
// data/meet_tracks.json, written by scraper/track_types.py from the "200m
// (Banked)" / "200m (Flat)" line on each TFRRS meet page. Keyed by meet id.
type MeetTrack = { track: "banked" | "flat" | null; size: number | null; meet: string };
const meetTracks = meetTracksJson as unknown as Record<string, MeetTrack>;
const MEET_ID_RE = /tfrrs\.org\/results\/(\d+)\//;

/** true when this is an indoor mark from a meet TFRRS lists as banked. */
export const isBanked = (p: Pick<Performance, "season" | "result_link">): boolean => {
  if (p.season !== "i" || !p.result_link) return false;
  const id = MEET_ID_RE.exec(p.result_link)?.[1];
  return id != null && meetTracks[id]?.track === "banked";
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
        ? profileName(a)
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
export const shiftDay = (iso: string, n: number) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
};

/** Each finished meet onto the schedule meet it belongs to. */
const linkTo = (
  sched: ScheduleMeet[],
  finished: { name: string; date: string; slug: string }[]
): LinkedMeet[] => {
  const out: LinkedMeet[] = sched.map((m) => ({ ...m, results: [] }));
  for (const meet of finished) {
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
  return out;
};

let _linked: LinkedMeet[] | null = null;

export const linkedSchedule = (): LinkedMeet[] =>
  (_linked ??= linkTo(schedule.meets, allMeets()));

// Cross country has its own schedule page on stevensducks.com
// (data/xc_schedule.json, same shape), linked to the XC meet pages.
export const xcSchedule = xcScheduleJson as unknown as Schedule;

let _linkedXc: LinkedMeet[] | null = null;

export const linkedXcSchedule = (): LinkedMeet[] =>
  (_linkedXc ??= linkTo(xcSchedule.meets.map((m) => ({ ...m, xc: true })), xcMeets()));

/** Both schedules in one list, by start date (the home page's next meet, the
 *  meets page): XC in the fall, then track. */
export const fullSchedule = (): LinkedMeet[] =>
  [...linkedXcSchedule(), ...linkedSchedule()].sort((a, b) => a.start.localeCompare(b.start));

/** The date of the newest result on the site, track or cross country (the
 * footer's "Results current as of", the sitemap's lastmod). */
export const latestResultDate = (): string | null => {
  const track = latestMarkDate();
  const xc = xcMeets()[0]?.date ?? null;
  return track && xc ? (track > xc ? track : xc) : track ?? xc;
};
