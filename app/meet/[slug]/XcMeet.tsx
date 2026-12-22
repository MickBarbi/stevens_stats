// A cross country meet's page (/meet/xc-<id>-<name>): for each race Stevens
// ran, the team's place and score, the Stevens runners with their team
// scoring places, and the team scores. Track meets are the rest of page.tsx.
import { ExternalLink } from "lucide-react";
import Link from "@/components/ui/Link";
import Badge from "@/components/ui/Badge";
import Place from "@/components/ui/Place";
import PageHeader from "@/components/ui/PageHeader";
import ShareButton from "@/components/ui/ShareButton";
import JsonLd from "@/components/JsonLd";
import AllTimeBadge from "@/components/AllTimeBadge";
import XcHonorChip from "@/components/XcHonorChip";
import { athletes, xcOnlyAthletes, xcResultRows, type XcMeet, type XcRace, type XcRunner } from "@/lib/data";
import { xcRunsByResult, type XcRun } from "@/lib/xcHome";
import { ordinal } from "@/lib/format";
import { SITE_URL, TEAM_NAME } from "@/lib/site";
import MeetWeather from "@/components/MeetWeather";
import { formatXcTime, xcDistanceName, xcGap, xcKm, xcRaceName } from "@/lib/xc";

const longDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString(undefined, {
    weekday: "long",
    month: "long",
    day: "numeric",
    year: "numeric",
  });

// every runner with an athlete page (track athletes and the XC-only ones),
// by the name the site uses for them ("Izzy Gabay", not TFRRS's "Isabella")
const profileName = new Map(
  [...athletes, ...xcOnlyAthletes()].map((a) => [a.athlete_id, `${a.nickname || a.first_name} ${a.last_name}`])
);

/** "Men's 8K", "Men's 8K (Open)" when the meet had two (lib/xc.ts). */
export const raceName = (r: XcRace, meet: XcMeet) => xcRaceName(r, meet.races, meet.name);

const menFirst = (races: XcRace[]) =>
  [...races].sort((a, b) => (a.sex === b.sex ? 0 : a.sex === "m" ? -1 : 1));

/** Up to the first 10 teams, plus Stevens if it finished lower. */
const TEAMS_SHOWN = 10;

function TeamScores({ race, name }: { race: XcRace; name: string }) {
  const placed = race.teams.filter((t) => t.place != null);
  if (placed.length === 0) return null;
  const top = placed.slice(0, TEAMS_SHOWN);
  const stevensBelow = placed.slice(TEAMS_SHOWN).find((t) => t.stevens);
  const rest = placed.length - top.length;
  const row = (t: (typeof placed)[number]) => (
    <tr key={`${t.place}-${t.team}`} className={t.stevens ? "bg-brand/10 font-semibold text-fg" : undefined}>
      <td className="w-px text-center">{t.place}</td>
      <td>{t.stevens ? "Stevens" : t.team}</td>
      <td className="text-right">{t.score}</td>
    </tr>
  );
  return (
    <div className="overflow-hidden rounded-card border border-border bg-surface-raised">
      <table className="data-table">
        <caption className="sr-only">{name} team scores</caption>
        <thead>
          <tr>
            <th scope="col" className="w-px text-center">
              #
            </th>
            <th scope="col">Team</th>
            <th scope="col" className="text-right">
              Score
            </th>
          </tr>
        </thead>
        <tbody>
          {top.map(row)}
          {stevensBelow && (
            <>
              {/* the places skipped between the top 10 and Stevens */}
              <tr aria-hidden>
                <td colSpan={3} className="py-0.5 text-center leading-none text-fg-subtle">
                  ⋯
                </td>
              </tr>
              {row(stevensBelow)}
            </>
          )}
        </tbody>
      </table>
      {rest > 0 && (
        <p className="px-3 py-2 text-xs text-fg-subtle">
          {placed.length} teams scored; full standings on TFRRS.
        </p>
      )}
    </div>
  );
}

/** "19 pts" for runners 1-5, a DISP chip for 6-7 (displacers: they score
 *  no points but push other teams' runners back; the key explains it). */
function ScoringNote({ i, r, scored }: { i: number; r: XcRunner; scored: boolean }) {
  if (!scored || r.team_place == null || i >= 7) return null;
  if (i < 5)
    return (
      <span className="whitespace-nowrap text-xs text-fg-subtle">
        {r.team_place} {r.team_place === 1 ? "pt" : "pts"}
      </span>
    );
  return <DispChip />;
}

/** The displacer chip, also used in the key. */
export function DispChip() {
  return (
    <span
      title="Displacer: a team's 6th or 7th runner. Scores no points, but pushes other teams' runners back."
      className="inline-flex items-center whitespace-nowrap rounded-full border border-dashed border-fg-subtle px-1.5 py-px text-2xs font-bold uppercase leading-none tracking-wide text-fg-muted"
    >
      Disp
    </span>
  );
}

/** A row with no time is shown only when TFRRS says DNF: it lists every
 *  entrant, so most no-time rows are runners who never started (DNS), and a
 *  meet's entrants appear in each race they were entered in. Meets fetched
 *  before the scraper kept TFRRS's word have no status, so none show. */
const ranElsewhere = (u: XcRunner, race: XcRace, meet: XcMeet) =>
  meet.races.some(
    (r) => r !== race && r.runners.some((x) => x.time != null && (x.tfrrs_id ?? x.name) === (u.tfrrs_id ?? u.name))
  );

/** Within 1% of each other: a label tidied up, not a different race. */
const sameDistance = (a: string, b: string | null) => {
  const x = xcKm(a);
  const y = b ? xcKm(b) : null;
  return x != null && y != null && Math.abs(x - y) / y < 0.01;
};

/** "a 5K", "an 8K", "an 11K" */
const withArticle = (name: string) => `${/^(8|11|18)/.test(name) ? "an" : "a"} ${name}`;

/** A race is shown if Stevens was scored in it or someone finished it. */
const ranIn = (race: XcRace) => race.stevens?.place != null || race.runners.some((u) => u.time != null);

function Race({ race, meet, runs }: { race: XcRace; meet: XcMeet; runs: Map<number, XcRun> }) {
  const meetId = meet.meet_id;
  const name = raceName(race, meet);
  const st = race.stevens;
  const scored = st?.place != null;
  const teams = race.teams.filter((t) => t.place != null).length;
  const rows = xcResultRows().filter((r) => r.meet_id === meetId);
  const runners = [...race.runners]
    .filter((u) => u.time != null || (u.status === "DNF" && !ranElsewhere(u, race, meet)))
    .sort((a, b) => (a.place ?? 1e9) - (b.place ?? 1e9));
  return (
    <section>
      <h2 className="section-title mb-1">{name}</h2>
      <p className="mb-3 text-sm text-fg-muted">
        {scored ? (
          <>
            Stevens <span className="font-semibold text-fg">{ordinal(st!.place!)}</span> of {teams} teams ·{" "}
            {st!.score} points
            {st!.avg_time && <> · {st!.avg_time} average</>}
          </>
        ) : (
          <>Stevens ran without a team score</>
        )}
        {race.finishers > 0 && <> · {race.finishers} finishers</>}
        {/* scraper/xc_distances.csv: say what TFRRS has, a fold of a near-
            identical label (8.001k counted as 8K) worded apart from a real
            correction */}
        {race.tfrrs_distance && (
          <span className="block text-xs text-fg-subtle">
            {sameDistance(race.tfrrs_distance, race.distance) ? (
              <>
                TFRRS records this race as {xcDistanceName(race.tfrrs_distance)}; counted here as{" "}
                {withArticle(xcDistanceName(race.distance ?? ""))}.
              </>
            ) : (
              <>
                TFRRS lists this race as {xcDistanceName(race.tfrrs_distance)}; it was{" "}
                {withArticle(xcDistanceName(race.distance ?? ""))}.
              </>
            )}
          </span>
        )}
      </p>
      <div className="grid gap-4 lg:grid-cols-[3fr_2fr] lg:items-start">
        {/* phones: name and time on the first line, the chips under them.
            wider: one row in shared columns (name | place | honor | points |
            badges | time), so each lines up down the list and the times
            line up at the right */}
        <ul className="divide-y divide-border overflow-hidden rounded-card border border-border bg-surface-raised sm:grid sm:grid-cols-[auto_auto_auto_auto_minmax(0,1fr)_auto] sm:gap-x-3">
          {runners.map((u, i) => {
            const res =
              u.athlete_id != null && u.time != null
                ? rows.find((r) => r.athlete_id === u.athlete_id && Math.abs(r.mark - u.time!) < 0.05)
                : undefined;
            const run = res ? runs.get(res.result_id) : undefined;
            const profile = u.athlete_id != null ? profileName.get(u.athlete_id) : undefined;
            return (
              <li
                key={`${u.tfrrs_id ?? u.name}-${i}`}
                className={`grid grid-cols-[minmax(0,1fr)_auto] items-baseline gap-x-3 gap-y-1 px-4 py-2.5 sm:col-span-6 sm:grid-cols-subgrid ${run?.pb ? "feed-pb" : ""}`}
              >
                {profile ? (
                  <Link href={`/athlete/${u.athlete_id}`} className="min-w-0 font-medium text-fg hover:text-link sm:order-1">
                    {profile}
                  </Link>
                ) : (
                  <span className="min-w-0 font-medium text-fg sm:order-1">{u.name}</span>
                )}
                <span className="col-start-2 row-start-1 text-right font-mono tabular-nums text-fg sm:col-start-auto sm:row-start-auto sm:order-6">
                  {u.time != null ? formatXcTime(u.time) : "DNF"}
                </span>
                <span className="col-span-2 flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:contents">
                  <span className="sm:order-2">
                    <Place place={u.place} />
                  </span>
                  <span className="sm:order-3">{run?.honor && <XcHonorChip honor={run.honor} />}</span>
                  <span className="sm:order-4">
                    <ScoringNote i={i} r={u} scored={scored} />
                  </span>
                  <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:order-5">
                    {run && (
                      <>
                        <AllTimeBadge rank={run.rank} pending={false} />
                        {run.pb && (
                          <span className="inline-flex items-baseline gap-2 whitespace-nowrap">
                            <Badge kind="pb" />
                            {run.pb_delta != null && run.pb_delta > 0 && (
                              <span className="text-xs font-medium text-pb">−{xcGap(run.pb_delta)}</span>
                            )}
                          </span>
                        )}
                        {!run.pb && run.sb && <Badge kind="sb" />}
                        {!run.pb && run.cb && (
                          <span className="inline-flex items-baseline gap-2 whitespace-nowrap">
                            <Badge kind="cb" />
                            {run.cb_delta != null && (
                              <span className="text-xs font-medium text-cb">−{xcGap(run.cb_delta)}</span>
                            )}
                          </span>
                        )}
                      </>
                    )}
                  </span>
                </span>
              </li>
            );
          })}
        </ul>
        <TeamScores race={race} name={name} />
      </div>
    </section>
  );
}

export default function XcMeetView({ meet }: { meet: XcMeet }) {
  const runs = xcRunsByResult(meet);
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "SportsEvent",
    name: meet.name,
    startDate: meet.date,
    sport: "Cross country running",
    url: `${SITE_URL}/meet/${meet.slug}`,
    competitor: { "@type": "SportsTeam", name: TEAM_NAME },
  };
  return (
    <>
      <JsonLd data={jsonLd} />
      <PageHeader title={meet.name} share={<ShareButton title={`${meet.name} — Stevens Stats`} />} />
      {/* phone: the badge and date, the course, the TFRRS link, each on its
          own line; wider: one line with dots between */}
      <div className="-mt-3 mb-8 flex flex-col gap-y-1 text-sm text-fg-muted sm:flex-row sm:flex-wrap sm:items-center sm:gap-x-2">
        <span className="flex flex-wrap items-center gap-x-2 gap-y-1">
          {meet.championship && (
            <span className="rounded-sm bg-brand px-1.5 py-px text-2xs font-semibold uppercase tracking-wide text-brand-fg">
              {meet.championship.label} Championship
            </span>
          )}
          <span>{longDate(meet.date)}</span>
        </span>
        <span aria-hidden className="hidden sm:inline">·</span>
        <span>
          Cross country
          {meet.course && <> · {meet.course}</>}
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
      <MeetWeather meetId={meet.meet_id} sport="xc" />
      {/* the badges, for fans who don't know them */}
      <p className="-mt-5 mb-8 flex flex-wrap items-center gap-x-4 gap-y-1.5 text-xs text-fg-muted">
        <span className="inline-flex items-center gap-1.5">
          <Badge kind="pb" /> Personal best at the distance
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Badge kind="sb" /> Season best
        </span>
        <span className="inline-flex items-center gap-1.5">
          <Badge kind="cb" /> Course best: faster than their earlier runs here
        </span>
        <span className="inline-flex items-center gap-1.5">
          <DispChip /> Displacer: 6th or 7th runner, no points but pushes other teams back
        </span>
        <span className="text-fg-subtle">As of this race</span>
      </p>
      <div className="space-y-10">
        {menFirst(meet.races.filter(ranIn)).map((r) => (
          <Race key={`${r.sex}-${r.title}`} race={r} meet={meet} runs={runs} />
        ))}
      </div>
    </>
  );
}
