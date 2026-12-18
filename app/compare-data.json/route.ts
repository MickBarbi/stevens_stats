import { buildCompareData } from "@/lib/publicData";

// Written out as a static file at build (see lib/publicData.ts).
export const dynamic = "force-static";

export function GET() {
  return Response.json(buildCompareData());
}
