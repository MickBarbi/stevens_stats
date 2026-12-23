// Pure athlete helpers — no data imports, so client components can use these
// without pulling athletes/performances/top10 JSON into their bundle. Keep this
// module dependency-free. lib/data re-exports both for server callers.

export const isFormerAthlete = (a: {
  active: boolean;
  status: string | null;
}): boolean => !a.active || a.status != null;

/** The name the site shows: the nickname they go by, else their first
 *  name, then their last name ("Izzy Gabay"). */
export const firstName = (a: { first_name: string; nickname?: string | null }): string =>
  a.nickname || a.first_name;

export const profileName = (a: {
  first_name: string;
  last_name: string;
  nickname?: string | null;
}): string => `${firstName(a)} ${a.last_name}`;

export const alumniLabel = (a: {
  graduation_year: number | null;
  status: string | null;
}): string => {
  if (a.status === "transferred") return "Transferred";
  if (a.graduation_year) return `Class of '${String(a.graduation_year).slice(-2)}`;
  return "Alum";
};

/** Per-event team-list ranks for one athlete, keyed by event_id. Built on the
 *  server (page.tsx) and handed to the client profile so it never imports the
 *  data module. */
export type EventRankMap = Record<
  number,
  { indoor: number | null; outdoor: number | null }
>;
