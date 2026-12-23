// The Compare share card: two or three athletes side by side, drawn like
// the Top 10 and History cards (the red ground, a label and title, white
// panels, the shared footer).
//
// Drawing only: the caller loads the panels (name, year, top mark, photo).
// The page-side route loads them from lib/data; the Compare share function
// loads them from its own small data file (docs/STATIC_PLAN.md ST-2.x).
import { ImageResponse } from "next/og";
import { Avatar, BRAND, Brand, INK, MUTED, sportsOf } from "@/lib/ogParts";

export type CompareSide = {
  name: string;
  year: string;
  headline: string;
  initials: string;
  photo: string | null;
  sports: { track: boolean; xc: boolean };
};

/** The photo size on the card: smaller with three athletes. */
export const comparePhotoSize = (three: boolean) => (three ? 130 : 160);

function Panel({ side, photo, three }: { side: CompareSide; photo: number; three: boolean }) {
  return (
    <div
      style={{
        display: "flex",
        flexDirection: "column",
        alignItems: "center",
        justifyContent: "center",
        flex: 1,
        background: "#ffffff",
        borderRadius: 22,
        padding: three ? "26px 18px 24px" : "30px 24px 28px",
      }}
    >
      <Avatar photo={side.photo} initials={side.initials} size={photo} ring="#f4e4e0" />
      <div
        style={{
          display: "flex",
          fontSize: three ? 32 : 40,
          fontWeight: 800,
          color: INK,
          marginTop: 18,
          textAlign: "center",
          lineHeight: 1.1,
        }}
      >
        {side.name}
      </div>
      <div style={{ display: "flex", fontSize: three ? 20 : 23, color: MUTED, marginTop: 6 }}>{side.year}</div>
      {side.headline && (
        <div
          style={{
            display: "flex",
            fontSize: three ? 21 : 25,
            fontWeight: 700,
            color: BRAND,
            marginTop: 12,
            textAlign: "center",
          }}
        >
          {side.headline}
        </div>
      )}
    </div>
  );
}

const Vs = () => (
  <div
    style={{
      display: "flex",
      width: 64,
      height: 64,
      borderRadius: 32,
      flexShrink: 0,
      background: INK,
      border: "3px solid #ffffff",
      alignItems: "center",
      justifyContent: "center",
      margin: "0 16px",
      alignSelf: "center",
      fontSize: 24,
      fontWeight: 800,
      color: "#ffffff",
    }}
  >
    VS
  </div>
);

/** The card for these sides (unknown athletes already left out). `three`
 *  is whether the link asked for a third athlete. */
export function compareCard(sides: CompareSide[], three: boolean): ImageResponse {
  const photo = comparePhotoSize(three);
  // the sports on the card are the ones these athletes have competed in
  const sport = sportsOf(
    sides.some((s) => s.sports.track) || sides.length === 0,
    sides.some((s) => s.sports.xc)
  );

  return new ImageResponse(
    (
      <div
        style={{
          display: "flex",
          flexDirection: "column",
          width: "100%",
          height: "100%",
          padding: "52px 60px 40px",
          background: "linear-gradient(135deg, #a3260f 0%, #7d1c0e 100%)",
          color: "#ffffff",
          fontFamily: "sans-serif",
        }}
      >
        <div style={{ display: "flex", fontSize: 24, letterSpacing: 4, opacity: 0.85 }}>
          {`STEVENS ${sport.toUpperCase()}`}
        </div>
        <div style={{ display: "flex", fontSize: 60, fontWeight: 800, lineHeight: 1.05, marginTop: 6 }}>
          Head to Head
        </div>

        <div style={{ display: "flex", flex: 1, alignItems: "center" }}>
          {/* the panels share a height (a long name wraps in one); VS centred */}
          <div style={{ display: "flex", width: "100%", alignItems: "stretch" }}>
            {sides.flatMap((s, i) => [
              ...(i > 0 ? [<Vs key={`vs${i}`} />] : []),
              <Panel key={i} side={s} photo={photo} three={three} />,
            ])}
          </div>
        </div>

        <Brand color="#ffffff" />
      </div>
    ),
    {
      width: 1200,
      height: 630,
      // dynamic (not build-time), so let Vercel's edge cache absorb repeat
      // fetches for the same pairing — link-preview crawlers refetch a lot.
      headers: {
        "Cache-Control": "public, max-age=0, s-maxage=86400, stale-while-revalidate=604800",
      },
    }
  );
}
