import { pendingTop10 } from "@/lib/data";

// Results that would make an all-time top-10 list but aren't on it yet.
// Written out as a static file at build; the data refresh reads it and reports
// new ones (scraper/top10_report.py).
export const dynamic = "force-static";
export function GET() {
  return Response.json(pendingTop10());
}
