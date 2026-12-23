import { ImageResponse } from "next/og";
import { SPORT_LABEL, clippingById, clippingDate, clippingSource, clippings } from "@/lib/archives";
import { Brand, clip } from "@/lib/ogParts";

// Share card for one Stute clipping: date, headline and summary on newsprint.
export const size = { width: 1200, height: 630 };
export const contentType = "image/png";
export const alt = "Stevens Stats — From the Archives";
export const dynamicParams = false;

export function generateStaticParams() {
  return clippings().map((c) => ({ id: c.id }));
}


export default async function Image({ params }: { params: Promise<{ id: string }> }) {
  const c = clippingById((await params).id);
  const headline = c ? clip(c.headline, 110) : "From the Archives";
  const long = headline.length > 60;
  const meta = c
    ? [clippingDate(c), SPORT_LABEL[c.sport], clippingSource(c).paper].filter(Boolean).join("  ·  ")
    : "";

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          width: "100%",
          height: "100%",
          background: "#f6f1e6",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", width: 24, height: "100%", background: "#992211" }} />
        <div
          style={{
            display: "flex",
            flexDirection: "column",
            flex: 1,
            padding: "56px 72px 48px 64px",
          }}
        >
          <div style={{ display: "flex", fontSize: 24, fontWeight: 700, letterSpacing: 3, color: "#992211" }}>
            FROM THE ARCHIVES
          </div>
          <div style={{ display: "flex", fontSize: 28, color: "#57534e", marginTop: 14 }}>{meta}</div>
          <div
            style={{
              display: "flex",
              fontSize: long ? 54 : 68,
              fontWeight: 800,
              lineHeight: 1.1,
              color: "#1c1917",
              marginTop: 30,
              fontStyle: c?.headline_added ? "italic" : "normal",
            }}
          >
            {headline}
          </div>
          {c?.summary && (
            <div style={{ display: "flex", fontSize: 28, lineHeight: 1.4, color: "#44403c", marginTop: 26 }}>
              {clip(c.summary, long ? 150 : 200)}
            </div>
          )}
          <div
            style={{
              display: "flex",
              marginTop: "auto",
              justifyContent: "space-between",
              alignItems: "center",
              borderTop: "2px solid #d6cfc0",
              paddingTop: 18,
              fontSize: 22,
              color: "#57534e",
            }}
          >
            <Brand color="#1c1917" />
            <span>As the Stute reported it</span>
          </div>
        </div>
      </div>
    ),
    size
  );
}
