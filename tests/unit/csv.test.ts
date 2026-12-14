import assert from "node:assert/strict";
import test from "node:test";
import { toCsv } from "../../src/lib/csv.ts";

test("joins plain rows with CRLF", () => {
  assert.equal(toCsv([["a", "b"], ["1", 2]]), "a,b\r\n1,2");
});

test("quotes commas, quotes and newlines", () => {
  assert.equal(toCsv([['a,b', 'say "hi"', "two\nlines"]]), '"a,b","say ""hi""","two\nlines"');
});

test("leaves an empty field empty", () => {
  assert.equal(toCsv([["", "x"]]), ",x");
});

test("neutralises spreadsheet formulas", () => {
  assert.equal(
    toCsv([["=HYPERLINK(\"https://evil.test\")"]]),
    "\"'=HYPERLINK(\"\"https://evil.test\"\")\"",
  );
  assert.equal(toCsv([["-2"]]), "'-2");
});

test("neutralises every leading formula variant in string cells", () => {
  // [raw, expected] — the apostrophe prefixes the raw cell verbatim; cells
  // containing CR/LF/comma/quote are then RFC-4180 quoted.
  const cases: Array<[string, string]> = [
    ["+2+2", "'+2+2"],
    ["@SUM(A1:A9)", "'@SUM(A1:A9)"],
    ["-2+3+cmd", "'-2+3+cmd"],
    ["\t=cmd", "'\t=cmd"],
    ["\r=cmd", "\"'\r=cmd\""],
    ["  =cmd", "'  =cmd"],
    ["\uFEFF=cmd", "'\uFEFF=cmd"],
    [" safe", " safe"],
  ];
  for (const [raw, expected] of cases) {
    assert.equal(toCsv([[raw]]), expected, `cell ${JSON.stringify(raw)}`);
  }
});

test("true numeric cells stay numeric, including negatives", () => {
  assert.equal(toCsv([[-2, 0, 3.5]]), "-2,0,3.5");
});
