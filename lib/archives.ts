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
  // the page it was checked against (scraper/archives/iiif.py), when it has been
  scan?: { issue: number; page: number; page_no: number };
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

// first name the target goes by, to reject a surname match on someone else
// ("Eddie Alonso '96", a Stute reporter, is not Coach Al Alonso)
type Target = { href: string; label: string; from?: number; to?: number; first?: string };

// formal first names a clipping may print for a target's everyday one
const GIVEN: Record<string, string[]> = {
  bill: ["william", "will", "wm"],
  bob: ["robert", "rob", "bobby"],
  al: ["adalberto", "albert", "alan", "allen", "alfred"],
  jim: ["james", "jimmy"],
  tom: ["thomas", "tommy"],
  frank: ["francis", "franklin"],
};
const sameFirst = (printed: string, first: string) =>
  printed[0] === first[0] || // initials ("E. Gingrich"), Rob/Robert, ...
  (GIVEN[first] ?? []).includes(printed);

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
// "Al Alonso" -> "al"; a bare surname or initials ("J. E. Mitchell") -> undefined
const firstOf = (name: string): string | undefined => {
  const parts = norm(name).split(" ");
  return parts.length > 1 && parts[0].length > 1 ? parts[0] : undefined;
};

for (const a of notableAlumni) {
  const name = a.name.split(",")[0];
  const t = {
    href: `/history#alumnus-${a.alumnus_id}`,
    label: "Notable alumni",
    first: firstOf(name),
  };
  add(name, t);
  // "Lawrence" alone, while they were a student (sort_year is their class)
  add(surnameOf(name), { ...t, from: a.sort_year - 5, to: a.sort_year + 1 });
}
for (const c of coaches) {
  const t = {
    href: `/history#coach-${c.coach_id}`,
    label: "Head coach",
    first: firstOf(c.name),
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
  // printed first name, if the clipping gives one ("Eddie Alonso", not "Alonso")
  const words = k.split(" ");
  const printed = words.length > 1 ? words[0] : undefined;
  // the full name; else the surname, but only by a target that limits it to
  // its years (a bare surname is too common to link any other way) and whose
  // first name doesn't contradict the printed one
  const t =
    (targets.get(k) ?? []).find(fits) ??
    (targets.get(words.at(-1)!) ?? []).find(
      (x) =>
        x.from != null &&
        fits(x) &&
        (!printed || !x.first || sameFirst(printed, x.first))
    );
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

// Most clippings come from the Slides decks (deck name + slide number). A few
// were found by searching the Stevens digital archives directly
// (scraper/archives/search_cdm.py): their deck is "cdm-search:<collection>"
// and their slide is the archive's item id.
const CDM = "https://stevensarchives.contentdm.oclc.org/digital/collection";
const PAPER: Record<string, string> = {
  StevensNP01: "The Stute",
  StevensNP02: "The Stevens Indicator",
};

/** Which paper a clipping is from, and a link to the scan when we have one. */
export const clippingSource = (
  c: Pick<Clipping, "deck" | "slide" | "scan">
): { paper: string; url: string | null; where: string | null } => {
  if (c.scan)
    return {
      paper: "The Stute",
      url: `${CDM}/StevensNP01/id/${c.scan.page}`,
      where: `page ${c.scan.page_no}`,
    };
  const m = /^cdm-search:(\w+)$/.exec(c.deck);
  if (!m) return { paper: "The Stute", url: null, where: null };
  return {
    paper: PAPER[m[1]] ?? "Stevens archives",
    url: `${CDM}/${m[1]}/id/${c.slide}`,
    where: `item ${c.slide}`,
  };
};

export const SPORT_LABEL: Record<ArchiveSport, string | null> = {
  cross_country: "Cross country",
  track_field: "Track & field",
  both: "XC and track",
  unclear: null,
};

export const isHighlight = (n: ArchiveNotability) =>
  n === "record" || n === "championship" || n === "both";
