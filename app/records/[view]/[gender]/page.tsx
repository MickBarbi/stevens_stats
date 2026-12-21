import { pageMetadata } from "@/lib/site";
import {
  RECORDS_GENDERS,
  RECORDS_VIEWS,
  recordsHref,
  type RecordsGender,
  type RecordsView,
} from "@/lib/recordsPath";
import { clubRecords, topTen, xcAllTime, xcCourseRecords, type XcListEntry } from "@/lib/data";
import { XC_LIST_DISTANCES, xcDistanceName } from "@/lib/xc";
import type { XcBoard, XcBoardEntry } from "./XcRecords";
import { seasonYearOf } from "@/lib/season";
import RecordsClient from "./RecordsClient";

type Params = { view: RecordsView; gender: RecordsGender };

export function generateStaticParams(): Params[] {
  return RECORDS_VIEWS.flatMap((view) => RECORDS_GENDERS.map((gender) => ({ view, gender })));
}

export const dynamicParams = false;

const WHO = { men: "Men's", women: "Women's" } as const;

const COURSE_TOP = 5; // runners shown per course

const boardEntry = (e: XcListEntry): XcBoardEntry => ({
  rank: e.rank,
  athlete_id: e.athlete_id,
  name: e.name,
  mark: e.result.mark,
  meet_id: e.result.meet_id,
  date: e.result.date,
  year: e.result.year,
  course: e.result.course,
});

/** One gender's cross country board: a list per distance, then each course
 *  (most-raced first) with its top runners. */
const xcBoard = (g: "m" | "f"): XcBoard => ({
  lists: XC_LIST_DISTANCES[g].map((distance) => ({
    distance,
    entries: xcAllTime(g, distance).map(boardEntry),
  })),
  courses: xcCourseRecords()
    .filter((c) => c.sex === g)
    .map((c) => ({
      course: c.course,
      distance: c.distance,
      runners: c.entries.length,
      entries: c.entries.filter((e) => e.rank <= COURSE_TOP).map(boardEntry),
    }))
    .sort((a, b) => b.runners - a.runners || a.course.localeCompare(b.course)),
});

export async function generateMetadata({ params }: { params: Promise<Params> }) {
  const { view, gender } = await params;
  if (view === "club") {
    return pageMetadata({
      title: `${WHO[gender]} CPR Club Records`,
      ogTitle: `Castle Point Racing — ${WHO[gender]} Club Records`,
      path: recordsHref(view, gender),
      description:
        `${WHO[gender]} club records of Castle Point Racing, the Stevens alumni running ` +
        "club — road, track, short track and cross country.",
      ownImage: true,
    });
  }
  if (view === "xc") {
    const dists = XC_LIST_DISTANCES[gender === "women" ? "f" : "m"].map(xcDistanceName).join(" and ");
    return pageMetadata({
      title: `${WHO[gender]} Cross Country Records`,
      ogTitle: `Stevens Cross Country — ${WHO[gender]} All-Time Lists and Course Records`,
      path: recordsHref(view, gender),
      description:
        `Stevens ${WHO[gender].toLowerCase()} cross country all-time ${dists} lists and course ` +
        "records — every runner's best, and the fastest Stevens times on each course.",
      ownImage: true,
    });
  }
  const season = view === "indoor" ? "Indoor" : "Outdoor";
  return pageMetadata({
    title: `${WHO[gender]} ${season} All-Time Top 10`,
    ogTitle: `Stevens Track & Field — ${WHO[gender]} ${season} All-Time Top 10`,
    path: recordsHref(view, gender),
    description:
      `Stevens track & field ${WHO[gender].toLowerCase()} ${season.toLowerCase()} all-time ` +
      "top-10 lists — the fastest, longest and highest marks in program history.",
    ownImage: true,
  });
}

export default async function RecordsPage({ params }: { params: Promise<Params> }) {
  const { view, gender } = await params;
  // Only this page's slice of the board goes to the client.
  const g = gender === "women" ? "f" : "m";
  const lists =
    view === "club" || view === "xc"
      ? []
      : topTen
          .filter((l) => l.gender === g && l.season === view)
          .sort(
            (a, b) =>
              Number(a.relay) - Number(b.relay) || (a.event_id ?? 999) - (b.event_id ?? 999)
          );
  return (
    <RecordsClient
      view={view}
      gender={gender}
      lists={lists}
      builtSeasonYear={seasonYearOf(new Date())}
      club={view === "club" ? clubRecords.filter((r) => r.gender === g) : []}
      {...(view === "xc" ? { xc: xcBoard(g) } : {})}
    />
  );
}
