import type { Metadata } from "next";
import Link from "next/link";
import { clippingDate, clippings, isHighlight } from "@/lib/archives";
import { pageMetadata } from "@/lib/site";
import PageHeader from "@/components/ui/PageHeader";
import ShareButton from "@/components/ui/ShareButton";
import ArchivesClient, { type ArchiveItem } from "./ArchivesClient";

export const metadata: Metadata = pageMetadata({
  title: "From the Archives",
  description:
    "Stevens cross country and track & field in the Stute, 1905–2000: race " +
    "reports, school records and championships from the student newspaper, " +
    "transcribed from the original clippings.",
  path: "/history/archives",
  ownImage: true,
});

export default function ArchivesPage() {
  const all = clippings();
  const items: ArchiveItem[] = all.map((c) => ({
    id: c.id,
    date: clippingDate(c, false),
    year: c.year,
    headline: c.headline,
    headline_added: c.headline_added ?? false,
    summary: c.summary,
    sport: c.sport,
    kind:
      c.notability === "record"
        ? "Record"
        : c.notability === "championship"
          ? "Championship"
          : c.notability === "both"
            ? "Record · Championship"
            : c.notability === "notable_alumnus"
              ? "Notable alum"
              : null,
    highlight: isHighlight(c.notability),
    names: c.names.map((n) => n.name),
    meet: c.meet_or_event ?? null,
    refs: [...new Set(c.names.flatMap((n) => (n.href ? [n.href] : [])))],
  }));

  return (
    <div>
      <PageHeader title="From the Archives" share={<ShareButton title="From the Archives — Stevens Stats" />} />
      <p className="-mt-3 mb-6 max-w-2xl text-sm text-fg-muted">
        Stevens cross country and track &amp; field in the <i>Stute</i>, the
        student newspaper: {all.length} clippings from {all[0].year} to{" "}
        {all.at(-1)!.year}. Transcribed from scans of the original pages, so a
        name or time may be misread; each clipping notes anything that was hard
        to make out. Part of the{" "}
        <Link href="/history" className="text-link hover:underline">
          program history
        </Link>
        .
      </p>
      <ArchivesClient items={items} />
    </div>
  );
}
