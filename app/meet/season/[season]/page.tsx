import type { Metadata } from "next";
import { notFound } from "next/navigation";
import { ChevronLeft, ChevronRight } from "lucide-react";
import Link from "@/components/ui/Link";
import { pageMetadata } from "@/lib/site";
import PageHeader from "@/components/ui/PageHeader";
import {
  MeetRows,
  meetSeasons,
  seasonCounts,
  seasonHref,
  seasonLabel,
  seasonSlug,
} from "../../seasons";

// One competitive year's meets (/meet/season/2024-25), cross country, indoor
// and outdoor together, newest first.

export const dynamicParams = false;

export function generateStaticParams() {
  return meetSeasons().map((s) => ({ season: seasonSlug(s.year) }));
}

const find = (slug: string) => {
  const all = meetSeasons();
  const i = all.findIndex((s) => seasonSlug(s.year) === slug);
  // newest first: the next-newer season is before it, the older one after
  return i < 0 ? null : { s: all[i], newer: all[i - 1] ?? null, older: all[i + 1] ?? null };
};

export async function generateMetadata({
  params,
}: {
  params: Promise<{ season: string }>;
}): Promise<Metadata> {
  const f = find((await params).season);
  if (!f) return {};
  const label = seasonLabel(f.s.year);
  return pageMetadata({
    title: `${label} Meets`,
    ogTitle: `Stevens Track & Field and Cross Country — ${label} Meet Results`,
    path: seasonHref(f.s.year),
    description:
      `Every meet the Stevens track & field and cross country teams competed at in the ${label} ` +
      `season (${seasonCounts(f.s)}), with the team's results from each one.`,
  });
}

export default async function MeetSeasonPage({ params }: { params: Promise<{ season: string }> }) {
  const f = find((await params).season);
  if (!f) notFound();
  const { s, newer, older } = f;
  return (
    <div>
      <Link href="/meet" className="mb-4 inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ChevronLeft className="h-4 w-4" aria-hidden />
        All meets
      </Link>
      <PageHeader title={`${seasonLabel(s.year)} Season`} />
      <p className="-mt-3 mb-6 text-sm text-fg-muted">
        {s.meets.length} {s.meets.length === 1 ? "meet" : "meets"}: {seasonCounts(s)}, newest
        first.
      </p>
      <MeetRows meets={s.meets} />
      <nav aria-label="Other seasons" className="mt-6 flex justify-between gap-4 text-sm">
        {older ? (
          <Link href={seasonHref(older.year)} className="inline-flex items-center gap-1 text-link hover:underline">
            <ChevronLeft className="h-4 w-4" aria-hidden />
            {seasonLabel(older.year)}
          </Link>
        ) : (
          <span />
        )}
        {newer && (
          <Link href={seasonHref(newer.year)} className="inline-flex items-center gap-1 text-link hover:underline">
            {seasonLabel(newer.year)}
            <ChevronRight className="h-4 w-4" aria-hidden />
          </Link>
        )}
      </nav>
    </div>
  );
}
