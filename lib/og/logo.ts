// The nav logo as a data URL, for the share cards (Satori draws it).
// On its own so the Compare share functions' bundle can swap this file for
// the logo inlined at bundle time (scripts/build-functions.mjs): a function
// has no public/ folder to read from.
import { readFileSync } from "fs";
import { join } from "path";

export const LOGO = `data:image/jpeg;base64,${readFileSync(
  join(process.cwd(), "public", "Designer.jpeg")
).toString("base64")}`;
