import assert from "node:assert/strict";
import test from "node:test";
import { formatDuration, formatNpr, parseRupeesToPaisa, paisaToRupees, priceLabel } from "../../src/lib/money.ts";

test("formats whole rupees without decimals", () => {
  assert.equal(formatNpr(0), "Rs 0");
  assert.equal(formatNpr(120000), "Rs 1,200");
  assert.equal(formatNpr(450000), "Rs 4,500");
  assert.equal(formatNpr(12345678900), "Rs 123,456,789");
});

test("keeps paisa when a price is not a whole rupee", () => {
  assert.equal(formatNpr(120050), "Rs 1,200.50");
  assert.equal(formatNpr(120005), "Rs 1,200.05");
});

test("refuses float money", () => {
  assert.throws(() => formatNpr(1200.5), /integer paisa/);
});

test("labels starting and hourly prices honestly", () => {
  assert.equal(priceLabel("FIXED", 80000), "Rs 800");
  assert.equal(priceLabel("STARTING", 60000), "From Rs 600");
  assert.equal(priceLabel("HOURLY", 90000), "Rs 900 / hour");
  assert.equal(priceLabel("INSPECTION_QUOTE", 0), "Quote after inspection");
});

test("formats durations", () => {
  assert.equal(formatDuration(45), "45 min");
  assert.equal(formatDuration(60), "1 hr");
  assert.equal(formatDuration(180), "3 hr");
  assert.equal(formatDuration(270), "4 hr 30 min");
  assert.throws(() => formatDuration(0), /positive integer/);
});

test("parses office rupee input into exact paisa", () => {
  assert.equal(parseRupeesToPaisa("1200"), 120000);
  assert.equal(parseRupeesToPaisa("1,200.50"), 120050);
  assert.equal(parseRupeesToPaisa("0.05"), 5);
  assert.equal(parseRupeesToPaisa(" 42 "), 4200);
  // Leading minus now accepted for adjustments ("-5" -> -500 paisa).
  assert.equal(parseRupeesToPaisa("-5"), -500);
});

test("rejects malformed or over-precise rupee input", () => {
  for (const input of ["", "1.234", "Rs 500", "1.2.3", "abc"]) {
    assert.throws(() => parseRupeesToPaisa(input), /Enter an amount/);
  }
});

test("rupee form values round-trip through paisa", () => {
  for (const value of ["0", "1200", "1200.50", "12.05"]) {
    assert.equal(paisaToRupees(parseRupeesToPaisa(value)), value);
  }
});
