import { buildCompareCardData } from "@/lib/og/compareData";

// Written out as a static file at build, for the Compare share functions
// (lib/og/compareData.ts). The output step keeps it out of the public files.
export const dynamic = "force-static";

export function GET() {
  return Response.json(buildCompareCardData());
}
