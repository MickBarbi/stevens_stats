// Dates as the site writes them. Every result date is a plain YYYY-MM-DD
// day: it's read as local midnight (never UTC, which shows the day before
// west of Greenwich) and always written in US English, so a page renders
// the same on the server and in any visitor's browser (a browser default
// locale would write "14 Nov" for some and mismatch the prerendered HTML).
// No data imports: client components use this too.

/** A YYYY-MM-DD day as a local-midnight Date. */
export const dayOf = (iso: string): Date => new Date(`${iso}T00:00:00`);

/** A YYYY-MM-DD day written with the given parts, in US English. */
export const formatDay = (iso: string, opts: Intl.DateTimeFormatOptions): string =>
  dayOf(iso).toLocaleDateString("en-US", opts);

/** "Nov 14, 2026" */
export const DAY: Intl.DateTimeFormatOptions = { month: "short", day: "numeric", year: "numeric" };
/** "November 14, 2026" */
export const DAY_LONG: Intl.DateTimeFormatOptions = { month: "long", day: "numeric", year: "numeric" };
/** "Saturday, November 14, 2026" */
export const DAY_FULL: Intl.DateTimeFormatOptions = { weekday: "long", ...DAY_LONG };
/** "Sat, Nov 14" */
export const WEEKDAY_DAY: Intl.DateTimeFormatOptions = { weekday: "short", month: "short", day: "numeric" };
/** "Nov 2026" */
export const MONTH_YEAR: Intl.DateTimeFormatOptions = { month: "short", year: "numeric" };
