import { ImageResponse } from "next/og";
import { allMeets, meetBySlug, type MeetResult } from "@/lib/data";
import { formatMark, markKind, ordinal, shortEventName } from "@/lib/format";
import { championshipOf } from "@/lib/champMeet";
import { getAthlete, ogPhotoUrl } from "@/lib/ogCard";
import { Avatar, BRAND, BRAND_DEEP, Brand, INK, MUTED, OG_SIZE, clip, initialsOf } from "@/lib/ogParts";

// Meet share card: a calendar-page date on brand red, then the meet and its
// three best Stevens marks (all-time places first, then PBs), with faces.
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Stevens Stats — meet results";
export const dynamicParams = false;

export function generateStaticParams() {
  return allMeets().map((m) => ({ slug: m.slug }));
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

export default async function Image({ params }: { params: Promise<{ slug: string }> }) {
  const meet = meetBySlug((await params).slug);
  if (!meet) return new ImageResponse(<div style={{ display: "flex" }} />, size);

  const d = new Date(meet.date + "T00:00:00");
  const month = d.toLocaleDateString("en-US", { month: "short" }).toUpperCase();
  const day = d.getDate();
  const weekday = d.toLocaleDateString("en-US", { weekday: "long" });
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
  const long = title.length > 28; // wraps to two lines: room for two standouts
  const best = await Promise.all(
    standouts(meet.results, champ != null)
      .slice(0, long ? 2 : 3).map(async (r) => {
      const a = getAthlete(r.athlete_id);
      const name = a ? `${a.nickname ?? a.first_name} ${a.last_name}` : r.athlete_name;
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
            STEVENS TRACK &amp; FIELD · RESULTS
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

          <div style={{ display: "flex", flexDirection: "column", gap: 16, marginTop: 30 }}>
            {best.map((b) => (
              <div key={b.name} style={{ display: "flex", alignItems: "center", gap: 20 }}>
                <Avatar photo={b.photo} initials={b.initials} size={76} ring="#f1e4e1" />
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

          <div style={{ display: "flex", marginTop: "auto" }}>
            <Brand />
          </div>
        </div>
      </div>
    ),
    size
  );
}
