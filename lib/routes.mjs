// The site's redirects, in one place. Plain JS: next.config.mjs reads them
// (for `next dev`), and so does the script that writes Vercel's routing table
// for the static build (docs/STATIC_PLAN.md ST-3.3).
import { recordsDefaultFor } from "./recordsDefault.mjs";

/** @param {string} day the build day, YYYY-MM-DD (New York)
 *  @returns {{ source: string, destination: string, permanent: boolean }[]} */
export const siteRedirects = (day) => [
  {
    // the home page used to live at /home (with / redirecting to it); keep
    // old links and bookmarks working. News posts stay at /home/<id>.
    source: "/home",
    destination: "/",
    permanent: true,
  },
  {
    // the records board lives at /records/<view>/<men|women>; this opens
    // the season's board, alternating men and women by month
    // (lib/recordsDefault.mjs). Temporary (307), since it changes.
    source: "/records",
    destination: recordsDefaultFor(day),
    permanent: false,
  },
];
