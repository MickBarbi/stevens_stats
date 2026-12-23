// Shared building blocks for the Satori-rendered share cards (app/**/opengraph-image.tsx,
// app/api/og/compare/route.tsx). Server-only — these hit Cloudinary and the data module,
// so nothing here may be imported by a client component.
import {
  alumniLabel,
  getAthlete,
  isFormerAthlete,
  progressionForAthlete,
  teamRank,
  xcAthlete,
  xcBestTilesForAthlete,
  xcResultsForAthlete,
  type Athlete,
} from "@/lib/data";
import { formatMark, markKind, shortEventName } from "@/lib/format";
import { formatXcTime, xcDistanceName } from "@/lib/xc";
import photoRev from "@/data/photo_rev.json";

const PHOTO_REV = (photoRev as { rev: number }).rev;
const CLOUD = process.env.NEXT_PUBLIC_CLOUDINARY_CLOUD_NAME;

const YEAR_LABEL: Record<number, string> = {
  1: "First-Year",
  2: "Sophomore",
  3: "Junior",
  4: "Senior",
  5: "Grad Student",
  6: "Grad Student",
};

export const ogYearLabel = (a: Athlete): string =>
  isFormerAthlete(a) ? alumniLabel(a) : YEAR_LABEL[a.year] ?? `Year ${a.year}`;

export const ogInitials = (a: Athlete): string =>
  ((a.nickname?.[0] ?? a.first_name[0] ?? "") + (a.last_name[0] ?? "")).toUpperCase();

export type OgBest = { event: string; mark: string; rank: number | null };

/** The athlete's top PBs for the share card: best all-time rank first, then
 *  the events they've run most. */
export function ogBests(id: number, sex: string | null, n = 3): OgBest[] {
  const prog = progressionForAthlete(id);
  const count = new Map<number, number>();
  for (const p of prog) count.set(p.event_id, (count.get(p.event_id) ?? 0) + 1);
  return prog
    .filter((p) => p.is_personal_best)
    .map((p) => {
      const ranks = [
        teamRank(id, p.event_id, "indoor", sex),
        teamRank(id, p.event_id, "outdoor", sex),
      ].filter((r): r is number => r != null);
      return { p, rank: ranks.length ? Math.min(...ranks) : null, n: count.get(p.event_id) ?? 0 };
    })
    .sort((a, b) => (a.rank ?? 99) - (b.rank ?? 99) || b.n - a.n)
    .slice(0, n)
    .map(({ p, rank }) => ({
      event: shortEventName(p.event_name),
      mark: formatMark(p.mark, markKind(p.event_id)),
      rank,
    }));
}

/** Face-cropped Cloudinary photo, sized for a share card. Returns null (falls back
 *  to initials) if there's no photo or the fetch fails/times out. */
export async function ogPhotoUrl(
  a: Pick<Athlete, "image_path" | "athlete_id">,
  w: number,
  h: number
): Promise<string | null> {
  if (!CLOUD) return null;
  const publicId = a.image_path ?? String(a.athlete_id);
  const url = `https://res.cloudinary.com/${CLOUD}/image/upload/c_fill,g_face,w_${w},h_${h},f_jpg/${publicId}?v=${PHOTO_REV}`;
  try {
    const ctrl = new AbortController();
    const t = setTimeout(() => ctrl.abort(), 5000);
    const r = await fetch(url, { signal: ctrl.signal, cache: "force-cache" });
    clearTimeout(t);
    return r.ok ? url : null;
  } catch {
    return null;
  }
}

/** Any athlete, track or cross country only. */
export const anyAthlete = (id: number): Athlete | null => getAthlete(id) ?? xcAthlete(id) ?? null;

/** The sports an athlete has competed in. */
export function athleteSports(id: number): { track: boolean; xc: boolean } {
  const xc = xcResultsForAthlete(id).length > 0;
  const track = progressionForAthlete(id).length > 0;
  return { track: track || !xc, xc };
}

/** The athlete's cross country PBs as share-card tiles, best all-time place
 *  first, then the distances they've raced most. */
export function ogXcBests(id: number, n = 3): OgBest[] {
  return xcBestTilesForAthlete(id)
    .sort((x, y) => (x.rank ?? 99) - (y.rank ?? 99) || y.races - x.races)
    .slice(0, n)
    .map((t) => ({ event: `${xcDistanceName(t.distance)} XC`, mark: formatXcTime(t.mark), rank: t.rank }));
}

/** The one mark an athlete is best known for, in either sport: the best
 *  all-time place, track winning a tie. "Mile · PB 5:12.07" */
export function ogTopMark(id: number, sex: string | null): string {
  const [track] = ogBests(id, sex, 1);
  const [xc] = ogXcBests(id, 1);
  const best = !xc ? track : !track ? xc : (xc.rank ?? 99) < (track.rank ?? 99) ? xc : track;
  return best ? `${best.event} · PB ${best.mark}` : "";
}

export { getAthlete };
