import assert from "node:assert/strict";
import test from "node:test";
import { scrubPII } from "../../src/contracts/quotes.ts";
import { isSelfFavorite } from "../../src/contracts/favorites.ts";
import { reversalKindFor } from "../../src/features/rewards/rules.ts";
import { serviceJsonLd, priceRangeLabel } from "../../src/features/catalog/json-ld.ts";

test("scrubPII hides emails and phone-shaped digit runs", () => {
  const out = scrubPII("Call me at 9801234567 or mail a@b.com about ward 4");
  assert.ok(!out.includes("9801234567"));
  assert.ok(!out.includes("a@b.com"));
  assert.ok(out.includes("[hidden]"));
  assert.ok(out.includes("ward 4"));
});

test("scrubPII leaves short numbers and job prose alone", () => {
  assert.equal(scrubPII("Fix 2 taps in ward 10"), "Fix 2 taps in ward 10");
});

test("isSelfFavorite rejects favoriting yourself", () => {
  assert.equal(isSelfFavorite("u1", "u1"), true);
  assert.equal(isSelfFavorite("u1", "u2"), false);
  assert.equal(isSelfFavorite("", ""), false);
});

test("reversal kinds stay distinct per source kind", () => {
  assert.equal(reversalKindFor("REDEEM"), "REVERSE_REDEEM");
  assert.equal(reversalKindFor("EARN"), "REVERSE_EARN");
  assert.equal(reversalKindFor("BONUS"), "REVERSE_EARN");
});

const baseService = {
  id: "s1",
  slug: "fan-install",
  name: "Fan install",
  nameNe: null,
  summary: "Mount a fan",
  description: "Desc",
  basePricePaisa: 80000,
  durationMinutes: 60,
  inclusions: [],
  exclusions: [],
  requiredItems: [],
  category: { slug: "electrical", name: "Electrical", nameNe: null, summary: "" },
};

test("JSON-LD Offer only for FIXED pricing", () => {
  const fixed = serviceJsonLd({ ...baseService, pricingModel: "FIXED" as const }, "https://x.test");
  assert.equal(fixed.offers?.price, 800);
  const quoted = serviceJsonLd(
    { ...baseService, pricingModel: "CUSTOM_QUOTE" as const },
    "https://x.test",
  );
  assert.equal("offers" in quoted, false);
});

test("priceRangeLabel derives from real bounds", () => {
  assert.equal(priceRangeLabel(50000, 650000), "Rs 500 – Rs 6,500");
  assert.equal(priceRangeLabel(650000, 50000), null);
});
