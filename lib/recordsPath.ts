// URLs for the records board: /records/<view>/<gender>
//   view   indoor | outdoor | club   (club = Castle Point Racing, the alumni club)
//   gender men | women
// Six static pages; /records itself redirects to the default (next.config.mjs).
// Dependency-free so client components can import it.

export type RecordsView = "indoor" | "outdoor" | "club";
export type RecordsGender = "men" | "women";

export const RECORDS_VIEWS: RecordsView[] = ["indoor", "outdoor", "club"];
export const RECORDS_GENDERS: RecordsGender[] = ["men", "women"];

export const RECORDS_DEFAULT = "/records/indoor/men";

export const recordsHref = (view: RecordsView, gender: RecordsGender = "men"): string =>
  `/records/${view}/${gender}`;

/** "m" / "f" (as stored in the data) -> URL segment; anything else -> men. */
export const genderSlug = (sex: string | null | undefined): RecordsGender =>
  sex?.toLowerCase() === "f" ? "women" : "men";
