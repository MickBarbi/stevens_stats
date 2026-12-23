import { ImageResponse } from "next/og";
import { sortedCoaches } from "@/lib/data";
import { clippings } from "@/lib/archives";
import { BRAND_DEEP, Brand, OG_SIZE } from "@/lib/ogParts";

// History share card: the program's head coaches on one timeline, 1910 to now,
// to scale, each tenure its own bar, and as many coaches named as fit: names
// alternate above and below the line, and one that would overlap a neighbour
// is left off.
export const size = OG_SIZE;
export const contentType = "image/png";
// Built once at build time (needed for the static export, docs/STATIC_PLAN.md).
export const dynamic = "force-static";
export const alt = "Stevens Stats — program history";

const X0 = 60; // left edge of the timeline inside the card
const W = 1080;
const START = 1910;

export default function Image() {
  const coaches = [...sortedCoaches()].sort((a, b) => a.start_year - b.start_year);
  const now = new Date().getFullYear();
  const end = now + 3;
  const x = (y: number) => X0 + ((y - START) / (end - START)) * W;
  const current = coaches.at(-1);
  const span = (c: (typeof coaches)[number]) => [c.start_year, (c.end_year ?? (c === current ? now : c.start_year)) + 1];

  // name as many as fit: above the line, else below, else not at all
  const NAME = 22;
  const widthOf = (s: string) => Math.max(s.length, 4) * NAME * 0.56 + 4;
  const lanes = { up: -Infinity, down: -Infinity }; // each lane's right edge
  const labels: { c: (typeof coaches)[number]; up: boolean; surname: string }[] = [];
  for (const c of coaches) {
    const surname = c.name.split(" ").at(-1)!;
    const left = x(c.start_year);
    const right = left + widthOf(surname);
    if (right > X0 + W + 30) continue;
    const lane = lanes.up + 14 <= left ? "up" : lanes.down + 14 <= left ? "down" : null;
    if (!lane) continue;
    lanes[lane] = right;
    labels.push({ c, up: lane === "up", surname });
  }
  const decades = Array.from({ length: Math.floor((end - START) / 10) + 1 }, (_, i) => START + i * 10).filter(
    (d) => d < end
  );
  const clips = clippings().length;
  const BAR = 122; // the bar's top, inside the timeline box
  const BAR_H = 12;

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
          <div style={{ display: "flex", fontSize: 24, letterSpacing: 4, opacity: 0.85 }}>STEVENS TRACK &amp; FIELD · CROSS COUNTRY</div>
          <div style={{ display: "flex", fontSize: 80, fontWeight: 800, lineHeight: 1.05, marginTop: 6 }}>
            Program History
          </div>
          <div style={{ display: "flex", fontSize: 28, marginTop: 12, opacity: 0.92 }}>
            {`${coaches.length} head coaches since ${coaches[0].start_year}  ·  ${clips} Stute clippings  ·  Notable alumni`}
          </div>
        </div>

        {/* the timeline */}
        <div style={{ display: "flex", position: "absolute", left: 0, top: 268, width: 1200, height: 250 }}>
          {/* the axis, with a faint tick each decade */}
          <div style={{ display: "flex", position: "absolute", left: X0, top: BAR + BAR_H / 2 - 1, width: W, height: 2, background: "rgba(255,255,255,0.35)" }} />
          {decades.map((d) => (
            <div key={d} style={{ display: "flex", position: "absolute", left: x(d) - 1, top: BAR + BAR_H / 2 - 6, width: 2, height: 12, background: "rgba(255,255,255,0.35)" }} />
          ))}
          {/* each tenure its own bar, a hair apart from the next */}
          {coaches.map((c) => {
            const [a, b] = span(c);
            return (
              <div
                key={c.coach_id}
                style={{
                  display: "flex",
                  position: "absolute",
                  left: x(a),
                  top: BAR,
                  width: Math.max(x(b) - x(a) - 3, 7),
                  height: BAR_H,
                  borderRadius: BAR_H / 2,
                  background: "#ffffff",
                }}
              />
            );
          })}
          {/* names: a tick from the bar's start, the surname and first year */}
          {labels.map(({ c, up, surname }) => (
            <div key={c.coach_id} style={{ display: "flex" }}>
              <div
                style={{
                  display: "flex",
                  position: "absolute",
                  left: x(c.start_year),
                  top: up ? 64 : BAR + BAR_H,
                  width: 2,
                  height: up ? BAR - 64 : 46,
                  background: "rgba(255,255,255,0.6)",
                }}
              />
              <div
                style={{
                  display: "flex",
                  flexDirection: "column",
                  position: "absolute",
                  left: x(c.start_year) - 1,
                  top: up ? 6 : BAR + BAR_H + 50,
                  paddingLeft: 0,
                }}
              >
                <div style={{ display: "flex", fontSize: NAME, fontWeight: 700, lineHeight: 1.1 }}>{surname}</div>
                <div style={{ display: "flex", fontSize: 17, opacity: 0.75, marginTop: 2 }}>{`${c.start_year}`}</div>
              </div>
            </div>
          ))}
        </div>

        <div style={{ display: "flex", marginTop: "auto", padding: "0 60px 40px" }}>
          <Brand color="#ffffff" />
        </div>
      </div>
    ),
    size
  );
}
