import { archiveItem, clippings } from "@/lib/archives";

// Every clipping as the archive list shows it, written out as a static file at
// build. The archive's front page fetches it only when someone searches or
// filters across every decade, so the page itself stays small.
export const dynamic = "force-static";

export function GET() {
  return Response.json(clippings().map(archiveItem));
}
