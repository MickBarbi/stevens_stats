import { ResultList, ResultRow } from "@/components/ui/ResultRow";
import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/ui/Link";
import { ExternalLink } from "lucide-react";
import {
  allMeets,
  meetBySlug,
  meetLogRows,
  relaysForMeet,
  xcMeetBySlug,
  xcMeets,
  type MeetResult,
  type RelayResult,
} from "@/lib/data";
import { formatMark, improvementLabel, markKind } from "@/lib/format";
import { SITE_URL, TEAM_NAME, pageMetadata } from "@/lib/site";
import PageHeader from "@/components/ui/PageHeader";
import ShareButton from "@/components/ui/ShareButton";
import Badge from "@/components/ui/Badge";
import AllTimeBadge from "@/components/AllTimeBadge";
import Place from "@/components/ui/Place";
import { championshipOf } from "@/lib/champMeet";
import JsonLd from "@/components/JsonLd";
import RelayName from "@/components/ui/RelayName";
import XcMeetView from "./XcMeet";
import MeetWeather from "@/components/MeetWeather";
import { DAY_FULL, formatDay } from "@/lib/dates";

export function generateStaticParams() {
  // cross country meets share the route; their slugs start "xc-<id>-"
  return [...allMeets(), ...xcMeets()].map((m) => ({ slug: m.slug }));
}

export const dynamicParams = false;

const longDate = (iso: string) => formatDay(iso, DAY_FULL);

/** A mark, linked to its TFRRS result when there's a link. */
function MarkLink({ text, href }: { text: string; href: string | null }) {
  return href ? (
    <a
      href={href}
      target="_blank"
      rel="noopener noreferrer"
      className="mark-link"
    >
      {text}
    </a>
  ) : (
    <>{text}</>
  );
}

const seasonWord = (results: MeetResult[]): string | null => {
  const s = new Set(results.map((r) => r.season));
  if (s.size !== 1) return null;
  return s.has("i") ? "Indoor" : "Outdoor";
};

const SEX_ORDER: Record<string, number> = { m: 0, f: 1 };
const sexLabel = (sex: string | null) =>
  sex === "m" ? "Men" : sex === "f" ? "Women" : "";

// Results for one meet, grouped: event (by event_id) -> sex -> best-first.
type EventGroup = {
  event_id: number;
  event_name: string;
  bySex: { sex: string | null; rows: MeetResult[] }[];
};

const groupResults = (results: MeetResult[]): EventGroup[] => {
  const byEvent = new Map<number, MeetResult[]>();
  for (const r of results) {
    const arr = byEvent.get(r.event_id);
    if (arr) arr.push(r);
    else byEvent.set(r.event_id, [r]);
  }

  return Array.from(byEvent.entries())
    .sort((a, b) => a[0] - b[0])
    .map(([event_id, rs]) => {
      const bySexMap = new Map<string | null, MeetResult[]>();
      for (const r of rs) {
        const arr = bySexMap.get(r.sex);
        if (arr) arr.push(r);
        else bySexMap.set(r.sex, [r]);
      }
      const bySex = Array.from(bySexMap.entries())
        .sort(
          (a, b) =>
            (SEX_ORDER[a[0] ?? ""] ?? 9) - (SEX_ORDER[b[0] ?? ""] ?? 9)
        )
        .map(([sex, list]) => ({
          sex,
          rows: list.sort((x, y) =>
            x.higher_is_better ? y.mark - x.mark : x.mark - y.mark
          ),
        }));
      return { event_id, event_name: rs[0].event_name, bySex };
    });
};

/** "Team A · Finals" — whatever applies (the place is its own badge). */
const relayDetail = (r: RelayResult) =>
  [
    r.team && `Team ${r.team}`,
    r.round,
  ]
    .filter(Boolean)
    .join(" · ");


/** Relays by event, men then women within each (already in that order). */
const groupRelays = (relays: RelayResult[]) => {
  const byEvent = new Map<string, RelayResult[]>();
  for (const r of relays) {
    const k = `${r.gender}|${r.event}`;
    (byEvent.get(k) ?? byEvent.set(k, []).get(k)!).push(r);
  }
  return [...byEvent.values()];
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ slug: string }>;
}): Promise<Metadata> {
  const { slug } = await params;
  const xc = xcMeetBySlug(slug);
  if (xc) {
    const year = xc.date.slice(0, 4);
    const titleYear = xc.name.includes(year) ? xc.name : `${xc.name} (${year})`;
    const runners = new Set(xc.races.flatMap((r) => r.runners.filter((u) => u.time != null).map((u) => u.tfrrs_id ?? u.name))).size;
    return pageMetadata({
      title: titleYear,
      ogTitle: `${titleYear} — Stevens Cross Country`,
      path: `/meet/${xc.slug}`,
      description:
        `Stevens Institute of Technology cross country results from ${xc.name} on ` +
        `${longDate(xc.date)}${xc.course ? ` at ${xc.course}` : ""} — team places and ` +
        `scores, and ${runners} Stevens ${runners === 1 ? "runner" : "runners"}.`,
      ownImage: true,
    });
  }
  const meet = meetBySlug(slug);
  if (!meet) return {};
  const year = meet.date.slice(0, 4);
  const season = seasonWord(meet.results);
  const titleYear = meet.name.includes(year) ? meet.name : `${meet.name} (${year})`;
  return pageMetadata({
    title: titleYear,
    ogTitle: `${titleYear} — Stevens Track & Field`,
    path: `/meet/${meet.slug}`,
    description:
      `Stevens Institute of Technology ${season ? `${season.toLowerCase()} ` : ""}` +
      `track & field results from ${meet.name} on ${longDate(meet.date)} — ` +
      `${meet.athlete_count} athletes across ${meet.event_count} events, ` +
      `with personal bests and school records flagged.`,
    ownImage: true,
  });
}

export default async function MeetPage({
  params,
}: {
  params: Promise<{ slug: string }>;
}) {
  const { slug } = await params;
  const xc = xcMeetBySlug(slug);
  if (xc) return <XcMeetView meet={xc} />;
  const meet = meetBySlug(slug);
  if (!meet) notFound();

  const groups = groupResults(meet.results);
  const logRows = meetLogRows(meet);
  const relays = groupRelays(relaysForMeet(meet.meet_id));
  const season = seasonWord(meet.results);
  // Label men / women whenever the meet had both, even on an event only one
  // of them ran (else a lone 100m reads as unlabeled); a men-only or
  // women-only meet needs no labels.
  const mixedMeet =
    new Set(groups.flatMap((g) => g.bySex.map(({ sex }) => sexLabel(sex)).filter(Boolean)))
      .size > 1;
  const showSexHeadings = (g: EventGroup) => mixedMeet || g.bySex.length > 1;
  const champ = championshipOf(meet.name, meet.results[0]?.season ?? "o");

  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: meet.name,
    startDate: meet.date,
    sport: "Track and field",
    url: `${SITE_URL}/meet/${meet.slug}`,
    competitor: { "@type": "SportsTeam", name: TEAM_NAME },
  };

  return (
    <>
      <JsonLd data={jsonLd} />

      <PageHeader title={meet.name} share={<ShareButton title={`${meet.name} — Stevens Stats`} />} />

      {/* as on the XC meet page: phones put each part on its own line (no
          dots left dangling at a line's end); wider, one line with dots */}
      <div className="-mt-3 mb-8 flex flex-col gap-y-1 text-sm text-fg-muted sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {champ && (
            <span className="rounded-sm bg-brand px-1.5 py-px text-2xs font-semibold uppercase tracking-wide text-brand-fg">
              {champ.label} Championship
            </span>
          )}
          <span>{longDate(meet.date)}</span>
        </span>
        <span aria-hidden className="hidden sm:inline">·</span>
        <span>
          {season && <>{season} · </>}
          {meet.athlete_count}{" "}
          {meet.athlete_count === 1 ? "athlete" : "athletes"} ·{" "}
          {meet.result_count} {meet.result_count === 1 ? "result" : "results"} ·{" "}
          {meet.event_count} {meet.event_count === 1 ? "event" : "events"}
        </span>
        <span aria-hidden className="hidden sm:inline">·</span>
        <a
          href={meet.tfrrs_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex w-fit items-center gap-1 text-link hover:underline"
        >
          Full results on TFRRS
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </div>

      <MeetWeather meetId={meet.meet_id} sport="track" />
      {/* the badges, for fans who don't know them */}
      <p className="-mt-5 mb-8 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-fg-muted">
        <span className="inline-flex items-center gap-1.5">
          <Badge kind="pb" /> Personal best
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Badge kind="sb" /> Season best
        </span>
        <span className="text-fg-subtle">As of this meet</span>
      </p>

      {/* wide screens: the events in two columns, flowing down the first
          then the second, so a row isn't mostly empty space */}
      <div className="space-y-8 lg:columns-2 lg:gap-x-8 lg:space-y-0">
        {groups.map((g) => {
          const kind = markKind(g.event_id);
          return (
            <section key={g.event_id} className="col-item">
              <h2 className="section-title mb-3">{g.event_name}</h2>
              <div className="space-y-4">
                {g.bySex.map(({ sex, rows }) => (
                  <div key={sex ?? "x"}>
                    {showSexHeadings(g) && sexLabel(sex) && (
                      <h3 className="group-label">
                        {sexLabel(sex)}
                      </h3>
                    )}
                    <ResultList>
                      {rows.map((r) => {
                        // PB / SB as of this meet (the results log), as on
                        // the XC meet page and the profile
                        const log = logRows.get(`${r.athlete_id}|${r.event_id}`);
                        const pb = log ? log.pb != null : r.is_personal_best;
                        const sb = log ? !pb && log.sb != null : !pb && r.is_season_best;
                        const gain = pb && log?.pb_delta != null && log.pb_delta > 0 ? log.pb_delta : null;
                        return (
                          <ResultRow
                            key={r.performance_id}
                            pb={pb}
                            name={
                              <Link href={`/athlete/${r.athlete_id}`} className="hover:text-link">
                                {r.athlete_name}
                              </Link>
                            }
                            place={<Place place={r.place} prelim={r.prelim} />}
                            mark={<MarkLink text={formatMark(r.mark, kind)} href={r.result_link} />}
                            badges={
                              <>
                                <AllTimeBadge rank={r.all_time_rank} pending={r.all_time_pending} />
                                {pb && (
                                  <span className="with-gain">
                                    <Badge kind="pb" />
                                    {gain != null && (
                                      <span className="text-xs font-medium text-pb">{improvementLabel(gain, kind)}</span>
                                    )}
                                  </span>
                                )}
                                {sb && <Badge kind="sb" />}
                                {!pb && r.pb_mark != null && (
                                  <span className="text-xs text-fg-subtle">PB {formatMark(r.pb_mark, kind)}</span>
                                )}
                              </>
                            }
                          />
                        );
                      })}
                    </ResultList>
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {relays.length > 0 && (
          <section id="relays" className="col-item">
            <h2 className="section-title mb-3">Relays</h2>
            <div className="space-y-4">
              {relays.map((rs) => (
                <div key={`${rs[0].gender}|${rs[0].event}`}>
                  <h3 className="group-label">
                    {sexLabel(rs[0].gender) === "Men" ? "Men's" : "Women's"} {rs[0].event}
                  </h3>
                  <ResultList>
                    {rs.map((r) => (
                      <ResultRow
                        key={r.key}
                        name={<span className="font-normal text-fg-muted">{relayDetail(r) || "Stevens"}</span>}
                        place={<Place place={r.place} prelim={!!r.round && !/^f/i.test(r.round)} />}
                        mark={<MarkLink text={formatMark(r.mark, "time")} href={r.link} />}
                        badges={<AllTimeBadge rank={r.all_time_rank} pending={r.all_time_pending} />}
                        below={
                          r.legs.length > 0 &&
                          r.legs.map((l, i) => (
                            <span key={i}>
                              {i > 0 && <span className="text-fg-subtle">, </span>}
                              {l.athlete_id ? (
                                <Link href={`/athlete/${l.athlete_id}`} className="font-medium text-fg hover:text-link">
                                  <RelayName name={l.name} />
                                </Link>
                              ) : (
                                <span className="text-fg">
                                  <RelayName name={l.name} />
                                </span>
                              )}
                            </span>
                          ))
                        }
                      />
                    ))}
                  </ResultList>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
