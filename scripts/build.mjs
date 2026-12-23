// `npm run build`: the whole static site, ready for Vercel (docs/STATIC_PLAN.md).
//   1. next build                     -> out/ (every page, share image, data file)
//   2. scripts/build-functions.mjs   -> build/functions/ (the Compare functions)
//   3. scripts/vercel-output.mjs     -> .vercel/output/ (what Vercel deploys)
// The build day is fixed once here and passed to each step, so the /records
// redirect (routing table) and the site's links to it (next build) agree.
import { spawnSync } from "node:child_process";
import { todayInNewYork } from "../lib/recordsDefault.mjs";

const env = { ...process.env, BUILD_DAY: process.env.BUILD_DAY || todayInNewYork() };
const steps = [
  ["npx", ["next", "build"]],
  ["node", ["scripts/build-functions.mjs"]],
  ["node", ["scripts/vercel-output.mjs"]],
];
for (const [cmd, args] of steps) {
  console.log(`\n> ${cmd} ${args.join(" ")}  (build day ${env.BUILD_DAY})`);
  const r = spawnSync(cmd, args, { stdio: "inherit", env, shell: process.platform === "win32" });
  if (r.status !== 0) process.exit(r.status ?? 1);
}
