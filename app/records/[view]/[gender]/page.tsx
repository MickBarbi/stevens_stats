import { pageMetadata } from "@/lib/site";
import {
  RECORDS_GENDERS,
  RECORDS_VIEWS,
  recordsHref,
  type RecordsGender,
  type RecordsView,
} from "@/lib/recordsPath";
import { clubRecords, topTen } from "@/lib/data";
import { seasonYearOf } from "@/lib/season";
import RecordsClient from "./RecordsClient";

type Params = { view: RecordsView; gender: RecordsGender };

export function generateStaticParams(): Params[] {
  return RECORDS_VIEWS.flatMap((view) => RECORDS_GENDERS.map((gender) => ({ view, gender })));
}

export const dynamicParams = false;

const WHO = { men: "Men's", women: "Women's" } as const;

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
    view === "club"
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
    />
  );
}
