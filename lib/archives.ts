// "From the archives": Stute (student paper) clippings about Stevens cross
// country and track & field, 1905-2000, transcribed from scans
// (scraper/archives/; data/archives.json is built by build_archives.py).
// Server-only: pages hand the client components plain props.

import archivesJson from "@/data/archives.json";
import { athletes, coaches, notableAlumni } from "./data";

export type ArchiveSport = "cross_country" | "track_field" | "both" | "unclear";
export type ArchiveNotability =
  | "record"
  | "championship"
  | "notable_alumnus"
  | "both"
  | "routine"
  | "other";

type Raw = {
  id: string;
  headline: string;
  headline_added?: boolean;
  date: string; // YYYY-MM-DD, or YYYY-MM when only the month is known
  date_confidence: "exact" | "approximate" | "unknown";
  sport: ArchiveSport;
  names: string[];
  meet_or_event: string | null;
  summary: string;
  transcription: string;
  notability: ArchiveNotability;
  notability_note: string | null;
  confidence_notes: string | null;
  deck: string;
  slide: number;
};

export type NameLink = { name: string; href: string | null; label: string | null };

export type Clipping = Omit<Raw, "names"> & {
  year: number;
  names: NameLink[];
};

const norm = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/[^a-z' ]/g, " ")
    .replace(/\s+/g, " ")
    .trim();

// Clippings sometimes use a full first name the History page doesn't.
const ALIASES: Record<string, string> = { "adalberto alonso": "al alonso" };

type Target = { href: string; label: string; from?: number; to?: number };

// name -> where it links. Alumni and coaches go to their History card;
// athletes (results start in 2005) only from 1999 on, so an old namesake
// isn't linked to a current athlete.
const targets = new Map<string, Target[]>();
const add = (name: string, t: Target) => {
  const k = norm(name);
  if (!k) return;
  targets.set(k, [...(targets.get(k) ?? []), t]);
};
const surnameOf = (name: string) => norm(name).split(" ").at(-1)!;

for (const a of notableAlumni) {
  const t = { href: `/history#alumnus-${a.alumnus_id}`, label: "Notable alumni" };
  const name = a.name.split(",")[0];
  add(name, t);
  // "Lawrence" alone, while they were a student (sort_year is their class)
  add(surnameOf(name), { ...t, from: a.sort_year - 5, to: a.sort_year + 1 });
}
for (const c of coaches) {
  const t = {
    href: `/history#coach-${c.coach_id}`,
    label: "Head coach",
  };
  add(c.name, t);
  // clippings often name a coach by surname alone ("Coach O'Keefe", "William
  // Grothe" for Bill): match that only while they coached here
  add(surnameOf(c.name), { ...t, from: c.start_year - 1, to: (c.end_year ?? 9999) + 1 });
}
for (const a of athletes) {
  const t = { href: `/athlete/${a.athlete_id}`, label: "Athlete profile", from: 1999 };
  add(`${a.first_name} ${a.last_name}`, t);
  if (a.nickname) add(`${a.nickname} ${a.last_name}`, t);
}

// titles the clippings put before a name
const TITLES = /^(?:(?:coach|mr|mrs|miss|prof|professor|dr|chief|capt|captain)\.? )+/;

const linkFor = (name: string, year: number): NameLink => {
  const bare = norm(name).replace(TITLES, "");
  const k = ALIASES[bare] ?? bare;
  const fits = (x: Target) => (x.from == null || year >= x.from) && (x.to == null || year <= x.to);
  // the full name; else the surname, but only by a target that limits it to
  // its years (a bare surname is too common to link any other way)
  const t =
    (targets.get(k) ?? []).find(fits) ??
    (targets.get(k.split(" ").at(-1)!) ?? []).find((x) => x.from != null && fits(x));
  return { name, href: t?.href ?? null, label: t?.label ?? null };
};

let _clips: Clipping[] | null = null;

/** Every clipping, oldest first. */
export const clippings = (): Clipping[] => {
  if (_clips) return _clips;
  _clips = (archivesJson as unknown as Raw[]).map((r) => {
    const year = Number(r.date.slice(0, 4));
    return { ...r, year, names: r.names.map((n) => linkFor(n, year)) };
  });
  return _clips;
};

let _byId: Map<string, Clipping> | null = null;
export const clippingById = (id: string): Clipping | null => {
  _byId ??= new Map(clippings().map((c) => [c.id, c]));
  return _byId.get(id) ?? null;
};

/** How many clippings link to this History card (an alumnus or coach). */
export const mentionCount = (href: string): number =>
  clippings().filter((c) => c.names.some((n) => n.href === href)).length;

/** "Saturday, May 2, 1959"; "December 1943" when only the month is known. */
export const clippingDate = (c: Pick<Clipping, "date" | "date_confidence">, long = true) => {
  const [y, m, d] = c.date.split("-").map(Number);
  const approx = c.date_confidence !== "exact" ? " (approx.)" : "";
  if (!m) return `${y}${approx}`;
  const date = new Date(y, m - 1, d || 1);
  if (!d)
    return `${date.toLocaleDateString("en-US", { month: "long", year: "numeric" })}${approx}`;
  return (
    date.toLocaleDateString("en-US", {
      ...(long ? { weekday: "long" as const } : {}),
      month: long ? "long" : "short",
      day: "numeric",
      year: "numeric",
    }) + approx
  );
};

export const SPORT_LABEL: Record<ArchiveSport, string | null> = {
  cross_country: "Cross country",
  track_field: "Track & field",
  both: "XC and track",
  unclear: null,
};

export const isHighlight = (n: ArchiveNotability) =>
  n === "record" || n === "championship" || n === "both";
