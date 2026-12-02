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
