import Link from "@/components/ui/Link";
import { Trophy } from "lucide-react";
import { currentSeason, seasonHighlights, xcYearOf, type SeasonRecord } from "@/lib/data";
import { recordsHref } from "@/lib/recordsPath";
import RelayName from "@/components/ui/RelayName";
import { xcIsLatest, xcSeasonHighlights } from "@/lib/xcHome";

const fmtDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString(undefined, {
    month: "short",
    day: "numeric",
  });

// a cross country record sits in the same list, with season "xc"
type StripRecord = Omit<SeasonRecord, "season"> & { season: SeasonRecord["season"] | "xc" };

const SEASON_LABEL = { indoor: "Indoor", outdoor: "Outdoor", xc: "Cross Country" };

function Athletes({ r }: { r: StripRecord }) {
  if (r.relay && r.members) {
    return (
      <>
        {r.members.map((m, i) => (
          <span key={i}>
            {i > 0 && ", "}
            {m.athlete_id ? (
              <Link href={`/athlete/${m.athlete_id}`} className="hover:text-brand-ink">
                <RelayName name={m.name} />
              </Link>
            ) : (
              <RelayName name={m.name} />
            )}
          </span>
        ))}
      </>
    );
  }
  if (r.athlete_id) {
    return (
      <Link href={`/athlete/${r.athlete_id}`} className="hover:text-brand-ink">
        {r.name}
      </Link>
    );
  }
  return <>{r.name}</>;
}

/** "School records this season" strip for the home page — the fastest,
 *  longest and highest marks in program history, so it gets its own
 *  brand-lit panel. Renders nothing between seasons. */
export default function RecordsStrip() {
  // the season rolls over Aug 1, not Sept 1, so a record at a late-August
  // XC opener shows straight away (xcYearOf: Aug+ is next year's)
  const track = seasonHighlights(new Date(), xcYearOf(new Date().toISOString().slice(0, 10)));
  const { seasonYear } = track;
  const xc = xcSeasonHighlights(seasonYear);
  const records: StripRecord[] = [
    ...track.records,
    ...xc.records.map((r) => ({ ...r, season: "xc" as const, relay: false, members: null })),
  ].sort(
    (a, b) =>
      (b.date ?? "").localeCompare(a.date ?? "") ||
      a.event_name.localeCompare(b.event_name)
  );
  const topTenCount = track.topTenCount + xc.topTenCount;
  if (records.length === 0) return null;

  const label = `${seasonYear - 1}–${String(seasonYear).slice(-2)}`;

  return (
    <section aria-labelledby="school-records">
      <div className="overflow-hidden rounded-card border border-[color-mix(in_srgb,var(--brand)_28%,var(--border))] bg-brand-wash shadow-card">
        {/* header */}
        <div className="flex items-center gap-2 bg-linear-to-r from-brand to-brand-hover px-4 py-2.5 text-brand-fg">
          <Trophy className="h-5 w-5 shrink-0" aria-hidden />
          <h2
            id="school-records"
            className="text-sm font-bold uppercase tracking-wide"
          >
            School Records
            <span className="font-medium text-brand-fg/75"> · {label}</span>
          </h2>
        </div>

        {/* rows: the athlete leads. Phone: the event, then the mark and the
            name big, the date after. Desktop: one row, columns lined up. */}
        <ul className="divide-y divide-[color-mix(in_srgb,var(--brand)_16%,transparent)]">
          {records.map((r, i) => (
            <li
              key={i}
              className="px-4 py-3 sm:grid sm:grid-cols-[minmax(0,13rem)_auto_minmax(0,1fr)_auto] sm:items-baseline sm:gap-x-6 sm:py-3.5"
            >
              <p className="text-2xs font-semibold uppercase tracking-wide text-fg-subtle sm:text-xs">
                {r.event_name}
                <span className="block sm:mt-0.5">
                  {r.gender === "m" ? "Men" : "Women"}
                  {" · "}
                  {SEASON_LABEL[r.season]}
                </span>
              </p>
              <div className="mt-1 flex flex-wrap items-baseline gap-x-3 gap-y-1 sm:contents">
                <span className="font-mono text-2xl font-bold leading-none tracking-tight tabular-nums text-brand-ink sm:text-3xl">
                  {r.link ? (
                    <a
                      href={r.link}
                      target="_blank"
                      rel="noopener noreferrer"
                      className="no-underline hover:underline"
                    >
                      {r.mark}
                    </a>
                  ) : (
                    r.mark
                  )}
                </span>
                <span className="min-w-0 text-lg font-semibold leading-tight text-fg sm:text-2xl">
                  <Athletes r={r} />
                </span>
                {r.date && (
                  <span className="text-base font-medium text-fg-muted sm:text-xl">
                    {fmtDate(r.date)}
                  </span>
                )}
              </div>
            </li>
          ))}
        </ul>
      </div>

      <p className="mt-3 text-sm">
        {/* open the board on the season in progress (cross country in the
            fall, then indoor until Feb) */}
        <Link href={recordsHref(xcIsLatest() ? "xc" : currentSeason())} className="text-link hover:underline">
          {records.length} school record{records.length === 1 ? "" : "s"} ·{" "}
          {topTenCount} top-10 mark{topTenCount === 1 ? "" : "s"} this season — see
          the all-time board →
        </Link>
      </p>
    </section>
  );
}
