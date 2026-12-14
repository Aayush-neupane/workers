/**
 * Generates src/styles/tokens.css from the token object.
 * Usage: npm run tokens:gen
 */
import { renameSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { tokensToCss } from "../src/design/tokens.ts";

const target = join(import.meta.dirname, "..", "src", "styles", "tokens.css");
// Atomic write: a crash mid-write must not leave a truncated tokens.css.
const tmp = join(import.meta.dirname, "..", "src", "styles", `.tokens.css.tmp-${process.pid}`);
writeFileSync(tmp, tokensToCss(), "utf8");
renameSync(tmp, target);
process.stdout.write(`Wrote ${target}\n`);
