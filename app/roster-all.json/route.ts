import { rosterEntries } from "@/lib/data";

// The whole roster, alumni included, written out as a static file at build.
// /roster carries only the current team; it fetches this when someone picks
// Alumni or Everyone (most visits never do).
export const dynamic = "force-static";

export function GET() {
  return Response.json(rosterEntries());
}
