import Link from "next/link";
import type { ReactNode } from "react";
import { History, Newspaper } from "lucide-react";
import { sortedCoaches, sortedAlumni } from "@/lib/data";
import { clippingDate, clippings, isHighlight, mentionCount } from "@/lib/archives";
import { pageMetadata } from "@/lib/site";
import PageHeader from "@/components/ui/PageHeader";
import ShareButton from "@/components/ui/ShareButton";
import Card from "@/components/ui/Card";
import EmptyState from "@/components/ui/EmptyState";
import HistoryJumpNav from "./HistoryJumpNav";
import AssistantChips from "./AssistantChips";
import RandomClipping from "./archives/RandomClipping";

// Notes are plain text plus optional in-site links written as
// [Name](/athlete/123); those render as regular site links.
const NOTE_LINK = /\[([^\]]+)\]\((\/[^)\s]*)\)/g;
function NoteText({ text }: { text: string }) {
  const out: ReactNode[] = [];
  let last = 0;
  for (const m of text.matchAll(NOTE_LINK)) {
    out.push(text.slice(last, m.index));
    out.push(
      <Link key={m.index} href={m[2]} className="text-link hover:underline">
        {m[1]}
      </Link>
    );
    last = m.index + m[0].length;
  }
  out.push(text.slice(last));
  return <>{out}</>;
}

export const metadata = pageMetadata({
  title: "Program History",
  path: "/history",
  ownImage: true,
  description:
    "Head coaches and notable alumni from Stevens track & field and cross " +
    "country history, drawn from the program's newspaper archive.",
});

/** "In the Stute: 12 clippings →", to the archive filtered to this person. */
function InTheStute({ href, name }: { href: string; name: string }) {
  const n = mentionCount(href);
  if (n === 0) return null;
  const q = new URLSearchParams({ who: href, name });
  return (
    <Link
      href={`/history/archives?${q}`}
      className="mt-2 mr-4 inline-block text-sm text-link hover:underline"
    >
      In the <i>Stute</i>: {n} {n === 1 ? "clipping" : "clippings"} →
    </Link>
  );
}

/** A few record / championship clippings spread across the decades. */
const archiveHighlights = (n = 4) => {
  const firstPerDecade = new Map<number, ReturnType<typeof clippings>[number]>();
  for (const c of clippings())
    if (isHighlight(c.notability) && !firstPerDecade.has(Math.floor(c.year / 10)))
      firstPerDecade.set(Math.floor(c.year / 10), c);
  const all = [...firstPerDecade.values()];
  if (all.length <= n) return all;
  return Array.from({ length: n }, (_, i) => all[Math.round((i * (all.length - 1)) / (n - 1))]);
};

const yearLabel = (year: number, approximate: boolean) =>
  approximate ? `${year}?` : `${year}`;

const scrollMt = "scroll-mt-[calc(144px+env(safe-area-inset-top))]";

/** Top-of-page way into the Stute archive, so it isn't only at the bottom. */
function ArchiveCallout() {
  const all = clippings();
  return (
    <Card className="flex flex-col gap-4 p-4 sm:flex-row sm:items-center sm:p-5">
      <Newspaper className="hidden h-9 w-9 shrink-0 text-brand-ink sm:block" aria-hidden />
      <div className="flex-1">
        <h2 className="font-semibold text-fg">From the Archives</h2>
        <p className="mt-1 text-sm text-fg-muted">
          {all.length} <i>Stute</i> clippings on Stevens track and cross country,{" "}
          {all[0].year}–{all.at(-1)!.year}: race reports, records, and the people below
          as the paper saw them.
        </p>
      </div>
      <div className="flex flex-wrap gap-2">
        <Link
          href="/history/archives"
          className="inline-flex items-center rounded-lg bg-brand px-3 py-2 text-sm font-semibold text-brand-fg hover:opacity-90"
        >
          Browse all →
        </Link>
        <RandomClipping />
      </div>
    </Card>
  );
}

export default function HistoryPage() {
  // Most recent coach first; gaps are shown against the next (older) entry.
  const coaches = sortedCoaches();
  const alumni = sortedAlumni();

  // Tailwind 4's space-y loses to PageHeader's own mb-6, so restore the gap
  return (
    <div className="space-y-10 [&>:first-child]:mb-10">
      <PageHeader
        title="Program History"
        share={<ShareButton title="Stevens track & field history — Stevens Stats" />}
      />
      <ArchiveCallout />
      <HistoryJumpNav />

      <section id="alumni" className={scrollMt}>
        <h2 className="section-title mb-4">Notable Alumni</h2>
        {alumni.length === 0 ? (
          <EmptyState icon={History} title="No notable alumni recorded yet." />
        ) : (
          <div className="grid gap-4 sm:grid-cols-2">
            {alumni.map((a) => (
              <div key={a.alumnus_id} id={`alumnus-${a.alumnus_id}`} className={scrollMt}>
                <Card className="h-full p-4">
                  <div className="flex flex-wrap items-baseline justify-between gap-2">
                    <span className="font-semibold text-fg">{a.name}</span>
                    <span className="text-sm text-fg-muted">{a.years_label}</span>
                  </div>
                  <p className="mt-2 text-sm text-fg">
                    <NoteText text={a.note} />
                  </p>
                  <InTheStute href={`/history#alumnus-${a.alumnus_id}`} name={a.name.split(",")[0]} />
                  {a.athlete_id != null && (
                    <Link
                      href={`/athlete/${a.athlete_id}`}
                      className="mt-2 inline-block text-sm text-link hover:underline"
                    >
                      View athlete profile →
                    </Link>
                  )}
                </Card>
              </div>
            ))}
          </div>
        )}
      </section>

      <section id="coaches" className={scrollMt}>
        <h2 className="section-title mb-4">Head Coaches</h2>
        {coaches.length === 0 ? (
          <EmptyState icon={History} title="No coaching history recorded yet." />
        ) : (
          <div className="space-y-3">
            {coaches.map((c, i) => {
              const next = coaches[i + 1]; // next-older coach, chronologically before c
              const gap = next?.end_year != null ? c.start_year - next.end_year : 0;
              return (
                <div key={c.coach_id} id={`coach-${c.coach_id}`} className={scrollMt}>
                  <Card className="p-4">
                    <div className="flex flex-wrap items-baseline justify-between gap-2">
                      <span className="font-semibold text-fg">
                        {c.name}
                        {c.athlete_id != null && (
                          <Link
                            href={`/athlete/${c.athlete_id}`}
                            className="ml-2 text-sm text-link hover:underline"
                          >
                            athlete profile
                          </Link>
                        )}
                      </span>
                      <span className="text-sm text-fg-muted">
                        {yearLabel(c.start_year, c.start_year_approximate)}
                        {" – "}
                        {c.end_year == null
                          ? "…"
                          : yearLabel(c.end_year, c.end_year_approximate)}
                      </span>
                    </div>
                    <p className="mt-1 text-sm text-fg-subtle">{c.role}</p>
                    {c.note && (
                      <p className="mt-2 text-sm text-fg">
                        <NoteText text={c.note} />
                      </p>
                    )}
                    <InTheStute href={`/history#coach-${c.coach_id}`} name={c.name} />
                    {c.assistants && c.assistants.length > 0 && (
                      <AssistantChips assistants={c.assistants} />
                    )}
                  </Card>
                  {gap > 3 && (
                    <p className="my-2 text-sm italic text-fg-subtle">
                      No head coach on record for roughly {gap} years
                    </p>
                  )}
                </div>
              );
            })}
          </div>
        )}
      </section>

      <section id="archives" className={scrollMt}>
        <div className="mb-4 flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
          <h2 className="section-title">From the Archives</h2>
          <Link href="/history/archives" className="text-sm text-link hover:underline">
            All {clippings().length} clippings →
          </Link>
        </div>
        <p className="mb-4 max-w-2xl text-sm text-fg-muted">
          Stevens cross country and track &amp; field as the <i>Stute</i> reported
          it, {clippings()[0].year}–{clippings().at(-1)!.year}: race reports,
          records and championships, transcribed from the original clippings.
        </p>
        <div className="grid gap-4 sm:grid-cols-2">
          {archiveHighlights().map((c) => (
            <Link key={c.id} href={`/history/archives/${c.id}`} className="block">
              <Card interactive className="h-full p-4">
                <p className="text-xs text-fg-subtle">{clippingDate(c, false)}</p>
                <p className="mt-1 font-semibold leading-snug text-fg">{c.headline}</p>
                <p className="mt-1 text-sm text-fg-muted">{c.summary}</p>
              </Card>
            </Link>
          ))}
        </div>
      </section>
    </div>
  );
}
