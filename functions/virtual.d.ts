// Modules the functions' bundler supplies from the build's output
// (scripts/build-functions.mjs): they don't exist as files in the repo.
declare module "virtual:compare-card-data" {
  import type { CompareCardData } from "@/lib/og/compareData";
  const data: CompareCardData;
  export default data;
}
declare module "virtual:compare-html" {
  const html: string; // out/compare.html, the static Compare page
  export default html;
}
