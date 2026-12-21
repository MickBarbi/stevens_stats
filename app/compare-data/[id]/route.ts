import { compareIds, compareRow } from "@/lib/publicData";

// One athlete's compare data, written out as a static file at build (see
// lib/publicData.ts): /compare fetches just the two it shows, not everyone.
export const dynamic = "force-static";
export const dynamicParams = false;

export function generateStaticParams() {
  return compareIds().map((id) => ({ id: String(id) }));
}

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params;
  return Response.json(compareRow(Number(id)));
}
