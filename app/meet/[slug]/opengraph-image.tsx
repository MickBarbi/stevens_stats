import { ImageResponse } from "next/og";
import { allMeets, meetBySlug, xcMeetBySlug, xcMeets, xcResultRows, type MeetResult, type XcMeet } from "@/lib/data";
import { formatMark, markKind, ordinal, shortEventName } from "@/lib/format";
import { championshipOf } from "@/lib/champMeet";
import { anyAthlete, getAthlete, ogPhotoUrl } from "@/lib/ogCard";
import { xcRunsByResult } from "@/lib/xcHome";
import { shortHonor } from "@/components/HonorChip";
import { Avatar, BRAND, BRAND_DEEP, Brand, INK, MUTED, OG_SIZE, clip, initialsOf } from "@/lib/ogParts";
import { formatXcTime, xcRaceQualifier } from "@/lib/xc";
import { raceName } from "./XcMeet";
import { profileName } from "@/lib/athlete";

// Meet share card: a calendar-page date on brand red, then the meet and its
// three best Stevens marks (all-time places first, then PBs), with faces.
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Stevens Stats — meet results";
export const dynamicParams = false;

export function generateStaticParams() {
  return [...allMeets(), ...xcMeets()].map((m) => ({ slug: m.slug }));
}

const won = (r: MeetResult) => r.place === 1 && !r.prelim;

// At a championship a title leads; anywhere else the all-time places do.
const standouts = (results: MeetResult[], champ: boolean): MeetResult[] => {
  const seen = new Set<number>();
  const ranked = [...results].sort(
    (a, b) =>
      (champ ? Number(won(b)) - Number(won(a)) : 0) ||
      (a.all_time_rank ?? 99) - (b.all_time_rank ?? 99) ||
      Number(b.is_personal_best) - Number(a.is_personal_best) ||
      (a.team_rank ?? 99) - (b.team_rank ?? 99)
  );
  const out: MeetResult[] = [];
  for (const r of ranked) {
    if (seen.has(r.athlete_id)) continue; // one line per athlete
    seen.add(r.athlete_id);
    out.push(r);
    if (out.length === 3) break;
  }
  return out;
};

const tag = (r: MeetResult, org: string | null) =>
  org && won(r)
    ? `${org.toUpperCase()} CHAMPION`
    : r.all_time_rank === 1
    ? "SCHOOL RECORD"
    : r.all_time_rank
      ? `#${r.all_time_rank} ALL-TIME`
      : r.is_personal_best
        ? "PB"
        : r.is_season_best
          ? "SB"
          : null;

/** "Men", or "Men (Open)" when the meet had two men's races of that distance. */
const xcTeamLabel = (r: XcMeet["races"][number], meet: XcMeet) => {
  const twin = meet.races.some((x) => x !== r && x.sex === r.sex && x.distance === r.distance);
  const q = twin ? xcRaceQualifier(r.title, meet.name) : null;
  return `${r.sex === "m" ? "Men" : "Women"}${q ? ` (${q})` : ""}`;
};

type Standout = { name: string; line: string; tag: string | null; photo: string | null; initials: string };

/** A cross country meet: the team places lead, then the first Stevens
 *  finishers (one per race first, then the next fastest). */
async function xcImage(meet: XcMeet) {
  const races = [...meet.races].sort((a, b) => (a.sex === b.sex ? 0 : a.sex === "m" ? -1 : 1));
  const stats = races
    .filter((r) => r.stevens?.place != null)
    .map((r) => `${xcTeamLabel(r, meet)} ${ordinal(r.stevens!.place!)} of ${r.teams.filter((t) => t.place != null).length}`)
    .join("  ·  ") || `${new Set(races.flatMap((r) => r.runners.filter((u) => u.time != null).map((u) => u.tfrrs_id ?? u.name))).size} runners`;
  const rows = xcResultRows().filter((r) => r.meet_id === meet.meet_id);
  const runs = xcRunsByResult(meet); // each run's honor (All-Conference, All-Region), as on the page
  const firsts = races.flatMap((race) =>
    [...race.runners]
      .filter((u) => u.place != null && u.time != null)
      .sort((x, y) => x.place! - y.place!)
      .map((u, i) => ({ race, u, i }))
  );
  const title = clip(meet.name, 60);
  const picked = [...firsts].sort((x, y) => x.i - y.i || x.u.place! - y.u.place!).slice(0, 3);
  const best: Standout[] = await Promise.all(
    picked.map(async ({ race, u }) => {
      const a = u.athlete_id != null ? anyAthlete(u.athlete_id) : null;
      const name = a ? profileName(a) : u.name;
      const res = rows.find((r) => r.athlete_id === u.athlete_id && Math.abs(r.mark - u.time!) < 0.05);
      const honor = res ? runs.get(res.result_id)?.honor : null;
      return {
        name,
        line: [raceName(race, meet), formatXcTime(u.time), ordinal(u.place!)].join("  ·  "),
        // a title, then the honor the place earned, then a PB or SB
        tag:
          meet.championship && u.place === 1
            ? `${meet.championship.org.toUpperCase()} CHAMPION`
            : honor
              ? shortHonor(honor).toUpperCase()
              : res?.is_pb
              ? "PB"
              : res?.is_sb
                ? "SB"
                : null,
        photo: a ? await ogPhotoUrl(a, 96, 96) : null,
        initials: initialsOf(name),
      };
    })
  );
  return card({ date: meet.date, season: "CROSS COUNTRY", label: "STEVENS CROSS COUNTRY · RESULTS", title, stats, best });
}

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const { slug } = await params;
  const xc = xcMeetBySlug(slug);
  if (xc) return xcImage(xc);
  const meet = meetBySlug(slug);
  if (!meet) return new ImageResponse(<div style={{ display: "flex" }} />, size);

  const seasons = new Set(meet.results.map((r) => r.season));
  const season = seasons.size === 1 ? (seasons.has("i") ? "INDOOR" : "OUTDOOR") : "";
  const pbs = meet.results.filter((r) => r.is_personal_best).length;
  const top10 = meet.results.filter((r) => r.all_time_rank != null).length;
  const wins = meet.results.filter(won).length;
  const champ = championshipOf(meet.name, meet.results[0]?.season ?? "o");
  const stats = [
    `${meet.athlete_count} athletes`,
    wins ? `${wins} ${wins === 1 ? "win" : "wins"}` : null,
    pbs ? `${pbs} PBs` : null,
    top10 ? `${top10} top-10 ${top10 === 1 ? "mark" : "marks"}` : null,
  ]
    .filter(Boolean)
    .join("  ·  ");

  const title = clip(meet.name, 60);
  const best = await Promise.all(
    standouts(meet.results, champ != null)
      .slice(0, 3).map(async (r) => {
      const a = getAthlete(r.athlete_id);
      const name = a ? profileName(a) : r.athlete_name;
      return {
        name,
        line: [
          shortEventName(r.event_name),
          formatMark(r.mark, markKind(r.event_id)),
          r.place != null && !r.prelim ? ordinal(r.place) : null,
        ]
          .filter(Boolean)
          .join("  ·  "),
        tag: tag(r, champ?.org ?? null),
        photo: a ? await ogPhotoUrl(a, 96, 96) : null,
        initials: initialsOf(name),
      };
    })
  );

  return card({ date: meet.date, season, label: "STEVENS TRACK & FIELD · RESULTS", title, stats, best });
}

/** The card: the date as a tear-off calendar page on brand red, then the
 *  meet, a stats line and up to three standouts with faces. */
function card({
  date,
  season,
  label,
  title,
  stats,
  best,
}: {
  date: string;
  season: string;
  label: string;
  title: string;
  stats: string;
  best: Standout[];
}) {
  const d = new Date(date + "T00:00:00");
  const month = d.toLocaleDateString("en-US", { month: "short" }).toUpperCase();
  const day = d.getDate();
  const weekday = d.toLocaleDateString("en-US", { weekday: "long" });
  const small = title.length > 28 && best.length > 2; // a two-line name and three standouts
  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#ffffff", fontFamily: "sans-serif" }}>
        {/* the date, as a tear-off calendar page */}
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            alignItems: "center",
            justifyContent: "center",
            width: 330,
            height: "100%",
            background: `linear-gradient(160deg, ${BRAND} 0%, ${BRAND_DEEP} 100%)`,
            color: "#ffffff",
          }}
        >
          <div
            style={{
              display: "flex",
              flexDirection: "column",
              alignItems: "center",
              width: 220,
              background: "#ffffff",
              borderRadius: 22,
              overflow: "hidden",
              boxShadow: "0 12px 30px rgba(0,0,0,0.25)",
            }}
          >
            <div
              style={{
                display: "flex",
                width: "100%",
                justifyContent: "center",
                background: INK,
                color: "#ffffff",
                fontSize: 34,
                fontWeight: 700,
                letterSpacing: 6,
                padding: "12px 0",
              }}
            >
              {month}
            </div>
            <div style={{ display: "flex", fontSize: 120, fontWeight: 800, color: INK, lineHeight: 1.1, marginTop: 6 }}>
              {day}
            </div>
            <div style={{ display: "flex", fontSize: 26, color: MUTED, marginBottom: 16 }}>{d.getFullYear()}</div>
          </div>
          <div style={{ display: "flex", fontSize: 24, marginTop: 26, opacity: 0.9 }}>{weekday}</div>
          {season ? (
            <div style={{ display: "flex", fontSize: 20, letterSpacing: 4, marginTop: 8, opacity: 0.75 }}>{season}</div>
          ) : null}
        </div>

        <div style={{ display: "flex", flexDirection: "column", flex: 1, padding: "50px 60px 40px 56px" }}>
          <div style={{ display: "flex", fontSize: 22, fontWeight: 700, letterSpacing: 3, color: BRAND }}>
            {label}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: title.length > 40 ? 48 : 56,
              fontWeight: 800,
              color: INK,
              lineHeight: 1.08,
              marginTop: 14,
            }}
          >
            {title}
          </div>
          <div style={{ display: "flex", fontSize: 26, color: MUTED, marginTop: 12 }}>{stats}</div>

          {/* up to three standouts, centred in the room between the stats
              and the footer; a two-line meet name makes them a little smaller */}
          <div style={{ display: "flex", flexDirection: "column", justifyContent: "center", flex: 1, gap: small ? 12 : 18 }}>
            {best.map((b) => (
              <div key={b.name} style={{ display: "flex", alignItems: "center", gap: 20 }}>
                <Avatar photo={b.photo} initials={b.initials} size={small ? 64 : 76} ring="#f1e4e1" />
                <div style={{ display: "flex", flexDirection: "column", flex: 1 }}>
                  <div style={{ display: "flex", fontSize: 28, fontWeight: 700, color: INK }}>{b.name}</div>
                  <div style={{ display: "flex", fontSize: 24, color: MUTED, marginTop: 2 }}>{b.line}</div>
                </div>
                {b.tag ? (
                  <div
                    style={{
                      display: "flex",
                      fontSize: 18,
                      fontWeight: 700,
                      color: BRAND,
                      border: `2px solid ${BRAND}`,
                      borderRadius: 999,
                      padding: "4px 12px",
                      letterSpacing: 1,
                    }}
                  >
                    {b.tag}
                  </div>
                ) : null}
              </div>
            ))}
          </div>

          <div style={{ display: "flex" }}>
            <Brand />
          </div>
        </div>
      </div>
    ),
    size
  );
}
