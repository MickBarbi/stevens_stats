import { ImageResponse } from "next/og";
import { clubRecords, topTen, xcAllTime, xcCourseRecords } from "@/lib/data";
import { formatXcTime, XC_LIST_DISTANCES, xcDistanceName } from "@/lib/xc";
import { surfaceLabel } from "@/lib/clubRecords";
import { RECORDS_GENDERS, RECORDS_VIEWS, type RecordsGender, type RecordsView } from "@/lib/recordsPath";
import { getAthlete, ogPhotoUrl } from "@/lib/ogCard";
import { Avatar, BRAND, BRAND_DEEP, Brand, INK, MUTED, OG_SIZE, clip, initialsOf } from "@/lib/ogParts";

// Board share card: the newest school records on a record-board panel, with
// the faces of the people holding them along the top.

/** A course short enough for its column: the venue before the town, without
 *  "University", "College" or a parenthetical ("Delaware Valley 8K"). */
const shortCourse = (course: string) =>
  course
    .split(",")[0]
    .replace(/\s*\(.*?\)/g, "")
    .replace(/\s+(University|College|High School)$/, "")
    .trim();

export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Stevens Stats — all-time records";
export const dynamicParams = false;

type Params = { view: RecordsView; gender: RecordsGender };

export function generateStaticParams(): Params[] {
  return RECORDS_VIEWS.flatMap((view) => RECORDS_GENDERS.map((gender) => ({ view, gender })));
}

type Row = { event: string; mark: string; name: string; year: string; athlete_id: number | null };

const rowsFor = (view: RecordsView, g: "m" | "f"): Row[] => {
  // cross country: the distance records, then the newest course records
  if (view === "xc") {
    const lists = XC_LIST_DISTANCES[g]
      .map((d) => ({ d, e: xcAllTime(g, d)[0] }))
      .filter((x) => x.e)
      .map(({ d, e }) => ({
        event: `${xcDistanceName(d)} (all courses)`,
        mark: formatXcTime(e.result.mark),
        name: e.name,
        year: e.result.date.slice(0, 4),
        athlete_id: e.athlete_id,
      }));
    const courses = xcCourseRecords()
      .filter((c) => c.sex === g && c.entries.length >= 10)
      .map((c) => ({ c, e: c.entries[0] }))
      .sort((a, b) => b.e.result.date.localeCompare(a.e.result.date))
      .map(({ c, e }) => ({
        event: `${shortCourse(c.course)} ${xcDistanceName(c.distance)}`,
        mark: formatXcTime(e.result.mark),
        name: e.name,
        year: e.result.date.slice(0, 4),
        athlete_id: e.athlete_id,
      }));
    return [...lists, ...courses];
  }
  if (view === "club")
    return clubRecords
      .filter((r) => r.gender === g)
      .sort((a, b) => b.date.localeCompare(a.date))
      .map((r) => ({
        event: `${r.event}${r.surface === "road" ? "" : ` (${surfaceLabel(r.surface)})`}`,
        mark: r.mark,
        name: r.name,
        year: r.date.slice(0, 4),
        athlete_id: r.athlete_id,
      }));
  return topTen
    .filter((l) => l.gender === g && l.season === view && !l.relay && l.entries[0]?.name)
    .map((l) => ({ l, e: l.entries[0] }))
    .sort((a, b) => (b.e.date ?? "").localeCompare(a.e.date ?? ""))
    .map(({ l, e }) => ({
      event: l.event_name,
      mark: e.mark,
      name: e.name!,
      year: (e.date ?? "").slice(0, 4),
      athlete_id: e.athlete_id ?? null,
    }));
};

export default async function Image({ params }: { params: Promise<Params> }) {
  const { view, gender } = await params;
  const g = gender === "women" ? "f" : "m";
  const who = gender === "women" ? "WOMEN'S" : "MEN'S";
  const club = view === "club";
  const xc = view === "xc";
  const rows = rowsFor(view, g);
  const shown = rows.slice(0, 5);

  // faces: record holders with a photo, newest records first
  const faces: { photo: string; initials: string }[] = [];
  const seen = new Set<number>();
  for (const r of rows) {
    if (faces.length === 5) break;
    if (r.athlete_id == null || seen.has(r.athlete_id)) continue;
    seen.add(r.athlete_id);
    const a = getAthlete(r.athlete_id);
    const photo = a ? await ogPhotoUrl(a, 120, 120) : null;
    if (photo) faces.push({ photo, initials: initialsOf(r.name) });
  }

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          padding: "44px 60px 34px",
          background: `linear-gradient(135deg, #a3260f 0%, ${BRAND_DEEP} 100%)`,
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", alignItems: "center", justifyContent: "space-between" }}>
          <div style={{ display: "flex", flexDirection: "column" }}>
            <div style={{ display: "flex", fontSize: 24, letterSpacing: 4, opacity: 0.85 }}>
              {club ? "CASTLE POINT RACING" : xc ? "STEVENS CROSS COUNTRY" : "STEVENS TRACK & FIELD"}
            </div>
            <div style={{ display: "flex", fontSize: 64, fontWeight: 800, lineHeight: 1.05, marginTop: 6 }}>
              {club ? "Club Records" : "All-Time Top 10"}
            </div>
            <div style={{ display: "flex", fontSize: 28, letterSpacing: 3, marginTop: 6, opacity: 0.9 }}>
              {club ? `${who} · ALUMNI CLUB` : xc ? `${who} · LISTS & COURSES` : `${who} ${view.toUpperCase()}`}
            </div>
          </div>
          <div style={{ display: "flex" }}>
            {faces.map((f, i) => (
              <div key={i} style={{ display: "flex", marginLeft: i ? -26 : 0 }}>
                <Avatar photo={f.photo} initials={f.initials} size={104} ring="#ffffff" />
              </div>
            ))}
          </div>
        </div>

        {/* the record board */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            marginTop: 26,
            background: "#ffffff",
            borderRadius: 18,
            padding: "10px 28px",
            color: INK,
          }}
        >
          <div style={{ display: "flex", fontSize: 18, fontWeight: 700, letterSpacing: 3, color: BRAND, padding: "8px 0 4px" }}>
            {club ? "NEWEST CLUB RECORDS" : xc ? "SCHOOL RECORDS · NEWEST COURSE RECORDS" : "NEWEST SCHOOL RECORDS"}
          </div>
          {shown.map((r, i) => (
            <div
              key={i}
              style={{
                display: "flex",
                alignItems: "baseline",
                padding: "6px 0",
                borderTop: i ? "1px solid #ece7e5" : "none",
                fontSize: 25,
              }}
            >
              <div style={{ display: "flex", width: 330, color: MUTED }}>{clip(r.event, 24)}</div>
              <div style={{ display: "flex", width: 190, fontWeight: 700, color: BRAND }}>{r.mark}</div>
              <div style={{ display: "flex", flex: 1, fontWeight: 600 }}>{clip(r.name, 26)}</div>
              <div style={{ display: "flex", color: MUTED }}>{r.year}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", marginTop: "auto" }}>
          <Brand color="#ffffff" />
        </div>
      </div>
    ),
    size
  );
}
