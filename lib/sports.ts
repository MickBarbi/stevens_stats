// The sports, as the share cards and Compare's titles name them. On their own
// so the Compare share function can use them without the card parts.
export const BOTH_SPORTS = "Track & Field · Cross Country";
export const sportsOf = (track: boolean, xc: boolean) =>
  track && xc ? BOTH_SPORTS : xc ? "Cross Country" : "Track & Field";
