import { ImageResponse } from "next/og";
import { clippingDate, clippings, isHighlight } from "@/lib/archives";
import { BRAND, Brand, INK, MUTED, NEWSPRINT, OG_SIZE, clip } from "@/lib/ogParts";

// Archive share card: printed headlines from across the decades, scattered
// like clippings on a desk.
export const size = OG_SIZE;
export const contentType = "image/png";
// Built once at build time (needed for the static export, docs/STATIC_PLAN.md).
export const dynamic = "force-static";
export const alt = "Stevens Stats — From the Archives";

const SPOTS = [
  { left: 640, top: 40, rotate: -4 },
  { left: 660, top: 205, rotate: 3 },
  { left: 610, top: 370, rotate: -2 },
];

export default function Image() {
  const all = clippings();
  // three printed (not supplied) record/championship headlines, early, middle, late
  const pool = all.filter((c) => isHighlight(c.notability) && !c.headline_added && c.headline.length <= 60);
  const picks = [pool[0], pool[Math.floor(pool.length / 2)], pool.at(-1)!].filter(Boolean);

  return new ImageResponse(
    (
      <div style={{ display: "flex", width: "100%", height: "100%", background: "#e9e1cf", fontFamily: "sans-serif", position: "relative" }}>
        <div style={{ display: "flex", flexDirection: "column", width: 560, padding: "60px 0 40px 64px" }}>
          <div style={{ display: "flex", fontSize: 24, fontWeight: 700, letterSpacing: 4, color: BRAND }}>
            THE STUTE · {all[0].year}–{all.at(-1)!.year}
          </div>
          <div style={{ display: "flex", fontSize: 76, fontWeight: 800, lineHeight: 1.02, color: INK, marginTop: 14 }}>
            From the Archives
          </div>
          <div style={{ display: "flex", fontSize: 28, lineHeight: 1.4, color: MUTED, marginTop: 20 }}>
            {`${all.length} newspaper clippings on Stevens track and cross country, transcribed from the original pages.`}
          </div>
          <div style={{ display: "flex", marginTop: "auto" }}>
            <Brand color={INK} />
          </div>
        </div>
        {picks.map((c, i) => (
          <div
            key={c.id}
            style={{
              display: "flex",
              flexDirection: "column",
              position: "absolute",
              left: SPOTS[i].left,
              top: SPOTS[i].top,
              width: 500,
              padding: "20px 26px",
              background: NEWSPRINT,
              transform: `rotate(${SPOTS[i].rotate}deg)`,
              boxShadow: "0 10px 24px rgba(60,40,20,0.28)",
              borderTop: `6px solid ${BRAND}`,
            }}
          >
            <div style={{ display: "flex", fontSize: 18, color: MUTED, letterSpacing: 1 }}>{clippingDate(c, false)}</div>
            <div style={{ display: "flex", fontSize: 30, fontWeight: 800, color: INK, lineHeight: 1.15, marginTop: 6 }}>
              {clip(c.headline, 60)}
            </div>
          </div>
        ))}
      </div>
    ),
    size
  );
}
