import Link from "@/components/ui/Link";
import { Trophy } from "lucide-react";
import { currentSeason, meetBySlug, parseMeetLink, seasonHighlights, xcYearOf, type SeasonRecord } from "@/lib/data";
import { recordsHref } from "@/lib/recordsPath";
import RelayName from "@/components/ui/RelayName";
import { xcIsLatest, xcSeasonHighlights } from "@/lib/xcHome";

const fmtDate = (iso: string) =>
  new Date(iso + "T00:00:00").toLocaleDateString(undefined, {
    month: "long",
    day: "numeric",
  });

// a cross country record sits in the same list, with season "xc"
type StripRecord = Omit<SeasonRecord, "season"> & {
  season: SeasonRecord["season"] | "xc";
  meet: { name: string; slug: string } | null;
};

/** "Men's Indoor Triple Jump", "Women's 6K Cross Country". */
const eventTitle = (r: StripRecord): string => {
  const who = r.gender === "m" ? "Men's" : "Women's";
  return r.season === "xc"
    ? `${who} ${r.event_name} Cross Country`
    : `${who} ${r.season === "indoor" ? "Indoor" : "Outdoor"} ${r.event_name}`;
};

/** The meet page for a track record's TFRRS link, when the site has one. */
const trackMeet = (link: string | null): StripRecord["meet"] => {
  const m = parseMeetLink(link);
  return m && meetBySlug(m.slug) ? { name: m.name, slug: m.slug } : null;
};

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
    ...track.records.map((r) => ({ ...r, meet: trackMeet(r.link) })),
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

        {/* rows: the athlete leads. Desktop spreads one record across the
            board: who and what on the left, when and where in the middle,
            the mark on the right. Phone stacks the same, name and mark big. */}
        <ul className="divide-y divide-[color-mix(in_srgb,var(--brand)_16%,transparent)]">
          {records.map((r, i) => (
            <li
              key={i}
              className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-4 gap-y-1 px-4 py-4 sm:grid-cols-[minmax(0,5fr)_minmax(0,4fr)_auto] sm:gap-x-8 sm:px-6 sm:py-5"
            >
              <div className="min-w-0">
                <p className={`font-bold leading-tight text-fg ${r.relay ? "text-base sm:text-xl" : "text-xl sm:text-3xl"}`}>
                  <Athletes r={r} />
                </p>
                <p className="mt-1 text-sm font-semibold text-brand-ink sm:text-lg">{eventTitle(r)}</p>
              </div>
              <p className="col-start-1 row-start-2 text-sm text-fg-muted sm:col-start-2 sm:row-start-1 sm:text-lg">
                {r.date && <span className="font-medium text-fg sm:block sm:text-xl">{fmtDate(r.date)}</span>}
                {r.date && r.meet && <span className="sm:hidden"> · </span>}
                {r.meet && (
                  <Link href={`/meet/${r.meet.slug}`} className="hover:text-brand-ink hover:underline sm:mt-0.5 sm:block">
                    {r.meet.name}
                  </Link>
                )}
              </p>
              <p className="col-start-2 row-span-2 row-start-1 text-right font-mono text-3xl font-bold leading-none tracking-tight tabular-nums text-brand-ink sm:col-start-3 sm:row-span-1 sm:text-5xl">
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
              </p>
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
