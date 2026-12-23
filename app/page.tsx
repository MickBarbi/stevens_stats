import Link from "@/components/ui/Link";
import { allMeets, fullSchedule, shiftDay, sortedPosts, xcMeets } from "@/lib/data";
import { todayIso } from "@/lib/schedule";
import { SITE_DESCRIPTION, pageMetadata } from "@/lib/site";
import Card from "@/components/ui/Card";
import PageHeader from "@/components/ui/PageHeader";
import LatestResults from "@/components/LatestResults";
import RecordsStrip from "@/components/RecordsStrip";
import OnThisDay from "@/components/OnThisDay";
import NextMeet from "@/components/NextMeet";
import WeekendRecap from "@/components/WeekendRecap";

// no `title` — the site default title is the strongest for a "Stevens stats" query
export const metadata = pageMetadata({
  description: SITE_DESCRIPTION,
  path: "/",
});

export default function HomePage() {
  const posts = sortedPosts();
  // every meet, track and cross country (the Meets page counts the same)
  const meetCount = allMeets().length + xcMeets().length;
  // the next-meet card needs only the schedule itself, not our meet links,
  // and only meets not over at build (a day's slack: the build runs on UTC,
  // a visitor in New York can still be on the day before), since in the
  // browser it only rolls forward
  const builtOn = todayIso();
  const meets = fullSchedule()
    .filter((m) => m.end >= shiftDay(builtOn, -1))
    .map(({ results, ...m }) => (void results, m));

  return (
    <div className="space-y-10">
      {/* the page's one h1, for screen readers and outlines; the visible
          sections below are h2s */}
      <h1 className="sr-only">Stevens Track &amp; Field: results, records and schedule</h1>
      {/* this season's school records lead (hides itself when there are none) */}
      <RecordsStrip />

      {/* what's next and how the latest meets went */}
      <div className="grid gap-4 lg:grid-cols-5">
        <div className="lg:col-span-2">
          <NextMeet meets={meets} builtOn={builtOn} />
        </div>
        <div className="lg:col-span-3">
          <WeekendRecap />
        </div>
      </div>

      {/* quick hits — each hides itself when it has nothing */}
      <OnThisDay />

      {posts.length > 0 && (
        <section>
          <h2 className="section-title mb-4">Team News</h2>
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {posts.map((post) => (
              <Link
                key={post.post_id}
                href={`/home/${post.post_id}`}
                className="block"
              >
                <Card interactive className="h-full p-5">
                  <h3 className="text-lg font-semibold text-fg">{post.title}</h3>
                  <p className="mt-1 text-sm text-fg-muted">{post.subheading}</p>
                  <p className="mt-4 text-xs text-fg-subtle">
                    {new Date(post.created_on).toLocaleDateString()}
                    {post.author ? ` · ${post.author}` : ""}
                  </p>
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      <section id="latest-results" className="scroll-mt-[calc(104px+env(safe-area-inset-top))]">
        <PageHeader title="Latest Results" as="h2" />
        <LatestResults />
        <p className="mt-4 text-sm">
          <Link href="/meet" className="text-link hover:underline">
            Browse all {meetCount} meets →
          </Link>
        </p>
      </section>
    </div>
  );
}
