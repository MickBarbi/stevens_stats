// URLs for the records board: /records/<view>/<gender>
//   view   indoor | outdoor | xc | club   (xc = cross country lists and course
//          records; club = Castle Point Racing, the alumni club)
//   gender men | women
// Eight static pages; /records itself redirects to the default (next.config.mjs,
// lib/recordsDefault.mjs).
// Dependency-free so client components can import it.

import { recordsDefaultFor, todayInNewYork } from "./recordsDefault.mjs";

export type RecordsView = "indoor" | "outdoor" | "xc" | "club";
export type RecordsGender = "men" | "women";

export const RECORDS_VIEWS: RecordsView[] = ["indoor", "outdoor", "xc", "club"];
export const RECORDS_GENDERS: RecordsGender[] = ["men", "women"];

/** The board to open on: the season's, alternating men and women by month,
 *  as of the day the site was built (lib/recordsDefault.mjs). */
export const RECORDS_DEFAULT: string = recordsDefaultFor(process.env.NEXT_PUBLIC_BUILD_DAY ?? todayInNewYork());

export const recordsHref = (view: RecordsView, gender: RecordsGender = "men"): string =>
  `/records/${view}/${gender}`;

/** "m" / "f" (as stored in the data) -> URL segment; anything else -> men. */
export const genderSlug = (sex: string | null | undefined): RecordsGender =>
  sex?.toLowerCase() === "f" ? "women" : "men";
