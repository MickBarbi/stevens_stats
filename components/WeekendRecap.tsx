import Link from "@/components/ui/Link";
import { ExternalLink, Sparkles } from "lucide-react";
import { weekendRecap, type RecapStandout } from "@/lib/data";
import { formatMark, improvementLabel, markKind, ordinal } from "@/lib/format";
import { xcIsLatest, xcWeekendRecap, type XcRecapStandout } from "@/lib/xcHome";
import { formatXcTime, xcDistanceName, xcGap } from "@/lib/xc";
import Place from "@/components/ui/Place";
import XcHonorChip from "@/components/XcHonorChip";
import { dateRange, recapLinks } from "@/lib/schedule";
import Badge from "@/components/ui/Badge";
import AllTimeBadge from "@/components/AllTimeBadge";
import Card from "@/components/ui/Card";
import JumpLink from "@/components/ui/JumpLink";

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

function Standout({ s }: { s: RecapStandout }) {
  return (
    <li className="flex flex-wrap items-baseline gap-x-2 gap-y-0.5 py-2">
      {s.athlete_id != null ? (
        <>
          <Link
            href={`/athlete/${s.athlete_id}`}
            className="font-medium text-fg hover:text-link"
          >
            {s.name}
          </Link>
          <span className="text-sm text-fg-muted">{s.event_name}</span>
        </>
      ) : (
        <span className="font-medium text-fg">{s.name}</span>
      )}
      <span className="font-mono tabular-nums text-fg">
        {s.result_link ? (
          <a
            href={s.result_link}
            target="_blank"
            rel="noopener noreferrer"
            className="hover:text-link hover:underline"
          >
            {formatMark(s.mark, markKind(s.event_id))}
          </a>
        ) : (
          formatMark(s.mark, markKind(s.event_id))
        )}
      </span>
      <span className="flex items-baseline gap-2">
        {s.title && (
          <span className="inline-flex items-center whitespace-nowrap rounded-full border border-gold-edge bg-gold px-1.5 py-px text-2xs font-bold uppercase leading-none tracking-wide text-gold-fg">
            {s.title}
          </span>
        )}
        {s.rank != null && (
          <AllTimeBadge rank={s.rank} pending={s.pending} />
        )}
        {s.kind === "qual" && s.qualifier && <Badge kind={s.qualifier} />}
        {s.kind === "pb" && s.pb_delta != null && (
          <>
            <Badge kind="pb" />
            <span className="text-xs font-medium text-pb">{improvementLabel(s.pb_delta, markKind(s.event_id))}</span>
          </>
        )}
      </span>
      {s.relay && (
        <span className="w-full text-sm text-fg-muted">
          {s.relay.map((l, i) => (
            <span key={i}>
              {i > 0 && ", "}
              {l.athlete_id ? (
                <Link href={`/athlete/${l.athlete_id}`} className="hover:text-link">
                  {l.name}
                </Link>
              ) : (
                l.name
              )}
            </span>
          ))}
        </span>
      )}
    </li>
  );
}

// Standouts share one grid, so each column lines up down the list whatever
// the name or chip lengths. Phone: name | distance | time, then place and
// honors on a second line. Desktop: name | honors | distance | time | place,
// the honor next to the name (it matters more than the place).
const XC_STANDOUTS =
  "grid grid-cols-[minmax(0,1fr)_auto_auto] gap-x-3 sm:grid-cols-[auto_minmax(0,1fr)_auto_auto_auto] sm:gap-x-4";

function XcStandout({ s }: { s: XcRecapStandout }) {
  return (
    <li className="col-span-3 grid grid-cols-subgrid items-baseline gap-y-0.5 py-2 sm:col-span-5">
      <Link href={`/athlete/${s.athlete_id}`} className="min-w-0 truncate font-medium text-fg hover:text-link sm:order-1">
        {s.name}
      </Link>
      <span className="text-right text-sm text-fg-muted sm:order-3">{xcDistanceName(s.distance)}</span>
      <span className="text-right font-mono tabular-nums text-fg sm:order-4">
        <a href={s.link} target="_blank" rel="noopener noreferrer" className="hover:text-link hover:underline">
          {formatXcTime(s.mark)}
        </a>
      </span>
      <span className="col-span-3 flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:contents">
        <span className="sm:order-5 sm:text-right">
          <Place place={s.place} />
        </span>
        <span className="flex flex-wrap items-baseline gap-x-2 gap-y-1 sm:order-2">
          {s.title && <XcHonorChip honor={s.title} />}
          {s.rank != null && <AllTimeBadge rank={s.rank} pending={false} />}
          {s.pb_delta != null && (
            <span className="inline-flex items-baseline gap-1.5 whitespace-nowrap">
              <Badge kind="pb" />
              <span className="text-xs font-medium text-pb">−{xcGap(s.pb_delta)}</span>
            </span>
          )}
        </span>
      </span>
    </li>
  );
}

/** The fall version: a cross country weekend, led by the team places. */
function XcRecap() {
  const r = xcWeekendRecap();
  if (!r) return null;

  const stats = [
    plural(r.runners, "runner"),
    r.honors > 0 && plural(r.honors, "honor"),
    r.pbs > 0 && plural(r.pbs, "PB"),
    r.sbs > 0 && plural(r.sbs, "SB"),
    r.records > 0 && plural(r.records, "school record"),
    r.top10 > 0 && plural(r.top10, "top-10 time"),
  ].filter(Boolean);
  const links = recapLinks(r.recaps);
  const manyMeets = r.meets.length > 1;

  return (
    <Card className="flex h-full flex-col p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-fg">
          <Sparkles className="h-4 w-4 text-brand-ink" aria-hidden />
          Latest meets · Cross country
        </h2>
        <span className="text-sm text-fg-subtle">{dateRange(r.start, r.end)}</span>
      </div>

      <p className="mt-3 text-lg font-semibold leading-snug text-fg">
        {r.meets.map((m, i) => (
          <span key={m.slug}>
            {i > 0 && <span className="text-fg-subtle"> · </span>}
            <Link href={`/meet/${m.slug}`} className="hover:text-link">
              {m.name}
            </Link>
          </span>
        ))}
      </p>
      {r.races.length > 0 && (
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
      )}
      <p className="mt-1 text-sm text-fg-muted">{stats.join(" · ")}</p>

      {r.standouts.length > 0 && (
        <>
          <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-fg-subtle">
            Standouts
          </h3>
          <ul className={`divide-y divide-border ${XC_STANDOUTS}`}>
            {r.standouts.map((s) => (
              <XcStandout key={s.athlete_id} s={s} />
            ))}
          </ul>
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
  ].filter(Boolean);
  const links = recapLinks(r.recaps);

  return (
    <Card className="flex h-full flex-col p-5">
      <div className="flex flex-wrap items-baseline justify-between gap-x-3 gap-y-1">
        <h2 className="flex items-center gap-2 text-sm font-bold uppercase tracking-wide text-fg">
          <Sparkles className="h-4 w-4 text-brand-ink" aria-hidden />
          Latest meets
        </h2>
        <span className="text-sm text-fg-subtle">{dateRange(r.start, r.end)}</span>
      </div>

      <p className="mt-3 text-lg font-semibold leading-snug text-fg">
        {r.meets.map((m, i) => (
          <span key={m.slug}>
            {i > 0 && <span className="text-fg-subtle"> · </span>}
            <Link href={`/meet/${m.slug}`} className="hover:text-link">
              {m.name}
            </Link>
          </span>
        ))}
      </p>
      <p className="mt-1 text-sm text-fg-muted">{stats.join(" · ")}</p>

      {r.standouts.length > 0 && (
        <>
          <h3 className="mt-4 text-xs font-semibold uppercase tracking-wide text-fg-subtle">
            Standouts
          </h3>
          <ul className="divide-y divide-border">
            {r.standouts.map((s) => (
              <Standout key={`${s.athlete_id}-${s.event_id}`} s={s} />
            ))}
          </ul>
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
