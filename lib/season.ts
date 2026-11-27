// Pure date helper — no data imports, so client components can use this
// without pulling athletes/performances/top10 JSON into their bundle. Keep
// this module dependency-free (mirrors lib/athlete.ts). lib/data.ts
// re-exports it for server callers.

// The competitive year a mark counts for: anything from September on rolls
// into the next calendar year, so the Dec indoor openers and the spring
// outdoor season share one year (matches scraper/load.py's Sept-1 cutoff).
// No track marks fall Sept-Nov, so Sept vs. Dec only matters for "now".
// Used for the Top 10 page's this-season / last-season highlighting and the
// Home strip.
export const seasonYearOf = (d: Date): number =>
  d.getFullYear() + (d.getMonth() >= 8 ? 1 : 0);

/** The season treated as "this season". Rolls to the next year on Sept 1 —
 *  with the new academic year and roster — so the fall pre-season already
 *  points at the season ahead, not the spring that just finished. */
export const currentSeasonYear = (now: Date = new Date()): number =>
  seasonYearOf(now);
