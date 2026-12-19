import { ImageResponse } from "next/og";
import { sortedAlumni, sortedCoaches } from "@/lib/data";
import { clippings } from "@/lib/archives";
import { BRAND_DEEP, Brand, OG_SIZE } from "@/lib/ogParts";

// History share card: the program's head coaches on one timeline, 1910 to now,
// each tenure a bar, the long-serving and founding ones named.
export const size = OG_SIZE;
export const contentType = "image/png";
export const alt = "Stevens Stats — program history";

const X0 = 60; // left edge of the timeline inside the card
const W = 1080;
const START = 1910;

export default function Image() {
  const coaches = sortedCoaches();
  const end = new Date().getFullYear() + 2;
  const x = (y: number) => X0 + ((y - START) / (end - START)) * W;
  const now = new Date().getFullYear();
  const span = (c: (typeof coaches)[number]) => [c.start_year, (c.end_year ?? (c === coaches[0] ? now : c.start_year)) + 1];
  // name the founder, the longest tenures and the current coach (no crowding)
  const byLength = [...coaches].sort((a, b) => span(b)[1] - span(b)[0] - (span(a)[1] - span(a)[0]));
  const named = new Set([coaches.at(-1), coaches[0], ...byLength.slice(0, 4)]);
  const labels = coaches
    .filter((c) => named.has(c))
    .sort((a, b) => a.start_year - b.start_year)
    .map((c, i) => ({ c, up: i % 2 === 0, surname: c.name.split(" ").at(-1)! }));
  const decades = Array.from({ length: Math.floor((end - START) / 10) + 1 }, (_, i) => START + i * 10).filter(
    (d) => d < end
  );
  const clips = clippings().length;

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          background: `linear-gradient(135deg, #a3260f 0%, ${BRAND_DEEP} 100%)`,
          color: "#ffffff",
          fontFamily: "sans-serif",
          position: "relative",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", padding: "52px 60px 0" }}>
          <div style={{ display: "flex", fontSize: 24, letterSpacing: 4, opacity: 0.85 }}>STEVENS TRACK &amp; FIELD</div>
          <div style={{ display: "flex", fontSize: 80, fontWeight: 800, lineHeight: 1.05, marginTop: 6 }}>
            Program History
          </div>
          <div style={{ display: "flex", fontSize: 28, marginTop: 12, opacity: 0.92 }}>
            {`${coaches.length} head coaches since ${coaches.at(-1)!.start_year}  ·  ${sortedAlumni().length} notable alumni  ·  ${clips} Stute clippings`}
          </div>
        </div>

        {/* the timeline */}
        <div style={{ display: "flex", position: "absolute", left: 0, top: 330, width: 1200, height: 200 }}>
          <div style={{ display: "flex", position: "absolute", left: X0, top: 96, width: W, height: 4, background: "rgba(255,255,255,0.45)" }} />
          {decades.map((d) => (
            <div key={d} style={{ display: "flex", position: "absolute", left: x(d) - 30, top: 112, width: 60, justifyContent: "center", fontSize: 18, opacity: 0.7 }}>
              {`${d}`}
            </div>
          ))}
          {coaches.map((c) => {
            const [a, b] = span(c);
            return (
              <div
                key={c.coach_id}
                style={{
                  display: "flex",
                  position: "absolute",
                  left: x(a),
                  top: 88,
                  width: Math.max(x(b) - x(a), 8),
                  height: 20,
                  borderRadius: 10,
                  background: "#ffffff",
                }}
              />
            );
          })}
          {labels.map(({ c, up, surname }) => (
            <div
              key={c.coach_id}
              style={{
                display: "flex",
                flexDirection: "column",
                alignItems: "center",
                position: "absolute",
                left: x(c.start_year) - 80,
                top: up ? 0 : 140,
                width: 160,
              }}
            >
              <div style={{ display: "flex", fontSize: 24, fontWeight: 700 }}>{surname}</div>
              <div style={{ display: "flex", fontSize: 18, opacity: 0.8 }}>{`${c.start_year}`}</div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", marginTop: "auto", padding: "0 60px 40px" }}>
          <Brand color="#ffffff" sub="· stevens-stats.com" />
        </div>
      </div>
    ),
    size
  );
}
