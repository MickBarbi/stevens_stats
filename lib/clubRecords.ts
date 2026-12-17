// Castle Point Racing (CPR) — the Stevens alumni club's records.
// Hand-maintained in data/club_records.json (see data/README.md). Kept apart
// from data/top10.json on purpose: these are post-collegiate marks, so they
// never feed Team Rank, the "SR" badge or the home page's records strip.
// Dependency-free apart from that small file, so client components can import it.

import clubRecordsJson from "@/data/club_records.json";

export type ClubSurface = "road" | "track" | "short_track" | "xc";

export type ClubRecord = {
  gender: "m" | "f";
  surface: ClubSurface;
  event: string; // shown as-is, e.g. "Half Marathon", "Mile"
  athlete_id: number | null; // links to /athlete/<id> when they're on the site
  name: string;
  mark: string; // as written, e.g. "2:34:27", "34:53.0"
  race: string;
  date: string; // YYYY-MM-DD
};

export const clubRecords = clubRecordsJson as unknown as ClubRecord[];

// Section order on /records, and their headings.
export const CLUB_SURFACES: { key: ClubSurface; label: string }[] = [
  { key: "road", label: "Road" },
  { key: "track", label: "Track" },
  { key: "short_track", label: "Short Track" },
  { key: "xc", label: "Cross Country" },
];

export const surfaceLabel = (s: ClubSurface): string =>
  CLUB_SURFACES.find((x) => x.key === s)?.label ?? s;

export const clubRecordsFor = (athleteId: number): ClubRecord[] =>
  clubRecords.filter((r) => r.athlete_id === athleteId);
