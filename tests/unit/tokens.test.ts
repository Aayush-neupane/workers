import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { tokens, tokensToCss } from "../../src/design/tokens.ts";

test("tokens.css is generated from tokens.ts (run npm run tokens:gen)", () => {
  const cssPath = join(import.meta.dirname, "..", "..", "src", "styles", "tokens.css");
  const onDisk = readFileSync(cssPath, "utf8");
  assert.equal(onDisk, tokensToCss());
});

test("design doc palette is present and complete", () => {
  const required = [
    "paper",
    "surface",
    "surface2",
    "ink",
    "ink2",
    "muted",
    "line",
    "lineStrong",
    "controlLine",
    "brand900",
    "brand700",
    "brick500",
    "brick600",
    "brick300",
    "brick100",
    "success",
    "success100",
    "danger",
    "danger100",
    "info",
    "info100",
    "gold",
    "white",
  ] as const;

  for (const key of required) {
    assert.match(tokens.color[key], /^#[0-9A-F]{6}$/i, `colour ${key} is a hex value`);
  }
});

test("touch targets meet the 44px minimum", () => {
  assert.ok(tokens.layout.touchTarget >= 44);
  assert.ok(tokens.layout.primaryTouch >= 48);
});
