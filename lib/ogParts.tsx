// Pieces the share cards share (Satori JSX: every box needs display:flex).
// Server-only, like lib/ogCard.ts.
import { readFileSync } from "fs";
import { join } from "path";

export const OG_SIZE = { width: 1200, height: 630 };
export const BRAND = "#992211";
export const BRAND_DEEP = "#7d1c0e";
export const INK = "#18181b";
export const MUTED = "#52525b";
export const NEWSPRINT = "#f6f1e6";

/** The sports, as the cards name them. */
export const BOTH_SPORTS = "Track & Field · Cross Country";
export const sportsOf = (track: boolean, xc: boolean) =>
  track && xc ? BOTH_SPORTS : xc ? "Cross Country" : "Track & Field";

/** The nav logo, inlined so Satori can draw it at build time. */
const LOGO = `data:image/jpeg;base64,${readFileSync(
  join(process.cwd(), "public", "Designer.jpeg")
).toString("base64")}`;

/** A round photo, or initials on brand red when there's none. */
export function Avatar({
  photo,
  initials,
  size,
  ring = "#ffffff",
}: {
  photo: string | null;
  initials: string;
  size: number;
  ring?: string;
}) {
  return (
    <div
      style={{
        display: "flex",
        width: size,
        height: size,
        borderRadius: size / 2,
        overflow: "hidden",
        background: BRAND,
        alignItems: "center",
        justifyContent: "center",
        border: `4px solid ${ring}`,
        flexShrink: 0,
      }}
    >
      {photo ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img src={photo} width={size} height={size} style={{ objectFit: "cover" }} alt="" />
      ) : (
        <div style={{ display: "flex", fontSize: size * 0.36, fontWeight: 800, color: "#ffffff" }}>
          {initials}
        </div>
      )}
    </div>
  );
}

/** The footer every card shares: logo, "Stevens Stats" and the address. */
export function Brand({ color = INK, sub = "· stevens-stats.com" }: { color?: string; sub?: string }) {
  return (
    <div style={{ display: "flex", alignItems: "center", gap: 14 }}>
      {/* eslint-disable-next-line @next/next/no-img-element */}
      <img src={LOGO} width={56} height={42} alt="" style={{ borderRadius: 8, objectFit: "cover" }} />
      <div style={{ display: "flex", fontSize: 26, fontWeight: 700, color }}>Stevens Stats</div>
      {sub ? <div style={{ display: "flex", fontSize: 22, color, opacity: 0.75 }}>{sub}</div> : null}
    </div>
  );
}

export const initialsOf = (name: string) =>
  name
    .split(/\s+/)
    .filter(Boolean)
    .map((w) => w[0])
    .slice(0, 2)
    .join("")
    .toUpperCase();

export const clip = (s: string, n: number) =>
  s.length <= n ? s : `${s.slice(0, n).replace(/\s+\S*$/, "")}…`;
