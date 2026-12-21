import { fullSchedule, schedule } from "@/lib/data";
import { SITE_NAME, SITE_URL } from "@/lib/site";
import { placeLabel, teamsSportLabel } from "@/lib/schedule";

// The season's meets, track and cross country, as an iCalendar feed. Phones subscribe to it from the
// Meets page ("Subscribe in your calendar"), so meets show up in the fan's
// own calendar and follow schedule changes. Written out as a static file at
// build, like the other *.json routes.
export const dynamic = "force-static";

// RFC 5545: escape text, fold lines at 75 octets, CRLF line endings
const esc = (s: string) =>
  s.replace(/\\/g, "\\\\").replace(/;/g, "\\;").replace(/,/g, "\\,").replace(/\r?\n/g, "\\n");
const fold = (line: string) => {
  const bytes = new TextEncoder().encode(line);
  if (bytes.length <= 75) return line;
  const parts: string[] = [];
  let cur = "";
  for (const ch of line) {
    const limit = parts.length === 0 ? 75 : 74; // continuation lines start with a space
    if (new TextEncoder().encode(cur + ch).length > limit) {
      parts.push(cur);
      cur = "";
    }
    cur += ch;
  }
  parts.push(cur);
  return parts.join("\r\n ");
};
const ymd = (iso: string) => iso.replaceAll("-", "");
const nextDay = (iso: string) => {
  const d = new Date(`${iso}T00:00:00Z`);
  d.setUTCDate(d.getUTCDate() + 1);
  return d.toISOString().slice(0, 10);
};
const uid = (name: string, start: string) =>
  `${start}-${name.toLowerCase().replace(/[^a-z0-9]+/g, "-")}@stevens-stats.com`;

export function GET() {
  const stamp = new Date().toISOString().replace(/[-:]/g, "").replace(/\.\d+Z$/, "Z");
  const lines = [
    "BEGIN:VCALENDAR",
    "VERSION:2.0",
    `PRODID:-//${SITE_NAME}//Schedule//EN`,
    "CALSCALE:GREGORIAN",
    "METHOD:PUBLISH",
    `X-WR-CALNAME:${esc("Stevens Track & Field and Cross Country")}`,
    `X-WR-CALDESC:${esc(`Stevens track & field and cross country meets${schedule.season ? `, ${schedule.season}` : ""}. From ${SITE_NAME}.`)}`,
    "REFRESH-INTERVAL;VALUE=DURATION:PT12H",
    "X-PUBLISHED-TTL:PT12H",
  ];
  for (const m of fullSchedule()) {
    const desc = [
      teamsSportLabel(m),
      m.time && `Starts ${m.time}`,
      m.info && `Meet info: ${m.info}`,
      ...m.results.map((r) => `Results: ${SITE_URL}/meet/${r.slug}`),
    ].filter(Boolean) as string[];
    lines.push(
      "BEGIN:VEVENT",
      `UID:${uid(m.name, m.start)}`,
      `DTSTAMP:${stamp}`,
      `DTSTART;VALUE=DATE:${ymd(m.start)}`,
      `DTEND;VALUE=DATE:${ymd(nextDay(m.end))}`, // all-day: end is exclusive
      `SUMMARY:${esc(`Stevens ${m.xc ? "XC" : "T&F"}: ${m.name}`)}`,
      ...(placeLabel(m) ? [`LOCATION:${esc(placeLabel(m))}`] : []),
      `DESCRIPTION:${esc(desc.join("\n"))}`,
      `URL:${m.results[0] ? `${SITE_URL}/meet/${m.results[0].slug}` : `${SITE_URL}/meet#schedule`}`,
      "TRANSP:TRANSPARENT",
      "END:VEVENT"
    );
  }
  lines.push("END:VCALENDAR");
  return new Response(lines.map(fold).join("\r\n") + "\r\n", {
    headers: { "Content-Type": "text/calendar; charset=utf-8" },
  });
}
