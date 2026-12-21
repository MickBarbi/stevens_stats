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

export function generateStaticParams() {
  // cross country meets share the route; their slugs start "xc-<id>-"
  return [...allMeets(), ...xcMeets()].map((m) => ({ slug: m.slug }));
}

export const dynamicParams = false;

const longDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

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
  const showSexHeadings = (g: EventGroup) => g.bySex.length > 1;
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

      <p className="-mt-3 mb-8 flex flex-wrap items-center gap-x-2 gap-y-1 text-sm text-fg-muted">
        {champ && (
          <span className="rounded-sm bg-brand px-1.5 py-px text-2xs font-semibold uppercase tracking-wide text-brand-fg">
            {champ.label} Championship
          </span>
        )}
        <span>{longDate(meet.date)}</span>
        {season && (
          <>
            <span aria-hidden>·</span>
            <span>{season}</span>
          </>
        )}
        <span aria-hidden>·</span>
        <span>
          {meet.athlete_count}{" "}
          {meet.athlete_count === 1 ? "athlete" : "athletes"} ·{" "}
          {meet.result_count} {meet.result_count === 1 ? "result" : "results"} ·{" "}
          {meet.event_count} {meet.event_count === 1 ? "event" : "events"}
        </span>
        <span aria-hidden>·</span>
        <a
          href={meet.tfrrs_url}
          target="_blank"
          rel="noopener noreferrer"
          className="inline-flex items-center gap-1 text-link hover:underline"
        >
          Full results on TFRRS
          <ExternalLink className="h-3.5 w-3.5" aria-hidden />
        </a>
      </p>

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

      <div className="space-y-8">
        {groups.map((g) => {
          const kind = markKind(g.event_id);
          return (
            <section key={g.event_id}>
              <h2 className="section-title mb-3">{g.event_name}</h2>
              <div className="space-y-4">
                {g.bySex.map(({ sex, rows }) => (
                  <div key={sex ?? "x"}>
                    {showSexHeadings(g) && sexLabel(sex) && (
                      <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-fg-subtle">
                        {sexLabel(sex)}
                      </h3>
                    )}
                    <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-raised">
                      {rows.map((r) => {
                        // PB / SB as of this meet (the results log), as on
                        // the XC meet page and the profile
                        const log = logRows.get(`${r.athlete_id}|${r.event_id}`);
                        const pb = log ? log.pb != null : r.is_personal_best;
                        const sb = log ? !pb && log.sb != null : !pb && r.is_season_best;
                        const gain = pb && log?.pb_delta != null && log.pb_delta > 0 ? log.pb_delta : null;
                        return (
                        // phones: name and mark on the first line, the chips
                        // under them; wider: one line, as before
                        <li
                          key={r.performance_id}
                          className={`grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 px-4 py-2.5 sm:flex sm:flex-wrap sm:gap-x-2.5 ${
                            pb ? "feed-pb" : ""
                          }`}
                        >
                          <Link
                            href={`/athlete/${r.athlete_id}`}
                            className="min-w-0 font-medium text-fg hover:text-link sm:order-1"
                          >
                            {r.athlete_name}
                          </Link>

                          <span className="col-start-2 row-start-1 text-right font-mono tabular-nums text-fg sm:order-3 sm:ml-auto">
                            {r.result_link ? (
                              <a
                                href={r.result_link}
                                target="_blank"
                                rel="noopener noreferrer"
                                className="text-fg no-underline hover:text-brand-ink hover:underline"
                              >
                                {formatMark(r.mark, kind)}
                              </a>
                            ) : (
                              formatMark(r.mark, kind)
                            )}
                          </span>

                          <span className="col-span-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:contents">
                            <span className="sm:order-2">
                              <Place place={r.place} prelim={r.prelim} />
                            </span>
                            <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:order-4">
                              <AllTimeBadge
                                rank={r.all_time_rank}
                                pending={r.all_time_pending}
                              />
                              {pb && <Badge kind="pb" />}
                              {gain != null && (
                                <span className="text-xs font-medium text-pb">{improvementLabel(gain, kind)}</span>
                              )}
                              {sb && <Badge kind="sb" />}
                              {!pb && r.pb_mark != null && (
                                <span className="text-xs text-fg-subtle">
                                  PB {formatMark(r.pb_mark, kind)}
                                </span>
                              )}
                            </span>
                          </span>
                        </li>
                        );
                      })}
                    </ul>
                  </div>
                ))}
              </div>
            </section>
          );
        })}

        {relays.length > 0 && (
          <section id="relays">
            <h2 className="section-title mb-3">Relays</h2>
            <div className="space-y-4">
              {relays.map((rs) => (
                <div key={`${rs[0].gender}|${rs[0].event}`}>
                  <h3 className="mb-1.5 text-xs font-semibold uppercase tracking-wide text-fg-subtle">
                    {sexLabel(rs[0].gender) === "Men" ? "Men's" : "Women's"} {rs[0].event}
                  </h3>
                  <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-raised">
                    {rs.map((r) => (
                      <li key={r.key} className="px-4 py-2.5">
                        <div className="flex flex-wrap items-baseline gap-x-2.5 gap-y-1">
                          <span className="text-sm text-fg-muted">{relayDetail(r) || "Stevens"}</span>
                          <Place place={r.place} prelim={!!r.round && !/^f/i.test(r.round)} />
                          <a
                            href={r.link}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="ml-auto font-mono tabular-nums text-fg no-underline hover:text-brand-ink hover:underline"
                          >
                            {formatMark(r.mark, "time")}
                          </a>
                          <AllTimeBadge rank={r.all_time_rank} pending={r.all_time_pending} />
                        </div>
                        {r.legs.length > 0 && (
                          <p className="mt-1 text-sm leading-relaxed">
                            {r.legs.map((l, i) => (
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
                            ))}
                          </p>
                        )}
                      </li>
                    ))}
                  </ul>
                </div>
              ))}
            </div>
          </section>
        )}
      </div>
    </>
  );
}
