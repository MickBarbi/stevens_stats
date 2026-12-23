import Link from "@/components/ui/Link";
import { ExternalLink, Sparkles } from "lucide-react";
import { weekendRecap, type RecapStandout } from "@/lib/data";
import { plural, formatMark, improvementLabel, markKind, ordinal } from "@/lib/format";
import { xcIsLatest, xcWeekendRecap, type XcRecapStandout } from "@/lib/xcHome";
import { formatXcTime, xcDistanceName, xcGap } from "@/lib/xc";
import Place from "@/components/ui/Place";
import HonorChip from "@/components/HonorChip";
import { dateRange, recapLinks } from "@/lib/schedule";
import Badge from "@/components/ui/Badge";
import AllTimeBadge from "@/components/AllTimeBadge";
import Card from "@/components/ui/Card";
import JumpLink from "@/components/ui/JumpLink";
import CardTitle from "@/components/ui/CardTitle";


/** A result's mark, linked to TFRRS when there's a link. */
function MarkLink({ text, href }: { text: string; href: string | null }) {
  return href ? (
    <a href={href} target="_blank" rel="noopener noreferrer" className="hover:text-link hover:underline">
      {text}
    </a>
  ) : (
    <>{text}</>
  );
}

// Standouts share one grid, both sports, so each column lines up down the
// list whatever the name or chip lengths. Phone: name | event | mark, then
// place and honors on a second line. Desktop: name | honors | event | mark |
// place, the honor next to the name (it matters more than the place).
const STANDOUTS =
  "grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] sm:gap-x-4";

function StandoutRow({
  name,
  honors,
  event,
  mark,
  place,
  below,
}: {
  name: React.ReactNode;
  honors: React.ReactNode;
  event: React.ReactNode;
  mark: React.ReactNode;
  place: React.ReactNode;
  below?: React.ReactNode; // a relay's legs, on a line of its own
}) {
  return (
    <li className="col-span-3 grid grid-cols-subgrid items-baseline gap-y-0.5 py-2 sm:col-span-5">
      <span className="min-w-0 truncate font-medium text-fg sm:order-1">{name}</span>
      <span className="text-right text-sm text-fg-muted sm:order-3">{event}</span>
      <span className="text-right font-mono tabular-nums text-fg sm:order-4">{mark}</span>
      <span className="col-span-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:contents">
        <span className="sm:order-5 sm:text-right">{place}</span>
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:order-2">{honors}</span>
      </span>
      {below && <span className="col-span-3 text-sm text-fg-muted sm:order-6 sm:col-span-5">{below}</span>}
    </li>
  );
}

/** A PB chip with how much it improved by. */
function PbGain({ gain }: { gain: string }) {
  return (
    <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
      <Badge kind="pb" />
      <span className="text-xs font-medium text-pb">{gain}</span>
    </span>
  );
}

const athleteLink = (id: number, name: string) => (
  <Link href={`/athlete/${id}`} className="hover:text-link">
    {name}
  </Link>
);

function TrackStandout({ s }: { s: RecapStandout }) {
  const kind = markKind(s.event_id);
  return (
    <StandoutRow
      // a relay is named by its team ("Men's 4x400 Relay"), so no event beside it
      name={s.athlete_id != null ? athleteLink(s.athlete_id, s.name) : s.name}
      event={s.relay ? null : s.event_name}
      mark={<MarkLink text={formatMark(s.mark, kind)} href={s.result_link} />}
      place={<Place place={s.place} prelim={s.prelim} />}
      honors={
        <>
          {s.title && <HonorChip honor={s.title} />}
          {s.rank != null && <AllTimeBadge rank={s.rank} pending={s.pending} />}
          {s.kind === "qual" && s.qualifier && <Badge kind={s.qualifier} />}
          {s.kind === "pb" && s.pb_delta != null && <PbGain gain={improvementLabel(s.pb_delta, kind)} />}
        </>
      }
      below={
        s.relay &&
        s.relay.map((l, i) => (
          <span key={i}>
            {i > 0 && ", "}
            {l.athlete_id ? athleteLink(l.athlete_id, l.name) : l.name}
          </span>
        ))
      }
    />
  );
}

function XcStandout({ s }: { s: XcRecapStandout }) {
  return (
    <StandoutRow
      name={athleteLink(s.athlete_id, s.name)}
      event={xcDistanceName(s.distance)}
      mark={<MarkLink text={formatXcTime(s.mark)} href={s.link} />}
      place={<Place place={s.place} />}
      honors={
        <>
          {s.title && <HonorChip honor={s.title} />}
          {s.rank != null && <AllTimeBadge rank={s.rank} pending={false} />}
          {s.pb_delta != null && <PbGain gain={`−${xcGap(s.pb_delta)}`} />}
        </>
      }
    />
  );
}

/** The card both sports share: the meet(s), what happened in a line, the
 *  standouts, and links to the write-ups and every result. */
function RecapCard({
  sport,
  start,
  end,
  meets,
  extra,
  stats,
  standouts,
  recaps,
}: {
  sport?: string; // "Cross country", beside the title
  start: string;
  end: string;
  meets: { name: string; slug: string }[];
  extra?: React.ReactNode; // cross country's team places
  stats: string[];
  standouts: React.ReactNode[];
  recaps: Parameters<typeof recapLinks>[0];
}) {
  const links = recapLinks(recaps);
  return (
    <Card className="flex h-full flex-col p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <CardTitle icon={Sparkles}>
          {meets.length > 1 ? "Latest meets" : "Latest meet"}
          {sport && ` · ${sport}`}
        </CardTitle>
        <span className="text-sm text-fg-subtle">{dateRange(start, end)}</span>
      </div>

      <p className="mt-3 text-lg font-semibold leading-snug text-fg">
        {meets.map((m, i) => (
          <span key={m.slug}>
            {i > 0 && <span className="text-fg-subtle"> · </span>}
            <Link href={`/meet/${m.slug}`} className="hover:text-link">
              {m.name}
            </Link>
          </span>
        ))}
      </p>
      {extra}
      <p className="mt-1 text-sm text-fg-muted">{stats.join(" · ")}</p>

      {standouts.length > 0 && (
        <>
          <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-fg-subtle">
            Standouts
          </h3>
          <ul className={`divide-y divide-border ${STANDOUTS}`}>{standouts}</ul>
        </>
      )}

      <div className="mt-auto flex flex-wrap gap-x-4 gap-y-1 pt-4 text-sm">
        {links.map((l) => (
          <a
            key={l.url}
            href={l.url}
            target="_blank"
            rel="noopener noreferrer"
            className="inline-flex items-center gap-1 text-link hover:underline"
          >
            {l.label} <ExternalLink className="h-3 w-3" aria-hidden />
          </a>
        ))}
        <JumpLink to="latest-results" className="text-link hover:underline">
          Every result ↓
        </JumpLink>
      </div>
    </Card>
  );
}

/** The fall version: a cross country weekend, led by the team places. */
function XcRecap() {
  const r = xcWeekendRecap();
  if (!r) return null;
  const manyMeets = r.meets.length > 1;
  const stats = [
    plural(r.runners, "runner"),
    r.honors > 0 && plural(r.honors, "honor"),
    r.pbs > 0 && plural(r.pbs, "PB"),
    r.sbs > 0 && plural(r.sbs, "SB"),
    r.records > 0 && plural(r.records, "school record"),
    r.top10 > 0 && plural(r.top10, "top-10 time"),
  ].filter((x): x is string => !!x);

  return (
    <RecapCard
      sport="Cross country"
      start={r.start}
      end={r.end}
      meets={r.meets}
      recaps={r.recaps}
      stats={stats}
      extra={
        r.races.length > 0 && (
          <ul className="mt-2 flex flex-wrap gap-x-5 gap-y-1">
            {r.races.map((x) => (
              <li key={`${x.meet_slug}-${x.name}`} className="text-sm text-fg-muted">
                {x.name}
                {manyMeets && <span className="text-fg-subtle"> ({r.meets.find((m) => m.slug === x.meet_slug)?.name})</span>}{" "}
                <span className="font-semibold text-fg">{ordinal(x.place)}</span> of {x.teams}
                {x.score != null && <span className="text-fg-subtle"> · {x.score} pts</span>}
              </li>
            ))}
          </ul>
        )
      }
      standouts={r.standouts.map((s) => <XcStandout key={s.athlete_id} s={s} />)}
    />
  );
}

/** The latest meet weekend at a glance: totals, standouts, and links to the
 *  meet pages and Stevens Athletics' own write-ups. The full list of results
 *  is the feed below it. */
export default function WeekendRecap() {
  // in the fall, until indoor starts, the newest meet is a cross country one
  if (xcIsLatest()) return <XcRecap />;
  const r = weekendRecap();
  if (!r) return null;

  const stats = [
    plural(r.athletes, "athlete"),
    r.titles > 0 && plural(r.titles, "title"),
    r.relays > 0 && plural(r.relays, "relay"),
    r.pbs > 0 && plural(r.pbs, "PB"),
    r.sbs > 0 && plural(r.sbs, "SB"),
    r.records > 0 && plural(r.records, "school record"),
    r.top10 > 0 && plural(r.top10, "top-10 mark"),
    r.qualifiers > 0 && plural(r.qualifiers, "new qualifier"),
  ].filter((x): x is string => !!x);
  return (
    <RecapCard
      start={r.start}
      end={r.end}
      meets={r.meets}
      recaps={r.recaps}
      stats={stats}
      standouts={r.standouts.map((s) => (
        <TrackStandout key={`${s.athlete_id ?? s.name}-${s.event_id}`} s={s} />
      ))}
    />
  );
}
