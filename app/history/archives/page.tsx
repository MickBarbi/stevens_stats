import type { Metadata } from "next";
import Link from "@/components/ui/Link";
import { archiveDecades, clippings } from "@/lib/archives";
import { pageMetadata } from "@/lib/site";
import PageHeader from "@/components/ui/PageHeader";
import ShareButton from "@/components/ui/ShareButton";
import ArchivesClient from "./ArchivesClient";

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
  return (
    <div>
      <PageHeader title="From the Archives" share={<ShareButton title="From the Archives — Stevens Stats" />} />
      <p className="-mt-3 mb-6 max-w-2xl text-sm text-fg-muted">
        Stevens cross country and track &amp; field in the <i>Stute</i>, the
        student newspaper: {all.length} clippings from {all[0].year} to{" "}
        {all.at(-1)!.year}. Transcribed from scans of the original pages, so a
        name or time may be misread; each clipping notes anything that was hard
        to make out. Part of the{" "}
        <Link href="/history" className="link-inline">
          program history
        </Link>
        .
      </p>
      <ArchivesClient decades={archiveDecades()} />
    </div>
  );
}
