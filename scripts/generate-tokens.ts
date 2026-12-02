/**
 * Generates src/styles/tokens.css from the token object.
 * Usage: npm run tokens:gen
 */
import { writeFileSync } from "node:fs";
import { join } from "node:path";
import { tokensToCss } from "../src/design/tokens.ts";

const target = join(import.meta.dirname, "..", "src", "styles", "tokens.css");
writeFileSync(target, tokensToCss(), "utf8");
process.stdout.write(`Wrote ${target}\n`);
