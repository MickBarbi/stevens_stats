// Cross country display helpers. Pure (no data imports), so client components
// can use them; lib/data/xc.ts is the data side.
//
// A race's distance is the label TFRRS gives it, kept exactly as written
// ("8k", "6k", "8.001k", "3.04mile"; docs/XC_PLAN.md D6): two races with
// different labels are different distances. A label that's really another
// (8.001k for an 8K) is folded per race in scraper/xc_distances.csv.

const LABEL = /^(\d+(?:\.\d+)?)(k|mile|m)$/;

/** "8k" -> 8, "4mile" -> 6.437, "3200m" -> 3.2; null when unreadable. */
export const xcKm = (label: string): number | null => {
  const m = LABEL.exec(label);
  if (!m) return null;
  const n = Number(m[1]);
  return m[2] === "k" ? n : m[2] === "mile" ? n * 1.609344 : n / 1000;
};

/** "8k" -> "8K", "8.001k" -> "8.001K", "4mile" -> "4 Mile", "3200m" -> "3200m". */
export const xcDistanceName = (label: string): string => {
  const m = LABEL.exec(label);
  if (!m) return label;
  if (m[2] === "k") return `${m[1]}K`;
  if (m[2] === "mile") return `${m[1]} Mile`;
  return `${m[1]}m`;
};

/** Sort distances longest first (8K before 6K before 5K), unreadable last. */
export const byXcDistance = (a: string, b: string): number =>
  (xcKm(b) ?? -1) - (xcKm(a) ?? -1) || a.localeCompare(b);

/** XC times as TFRRS prints them, to the tenth: 1541.3 -> "25:41.3",
 *  3730 -> "1:02:10.0". */
export const formatXcTime = (seconds: number | null | undefined): string => {
  if (seconds == null || !Number.isFinite(seconds)) return "-";
  const tenths = Math.round(seconds * 10);
  const t = tenths % 600; // tenths within the minute
  const minutes = Math.floor(tenths / 600);
  const sec = `${Math.floor(t / 10).toString().padStart(2, "0")}.${t % 10}`;
  if (minutes >= 60) {
    return `${Math.floor(minutes / 60)}:${(minutes % 60).toString().padStart(2, "0")}:${sec}`;
  }
  return `${minutes}:${sec}`;
};

/** A gap between two times: "29.3" under a minute, else "1:02.4". */
export const xcGap = (d: number): string => (d < 60 ? d.toFixed(1) : formatXcTime(d));

/** Average pace per mile, "5:14" (whole seconds), or null for an odd label. */
export const xcMilePace = (seconds: number, label: string): string | null => {
  const km = xcKm(label);
  if (!km) return null;
  const s = Math.round(seconds / (km / 1.609344));
  return `${Math.floor(s / 60)}:${(s % 60).toString().padStart(2, "0")}`;
};

/** Cross country season: mid-August (the openers) through November. */
export const isXcSeason = (d: Date = new Date()): boolean => {
  const m = d.getMonth();
  return (m === 7 && d.getDate() >= 15) || (m >= 8 && m <= 10);
};

/**
 * The distances that get an all-time list, per sex (decision D1). To add
 * one (say men's 5K), add its label here: the lists, the records page and
 * each runner's team rank all read this. Every other distance still shows
 * on profiles, meet pages and course records.
 */
export const XC_LIST_DISTANCES: Record<"m" | "f", readonly string[]> = {
  m: ["8k", "5k"], // 5K: the Stevens home opener (owner, Dec 21)
  f: ["6k", "5k"],
};

export const hasXcList = (sex: string | null | undefined, distance: string): boolean =>
  (sex === "m" || sex === "f") && XC_LIST_DISTANCES[sex].includes(distance);

type RaceLike = { title: string; sex: "m" | "f"; distance: string | null };

/** What sets a race apart from its meet's other race of the same sex and
 *  distance, from TFRRS's title: "Men 8k Run CC Open OPEN" -> "Open",
 *  "Mens Brown Non D1 8000 METER RUN" -> "Brown Non D1". Null if nothing's
 *  left once the sex, distance and filler words are gone. */
export const xcRaceQualifier = (title: string, meetName = ""): string | null => {
  let t = meetName ? title.split(meetName).join(" ") : title;
  t = t
    .replace(/\b(wo)?men'?s?\b/gi, " ")
    .replace(/\b\d+(\.\d+)?\s*(k|km|meters?|m|mile)\b/gi, " ")
    .replace(/\b(meter|run|cc|race|xc)\b/gi, " ")
    .replace(/[-–—:]+/g, " ");
  const seen = new Set<string>();
  const words = t.split(/\s+/).filter((w) => {
    const k = w.toLowerCase();
    if (!w || seen.has(k)) return false;
    seen.add(k);
    return true;
  });
  return words.length ? words.join(" ") : null;
};

/** "Men's 8K", or "Men's 8K (Open)" when the meet had two such races. */
export const xcRaceName = (race: RaceLike, all: RaceLike[], meetName = ""): string => {
  const base = race.distance
    ? `${race.sex === "m" ? "Men's" : "Women's"} ${xcDistanceName(race.distance)}`
    : race.title;
  const twin = all.some((r) => r !== race && r.sex === race.sex && r.distance === race.distance);
  const q = twin ? xcRaceQualifier(race.title, meetName) : null;
  return q ? `${base} (${q})` : base;
};

/** An XC meet's page slug: "xc-26485-2025-middle-atlantic-conference-..."
 *  (XC and track meet ids overlap, hence the prefix). */
export const xcMeetSlug = (meetId: number, name: string): string =>
  `xc-${meetId}-${name
    .toLowerCase()
    .replace(/&/g, "and")
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")}`;

/** A meet's results page on TFRRS. */
export const xcMeetUrl = (meetId: number): string => `https://www.tfrrs.org/results/xc/${meetId}/`;

// All-Conference teams by place at the conference championship
// (docs/XC_PLAN.md XC-3.1): [runners per team, teams].
const ALL_CONFERENCE: Record<string, (year: number) => [number, number]> = {
  MAC: () => [10, 3],
  "Empire 8": (y) => (y >= 2016 ? [10, 2] : y === 2012 ? [8, 2] : [7, 2]),
  CTC: () => [7, 2],
};

/** The All-Conference team (1 = first team) a place earns at a conference
 *  championship, or null. TFRRS's place can count runners from outside the
 *  conference, so data/xc_all_conference.json corrects the odd one. */
export const xcAllConferenceTeam = (org: string, year: number, place: number): number | null => {
  const rule = ALL_CONFERENCE[org];
  if (!rule) return null;
  const [size, teams] = rule(year);
  const team = Math.ceil(place / size);
  return team <= teams ? team : null;
};

const TEAM_WORD = ["", "First", "Second", "Third"];
export const xcAllConferenceName = (team: number): string =>
  `${TEAM_WORD[team] ?? `${team}th`} Team All-Conference`;

/** A stand-in event id for an XC list distance, where a page keys marks by
 *  event id (the roster's event filter): negative metres, so it can't clash
 *  with a TFRRS event ("8k" -> -8000). */
export const xcEventId = (distance: string): number => -Math.round((xcKm(distance) ?? 0) * 1000);
export const isXcEventId = (id: number): boolean => id < 0;
