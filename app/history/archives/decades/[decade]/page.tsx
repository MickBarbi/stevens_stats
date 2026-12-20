import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "@/components/ui/Link";
import { ChevronLeft } from "lucide-react";
import { archiveDecades, archiveItem, clippings, decadeHref, decadeOf } from "@/lib/archives";
import { pageMetadata } from "@/lib/site";
import PageHeader from "@/components/ui/PageHeader";
import ShareButton from "@/components/ui/ShareButton";
import ArchivesClient from "../../ArchivesClient";

// One decade of the Stute archive (/history/archives/decades/1920s): the
// front page links here from its decade cards, so no page carries all 473
// clippings at once.

export const dynamicParams = false;

export function generateStaticParams() {
  return archiveDecades().map((d) => ({ decade: `${d.decade}s` }));
}

const decadeFrom = (param: string) =>
  archiveDecades().find((d) => `${d.decade}s` === param) ?? null;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ decade: string }>;
}): Promise<Metadata> {
  const d = decadeFrom((await params).decade);
  if (!d) return {};
  return pageMetadata({
    title: `The ${d.decade}s: From the Archives`,
    ogTitle: `Stevens Track & Field in the Stute: the ${d.decade}s`,
    description:
      d.caption ??
      `Stevens cross country and track & field in the Stute in the ${d.decade}s: ${d.count} clippings.`,
    path: decadeHref(d.decade),
  });
}

export default async function DecadePage({ params }: { params: Promise<{ decade: string }> }) {
  const d = decadeFrom((await params).decade);
  if (!d) notFound();
  const items = clippings()
    .filter((c) => decadeOf(c.year) === d.decade)
    .map(archiveItem);

  return (
    <div>
      <Link href="/history/archives" className="mb-4 inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ChevronLeft className="h-4 w-4" aria-hidden />
        From the Archives
      </Link>
      <PageHeader
        title={`The ${d.decade}s`}
        share={<ShareButton title={`The ${d.decade}s in the Stute — Stevens Stats`} />}
      />
      <p className="-mt-3 mb-6 max-w-2xl text-sm text-fg-muted">
        {d.caption && <>{d.caption} </>}
        {d.count} {d.count === 1 ? "clipping" : "clippings"} from the <i>Stute</i>.
      </p>
      <ArchivesClient decades={archiveDecades()} decade={d.decade} items={items} />
    </div>
  );
}
