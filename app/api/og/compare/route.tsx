import { anyAthlete, athleteSports, ogInitials, ogPhotoUrl, ogTopMark, ogYearLabel } from "@/lib/ogCard";
import { compareCard, comparePhotoSize, type CompareSide } from "@/lib/og/compareCard";
import { idParam } from "@/lib/compareMeta";
import { profileName } from "@/lib/athlete";

// Dynamic share card for a specific comparison: /api/og/compare?a=<id>&b=<id>
// (&c=<id> for a third). It can't be a file-convention opengraph-image.tsx
// (those never see the query string a comparison lives in), so it's a plain
// Route Handler. The drawing is lib/og/compareCard.tsx; this loads the panels
// from lib/data. See generateMetadata in app/compare/page.tsx for the caller.

async function loadSide(id: number | null, photo: number): Promise<CompareSide | null> {
  if (id == null) return null;
  const a = anyAthlete(id);
  if (!a) return null;
  return {
    name: profileName(a),
    year: ogYearLabel(a),
    headline: ogTopMark(id, a.sex),
    initials: ogInitials(a),
    photo: await ogPhotoUrl(a, photo * 2, photo * 2),
    sports: athleteSports(id),
  };
}

export async function GET(request: Request) {
  const url = new URL(request.url);
  const ids = ["a", "b", "c"].map((k) => idParam(url.searchParams.get(k)));
  const three = ids[2] != null;
  const photo = comparePhotoSize(three);
  const sides = (await Promise.all(ids.map((id) => loadSide(id, photo)))).filter(
    (s): s is CompareSide => !!s
  );
  return compareCard(sides, three);
}
