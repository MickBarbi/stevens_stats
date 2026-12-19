import type { Metadata } from "next";
import { notFound } from "next/navigation";
import Link from "next/link";
import { ChevronLeft, ChevronRight, Info } from "lucide-react";
import { SPORT_LABEL, clippingById, clippingDate, clippingSource, clippings } from "@/lib/archives";
import { SITE_URL, pageMetadata } from "@/lib/site";
import JsonLd from "@/components/JsonLd";
import ShareButton from "@/components/ui/ShareButton";
import Card from "@/components/ui/Card";

export function generateStaticParams() {
  return clippings().map((c) => ({ id: c.id }));
}

export const dynamicParams = false;

export async function generateMetadata({
  params,
}: {
  params: Promise<{ id: string }>;
}): Promise<Metadata> {
  const c = clippingById((await params).id);
  if (!c) return {};
  const base = pageMetadata({
    title: `${c.headline} (${c.year})`,
    ogTitle: `${c.headline}: Stevens Track & Field archives, ${c.year}`,
    description: c.summary,
    path: `/history/archives/${c.id}`,
  });
  // og:image comes from ./opengraph-image.tsx; pageMetadata would name the
  // site-wide card instead, so drop its images and let this segment's win.
  const without = <T extends { images?: unknown }>(o: T) =>
    Object.fromEntries(Object.entries(o).filter(([k]) => k !== "images"));
  return {
    ...base,
    openGraph: { ...without(base.openGraph), type: "article" },
    twitter: without(base.twitter),
  };
}

// A transcription paragraph; runs of "- " lines (results summaries) render as a list.
function Paragraph({ text }: { text: string }) {
  const runs: { list: boolean; lines: string[] }[] = [];
  for (const line of text.split("\n")) {
    const list = /^\s*[-•]\s+/.test(line);
    const last = runs.at(-1);
    if (last && last.list === list) last.lines.push(list ? line.replace(/^\s*[-•]\s+/, "") : line);
    else runs.push({ list, lines: [list ? line.replace(/^\s*[-•]\s+/, "") : line] });
  }
  return (
    <>
      {runs.map((r, k) =>
        r.list ? (
          <ul key={k} className="list-disc space-y-1 pl-5 marker:text-fg-subtle">
            {r.lines.map((l, j) => (
              <li key={j}>{l}</li>
            ))}
          </ul>
        ) : (
          <p key={k} className="whitespace-pre-line">
            {r.lines.join("\n")}
          </p>
        )
      )}
    </>
  );
}

const KIND: Record<string, string> = {
  record: "Record",
  championship: "Championship",
  both: "Record · Championship",
  notable_alumnus: "Notable alum",
};

export default async function ClippingPage({
  params,
}: {
  params: Promise<{ id: string }>;
}) {
  const c = clippingById((await params).id);
  if (!c) notFound();
  const all = clippings();
  const i = all.findIndex((x) => x.id === c.id);
  const prev = all[i - 1];
  const next = all[i + 1];
  const paragraphs = c.transcription.split(/\n\s*\n/).map((p) => p.trim()).filter(Boolean);
  const source = clippingSource(c);
  const linked = c.names.filter((n) => n.href);
  const plain = c.names.filter((n) => !n.href);
  // Search engines: a newspaper article from the paper's archive.
  const jsonLd = {
    "@context": "https://schema.org",
    "@type": "NewsArticle",
    headline: c.headline.slice(0, 110),
    description: c.summary,
    url: `${SITE_URL}/history/archives/${c.id}`,
    image: `${SITE_URL}/history/archives/${c.id}/opengraph-image`,
    ...(c.date_confidence === "exact" ? { datePublished: c.date } : {}),
    isPartOf: { "@type": "Periodical", name: source.paper },
    about: { "@type": "SportsTeam", name: "Stevens Institute of Technology Track & Field" },
    ...(c.names.length ? { mentions: c.names.map((n) => ({ "@type": "Person", name: n.name })) } : {}),
    ...(source.url ? { isBasedOn: source.url } : {}),
  };

  return (
    <div className="mx-auto max-w-3xl">
      <JsonLd data={jsonLd} />
      <Link href="/history/archives" className="mb-4 inline-flex items-center gap-1 text-sm text-link hover:underline">
        <ChevronLeft className="h-4 w-4" aria-hidden />
        From the Archives
      </Link>

      <article className="[overflow-wrap:anywhere]">
        <div className="flex items-start justify-between gap-3">
          <div className="flex flex-wrap items-baseline gap-x-2 gap-y-1 text-sm text-fg-subtle">
            <span>{clippingDate(c)}</span>
            {SPORT_LABEL[c.sport] && <span>· {SPORT_LABEL[c.sport]}</span>}
            <span>
              · <i>{source.paper}</i>
            </span>
            {KIND[c.notability] && (
              <span className="rounded-full border border-current px-1.5 py-px text-[0.65rem] font-bold uppercase leading-none tracking-wide text-brand">
                {KIND[c.notability]}
              </span>
            )}
          </div>
          <ShareButton title={`${c.headline} (${c.year}) — From the Archives`} />
        </div>
        <h1 className={`mt-2 text-2xl font-bold leading-tight text-fg sm:text-3xl ${c.headline_added ? "italic" : ""}`}>
          {c.headline}
        </h1>
        {c.headline_added && (
          <p className="mt-1 text-xs text-fg-subtle">No headline on the clipping; this one describes it.</p>
        )}
        <p className="mt-3 text-fg-muted">{c.summary}</p>

        <Card className="mt-6 p-5 sm:p-6">
          <div className="space-y-3 font-serif text-[1.02rem] leading-relaxed text-fg">
            {paragraphs.map((p, k) => (
              <Paragraph key={k} text={p} />
            ))}
          </div>
        </Card>

        {(c.confidence_notes || c.notability_note) && (
          <div className="mt-4 flex gap-2 text-sm text-fg-muted">
            <Info className="mt-0.5 h-4 w-4 shrink-0 text-fg-subtle" aria-hidden />
            <div className="space-y-1">
              {c.notability_note && <p>{c.notability_note}</p>}
              {c.confidence_notes && <p>Transcription note: {c.confidence_notes}</p>}
            </div>
          </div>
        )}

        {c.names.length > 0 && (
          <section className="mt-6">
            <h2 className="mb-2 text-xs font-semibold uppercase tracking-wide text-fg-subtle">Named in this clipping</h2>
            <p className="text-sm leading-relaxed text-fg">
              {linked.map((n, k) => (
                <span key={n.name}>
                  {k > 0 && ", "}
                  <Link href={n.href!} className="font-medium text-link hover:underline" title={n.label ?? undefined}>
                    {n.name}
                  </Link>
                </span>
              ))}
              {linked.length > 0 && plain.length > 0 && ", "}
              {plain.map((n) => n.name).join(", ")}
            </p>
          </section>
        )}

        <p className="mt-6 text-xs text-fg-subtle">
          {source.url ? (
            <>
              Transcribed from the scanned page in the{" "}
              <a href={source.url} className="text-link hover:underline" target="_blank" rel="noopener noreferrer">
                Stevens digital archives
              </a>{" "}
              (<i>{source.paper}</i>, {source.where}).
            </>
          ) : (
            <>Transcribed from a scan of the original clipping ({c.deck}, slide {c.slide}).</>
          )}{" "}
          A name or time may be misread.
        </p>
      </article>

      <nav className="mt-8 flex justify-between gap-4 border-t border-border pt-4 text-sm" aria-label="Other clippings">
        {prev ? (
          <Link href={`/history/archives/${prev.id}`} className="group flex max-w-[48%] items-start gap-1 text-fg-muted hover:text-fg">
            <ChevronLeft className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
            <span>
              <span className="block text-xs text-fg-subtle">{clippingDate(prev, false)}</span>
              {prev.headline}
            </span>
          </Link>
        ) : <span />}
        {next && (
          <Link href={`/history/archives/${next.id}`} className="group flex max-w-[48%] items-start gap-1 text-right text-fg-muted hover:text-fg">
            <span>
              <span className="block text-xs text-fg-subtle">{clippingDate(next, false)}</span>
              {next.headline}
            </span>
            <ChevronRight className="mt-0.5 h-4 w-4 shrink-0" aria-hidden />
          </Link>
        )}
      </nav>
    </div>
  );
}
