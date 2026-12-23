// Which Top 10 board /records opens on, for the day the site was built.
// Plain JS so next.config.mjs (the /records redirect) and the TypeScript
// side (lib/recordsPath.ts: navbar, footer, search) share one rule.
//
// The season, by the calendar, with the lines drawn from every meet on file
// since 2014: indoor's last meet is never later than Mar 15 and outdoor's
// first never earlier than Mar 20; cross country runs from the last days of
// August to the NCAA meet before Thanksgiving; indoor starts the first
// weekend of December.
//   Dec 1  - Mar 17  indoor
//   Mar 18 - Jul 31  outdoor
//   Aug 1  - Nov 30  cross country
// The gender alternates by month so both teams get the default: odd months
// (Jan, Mar, May ...) men, even months women.

/** @param {string} day YYYY-MM-DD @returns {string} e.g. "/records/outdoor/women" */
export const recordsDefaultFor = (day) => {
  const m = Number(day.slice(5, 7));
  const d = Number(day.slice(8, 10));
  const view =
    m >= 8 && m <= 11 ? "xc" : m === 12 || m <= 2 || (m === 3 && d <= 17) ? "indoor" : "outdoor";
  const gender = m % 2 === 1 ? "men" : "women";
  return `/records/${view}/${gender}`;
};

/** Today in New York (the team's time zone), YYYY-MM-DD. @returns {string} */
export const todayInNewYork = () =>
  new Date().toLocaleDateString("en-CA", { timeZone: "America/New_York" });
