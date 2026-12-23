// What the Compare share functions know about each athlete, written at build
// as /compare-card-data.json (app/compare-card-data.json/route.ts) and
// bundled into the functions (docs/STATIC_PLAN.md, Phase 2). The functions
// can't read lib/data (9.7 MB of JSON); this is only what a Compare card and
// title need, computed by the same helpers the other share cards use.
import { athletes, xcOnlyAthletes } from "@/lib/data";
import { athleteSports, ogInitials, ogTopMark, ogYearLabel } from "@/lib/ogCard";
import { profileName } from "@/lib/athlete";

export type CompareCardAthlete = {
  name: string;
  year: string; // "Junior", "Class of '10"
  headline: string; // the top mark, as the card shows it
  initials: string;
  photo: string; // the Cloudinary public id
  track: boolean;
  xc: boolean;
};

/** id -> the athlete, for every athlete with a profile (track and XC-only). */
export type CompareCardData = Record<string, CompareCardAthlete>;

export function buildCompareCardData(): CompareCardData {
  const out: CompareCardData = {};
  for (const a of [...athletes, ...xcOnlyAthletes()]) {
    out[a.athlete_id] = {
      name: profileName(a),
      year: ogYearLabel(a),
      headline: ogTopMark(a.athlete_id, a.sex),
      initials: ogInitials(a),
      photo: a.image_path ?? String(a.athlete_id),
      ...athleteSports(a.athlete_id),
    };
  }
  return out;
}
