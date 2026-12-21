import type { Metadata } from "next";
import { notFound } from "next/navigation";
import {
  relayBestsFor,
  resultsLogForAthlete,
  athletes,
  getAthlete,
  progressionForAthlete,
  adjacentActiveAthletes,
  teamRank,
  xcAthlete,
  xcBestTilesForAthlete,
  xcLogForAthlete,
  xcOnlyAthletes,
  xcResultsForAthlete,
} from "@/lib/data";
import { alumniLabel, isFormerAthlete, type EventRankMap } from "@/lib/athlete";
import { SITE_NAME, SITE_URL, TEAM_NAME } from "@/lib/site";
import { honorsFor } from "@/lib/championships";
import JsonLd from "@/components/JsonLd";
import AthleteProfile from "./AthleteProfile";
import { packAthletePage } from "@/lib/athletePageData";

export function generateStaticParams() {
  return [...athletes, ...xcOnlyAthletes()].map((a) => ({ athleteId: String(a.athlete_id) }));
}

/** Any athlete with a page: track (lib/data `athletes`) or cross country only. */
const athleteFor = (id: number) => getAthlete(id) ?? xcAthlete(id);

/** "track & field", "cross country", or both, by what the athlete has run. */
const sportOf = (id: number, xcOnly: boolean) =>
  xcOnly
    ? "cross country"
    : xcResultsForAthlete(id).length
      ? "cross country and track & field"
      : "track & field";

export const dynamicParams = false;

const YEAR_WORD: Record<number, string> = {
  1: "first-year",
  2: "sophomore",
  3: "junior",
  4: "senior",
  5: "graduate",
  6: "graduate",
};

const standing = (a: NonNullable<ReturnType<typeof athleteFor>>) =>
  isFormerAthlete(a)
    ? alumniLabel(a).toLowerCase()
    : YEAR_WORD[a.year]
      ? `${YEAR_WORD[a.year]}`
      : "";

export async function generateMetadata({
  params,
}: {
  params: Promise<{ athleteId: string }>;
}): Promise<Metadata> {
  const a = athleteFor(Number((await params).athleteId));
  if (!a) return {};
  const name = `${a.nickname ?? a.first_name} ${a.last_name}`;
  const team =
    a.sex === "f" ? "women's" : a.sex === "m" ? "men's" : "";
  const who = [standing(a), team, `${sportOf(a.athlete_id, !!a.xc_only)} at Stevens`]
    .filter(Boolean)
    .join(" ");
  // Honors lead (they're what a link preview should say), then the bio.
  const honors = honorsFor(a.athlete_id).summary.map((x) => x.text).join(" · ");
  const body = a.bio
    ? a.bio
    : `${name} — ${who}. Career bests, all-time team ranks, conference-standard ` +
      `context and season-by-season progression charts.`;
  const full = honors ? `${honors}. ${body}` : body;
  const description = full.length > 200 ? `${full.slice(0, 197).trimEnd()}…` : full;

  return {
    title: name,
    description,
    keywords: [
      name,
      `${name} Stevens`,
      `${name} ${a.xc_only ? "cross country" : "track and field"}`,
      `${name} TFRRS`,
    ],
    alternates: { canonical: `/athlete/${a.athlete_id}` },
    openGraph: {
      type: "profile",
      siteName: SITE_NAME,
      title: `${name} — Stevens ${a.xc_only ? "Cross Country" : "Track & Field"}`,
      description,
      url: `/athlete/${a.athlete_id}`,
      firstName: a.first_name,
      lastName: a.last_name,
      // og:image comes from ./opengraph-image.tsx (this segment)
    },
    twitter: {
      card: "summary_large_image",
      title: `${name} — Stevens ${a.xc_only ? "Cross Country" : "Track & Field"}`,
      description,
    },
  };
}

export default async function AthletePage({
  params,
}: {
  params: Promise<{ athleteId: string }>;
}) {
  const { athleteId } = await params;
  const id = Number(athleteId);
  const athlete = athleteFor(id);
  if (!athlete) notFound();

  const { prev, next } = adjacentActiveAthletes(id);
  const progression = progressionForAthlete(id);
  const log = resultsLogForAthlete(id);
  const honors = honorsFor(id);
  const xcSeasons = xcLogForAthlete(id);
  const xc = xcSeasons.length ? { seasons: xcSeasons, bests: xcBestTilesForAthlete(id) } : undefined;

  // Precompute team-list ranks here (server) so AthleteProfile never has to
  // import lib/data — that import pulls the whole dataset into the client bundle.
  const ranks: EventRankMap = {};
  for (const p of progression) {
    if (p.event_id in ranks) continue;
    ranks[p.event_id] = {
      indoor: teamRank(id, p.event_id, "indoor", athlete.sex),
      outdoor: teamRank(id, p.event_id, "outdoor", athlete.sex),
    };
  }

  const name = `${athlete.nickname ?? athlete.first_name} ${athlete.last_name}`;
  // progression is sorted ascending; the XC log newest first
  const lastDate = [progression.at(-1)?.date, xcSeasons[0]?.rows[0]?.date]
    .filter((d): d is string => !!d)
    .sort()
    .at(-1);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "ProfilePage",
    dateModified: lastDate
      ? new Date(`${lastDate}T00:00:00Z`).toISOString()
      : undefined,
    mainEntity: {
      "@type": "Person",
      "@id": `${SITE_URL}/athlete/${id}#person`,
      name,
      givenName: athlete.first_name,
      familyName: athlete.last_name,
      url: `${SITE_URL}/athlete/${id}`,
      image: `${SITE_URL}/athlete/${id}/opengraph-image`,
      // links this profile to the athlete's TFRRS page — a strong entity signal
      sameAs: [`https://www.tfrrs.org/athletes/${id}`],
      jobTitle: athlete.xc_only ? "Cross country runner" : "Track & field athlete",
      ...(athlete.bio ? { description: athlete.bio } : {}),
      ...(honors.awards.length ? { award: honors.awards.map((x) => x.text) } : {}),
      memberOf: {
        "@type": "SportsTeam",
        name: TEAM_NAME,
        sport: athlete.xc_only ? "Cross country" : "Track and field",
      },
    },
  };

  return (
    <>
      <JsonLd data={jsonLd} />
      <AthleteProfile
        athlete={athlete}
        data={packAthletePage(progression, log, honors, xc)}
        relayBests={relayBestsFor(id)}
        ranks={ranks}
        prev={prev}
        next={next}
      />
    </>
  );
}
