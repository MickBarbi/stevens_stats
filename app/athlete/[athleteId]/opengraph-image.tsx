import { ImageResponse } from "next/og";
import { athletes, xcOnlyAthletes } from "@/lib/data";
import { cardHonors, honorsFor, type HonorLine } from "@/lib/championships";
import { anyAthlete, athleteSports, ogBests, ogInitials, ogPhotoUrl, ogXcBests, ogYearLabel } from "@/lib/ogCard";
import { BRAND, Brand, INK, MUTED, sportsOf } from "@/lib/ogParts";
import { profileName } from "@/lib/athlete";

export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Stevens Stats — athlete card";
export const dynamicParams = false;

export function generateStaticParams() {
  return [...athletes, ...xcOnlyAthletes()].map((a) => ({ athleteId: String(a.athlete_id) }));
}

const GOLD = "#e0a800";

/** The honor's emblem: a gold trophy for a title, a red star for a school
 *  record, a medal for an All-American or NCAA qualifier. */
function Emblem({ kind }: { kind: HonorLine["kind"] }) {
  const title = kind === "national" || kind === "title";
  const bg = title ? GOLD : BRAND;
  return (
    <div
      style={{
        display: "flex",
        width: 44,
        height: 44,
        borderRadius: 22,
        background: bg,
        alignItems: "center",
        justifyContent: "center",
        flexShrink: 0,
      }}
    >
      {kind === "record" ? (
        <svg width="26" height="26" viewBox="0 0 24 24">
          <path
            d="M12 2.5l2.9 6.1 6.6.8-4.9 4.6 1.3 6.5L12 17.3 6.1 20.5l1.3-6.5L2.5 9.4l6.6-.8z"
            fill="#ffffff"
          />
        </svg>
      ) : title ? (
        <svg width="26" height="26" viewBox="0 0 24 24">
          <path
            d="M7 3h10v2h3v3a4 4 0 0 1-4 4h-.3A5 5 0 0 1 13 14.9V17h3v3H8v-3h3v-2.1A5 5 0 0 1 8.3 12H8a4 4 0 0 1-4-4V5h3zM6 7v1a2 2 0 0 0 1.2 1.8C7.1 9.2 7 8.6 7 8V7zm11 0v1c0 .6-.1 1.2-.2 1.8A2 2 0 0 0 18 8V7z"
            fill="#ffffff"
          />
        </svg>
      ) : (
        <svg width="26" height="26" viewBox="0 0 24 24">
          <path d="M7 2h4l1 4 1-4h4l-3 7.2A6 6 0 1 1 10 9.2z" fill="#ffffff" />
          <circle cx="12" cy="15" r="3.2" fill={bg} />
        </svg>
      )}
    </div>
  );
}

export default async function Image({
  params,
}: {
  params: Promise<{ athleteId: string }>;
}) {
  const id = Number((await params).athleteId);
  const a = anyAthlete(id);
  // the sports they've competed in: track, cross country or both
  const runs = athleteSports(id);
  const sport = sportsOf(runs.track, runs.xc);

  const name = a ? profileName(a) : "Athlete";
  const year = a ? ogYearLabel(a) : "";
  const teamSport = sport.replace(" · ", " and "); // "Track & Field and Cross Country"
  const team = a?.sex === "f" ? `Women's ${teamSport}` : a?.sex === "m" ? `Men's ${teamSport}` : "";
  const subline = [year, team].filter(Boolean).join("  ·  ");
  const photo = a ? await ogPhotoUrl(a, 440, 630) : null;
  const initials = a ? ogInitials(a) : "SS";

  const longName = name.length > 17; // wraps to two lines at the big size
  const honors = a ? cardHonors(honorsFor(id), longName ? 2 : 3) : [];
  const trackBests = a ? ogBests(id, a.sex, 3) : [];
  // no track marks: the cross country PBs, best all-time place first
  const bests = trackBests.length ? trackBests : ogXcBests(id, 3);
  // one line each, all one size: the longest ("2024 MAC Outdoor 3000m
  // Steeplechase Champion") sets it, smaller instead of wrapping
  const longest = Math.max(0, ...honors.map((h) => h.text.length));
  const honorSize = longest > 46 ? 20 : longest > 40 ? 22 : longest > 34 ? 25 : 29;

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div
          style={{
            display: "flex",
            width: 440,
            height: "100%",
            background: BRAND,
            alignItems: "center",
            justifyContent: "center",
            overflow: "hidden",
            position: "relative",
          }}
        >
          {photo ? (
            <img src={photo} width={440} height={630} style={{ objectFit: "cover" }} alt="" />
          ) : (
            <div style={{ display: "flex", fontSize: 180, fontWeight: 800, color: "#ffffff" }}>
              {initials}
            </div>
          )}
          {/* a red edge where the photo meets the card */}
          <div
            style={{
              display: "flex",
              position: "absolute",
              right: 0,
              top: 0,
              width: 12,
              height: "100%",
              background: BRAND,
            }}
          />
        </div>

        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            padding: "44px 56px 34px 52px",
          }}
        >
          {/* everything but the footer, centred in the space above it */}
          <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
          <div style={{ display: "flex", fontSize: 22, fontWeight: 700, letterSpacing: 3, color: BRAND }}>
            {`STEVENS ${sport.toUpperCase()}`}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: longName ? 60 : 72,
              flexShrink: 0,
              fontWeight: 800,
              color: INK,
              marginTop: 10,
              lineHeight: 1.04,
            }}
          >
            {name}
          </div>
          <div
            style={{
              display: "flex",
              fontSize: subline.length > 44 ? 22 : 26,
              color: MUTED,
              marginTop: 10,
              flexShrink: 0,
              whiteSpace: "nowrap",
            }}
          >
            {subline}
          </div>

          {honors.length > 0 ? (
            <div style={{ display: "flex", flexDirection: "column", gap: 12, marginTop: 26 }}>
              {honors.map((h) => (
                <div key={h.text} style={{ display: "flex", alignItems: "center", gap: 16 }}>
                  <Emblem kind={h.kind} />
                  <div
                    style={{
                      display: "flex",
                      fontSize: honorSize,
                      whiteSpace: "nowrap",
                      fontWeight: 700,
                      color: INK,
                    }}
                  >
                    {h.text}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          {bests.length > 0 ? (
            <div style={{ display: "flex", gap: 14, marginTop: honors.length ? 26 : 36 }}>
              {bests.map((b) => (
                <div
                  key={b.event}
                  style={{
                    display: "flex",
                    flexDirection: "column",
                    flex: 1,
                    border: `2px solid ${b.rank === 1 ? BRAND : "#e4e4e7"}`,
                    background: b.rank === 1 ? "#fbf1ee" : "#fafafa",
                    borderRadius: 16,
                    padding: "12px 16px",
                  }}
                >
                  <div
                    style={{
                      display: "flex",
                      fontSize: b.event.length > 12 ? 15 : 19,
                      color: MUTED,
                      letterSpacing: 1,
                      whiteSpace: "nowrap",
                    }}
                  >
                    {b.event.toUpperCase()}
                  </div>
                  <div style={{ display: "flex", fontSize: 36, fontWeight: 800, color: INK, marginTop: 2 }}>
                    {b.mark}
                  </div>
                  <div
                    style={{
                      display: "flex",
                      fontSize: 16,
                      fontWeight: 700,
                      letterSpacing: 1,
                      color: b.rank != null ? BRAND : "#a1a1aa",
                      marginTop: 2,
                    }}
                  >
                    {b.rank === 1 ? "SCHOOL RECORD" : b.rank != null ? `#${b.rank} ALL-TIME` : "PERSONAL BEST"}
                  </div>
                </div>
              ))}
            </div>
          ) : null}

          </div>

          <div style={{ display: "flex", marginTop: 16 }}>
            <Brand />
          </div>
        </div>
      </div>
    ),
    { ...size }
  );
}
