import { ImageResponse } from "next/og";
import { anyAthlete, athleteSports, ogInitials, ogPhotoUrl, ogTopMark, ogYearLabel } from "@/lib/ogCard";
import { Avatar, BRAND, Brand, INK, MUTED, sportsOf } from "@/lib/ogParts";
import { profileName } from "@/lib/athlete";

// Dynamic share card for a specific comparison: /api/og/compare?a=<id>&b=<id>
// (&c=<id> for a third). Unlike the athlete card, this can't be a
// file-convention opengraph-image.tsx — those only receive route `params`,
// never the query string a comparison lives in — so it's a plain Route Handler
// that reads searchParams itself and returns the image directly. See
// generateMetadata in app/compare/page.tsx for the caller.
//
// Drawn like the Top 10 and History cards: the red ground, a label and title,
// white panels, the shared footer.

type Side = {
  name: string;
  year: string;
  headline: string;
  initials: string;
  photo: string | null;
  sports: { track: boolean; xc: boolean };
};

async function loadSide(id: number | null, photo: number): Promise<Side | null> {
  if (id == null) return null;
  const a = anyAthlete(id);
  if (!a) return null;
  return {
    name: profileName(a),
    year: ogYearLabel(a),
    headline: ogTopMark(id, a.sex),
    initials: ogInitials(a),
    photo: await ogPhotoUrl(a, photo * 2, photo * 2),
    sports: athleteSports(id),
  };
}

function Panel({ side, photo, three }: { side: Side; photo: number; three: boolean }) {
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

const idParam = (v: string | null): number | null => {
  const n = Number(v);
  return v && Number.isFinite(n) && n > 0 ? n : null;
};

export async function GET(request: Request) {
  const url = new URL(request.url);
  const ids = ["a", "b", "c"].map((k) => idParam(url.searchParams.get(k)));
  const three = ids[2] != null;
  const photo = three ? 130 : 160;
  const sides = (await Promise.all(ids.map((id) => loadSide(id, photo)))).filter((s): s is Side => !!s);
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
