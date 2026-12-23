import { ImageResponse } from "next/og";
import { BOTH_SPORTS, Brand } from "@/lib/ogParts";

// The site's card: also every page that has none of its own (Events,
// Roster, Meets, Athletes, the archive decades).
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
// Built once at build time (needed for the static export, docs/STATIC_PLAN.md).
export const dynamic = "force-static";
export const alt =
  "Stevens Stats — Stevens track & field and cross country results, rosters and records";

export default function Image() {
  return new ImageResponse(
    (
      <div
        style={{
          width: "100%",
          height: "100%",
          display: "flex",
          flexDirection: "column",
          padding: "60px 60px 50px",
          background: "linear-gradient(135deg, #a3260f 0%, #7d1c0e 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", flexDirection: "column", flex: 1, justifyContent: "center" }}>
          <div style={{ display: "flex", fontSize: 24, letterSpacing: 4, opacity: 0.85 }}>
            STEVENS INSTITUTE OF TECHNOLOGY
          </div>
          <div style={{ display: "flex", fontSize: 140, fontWeight: 800, lineHeight: 1, marginTop: 14 }}>
            Stevens Stats
          </div>
          <div style={{ display: "flex", fontSize: 46, fontWeight: 700, marginTop: 22 }}>{BOTH_SPORTS}</div>
          <div style={{ display: "flex", fontSize: 32, marginTop: 18, opacity: 0.85 }}>
            Meet results · Rosters · All-time Top 10 · Head to head
          </div>
        </div>
        <Brand color="#ffffff" />
      </div>
    ),
    { ...size }
  );
}
