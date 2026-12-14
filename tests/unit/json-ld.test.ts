import assert from "node:assert/strict";
import test from "node:test";
import { breadcrumbJsonLd, jsonLdHtml, serviceJsonLd } from "../../src/features/catalog/json-ld.ts";

const service = {
  id: "service-1",
  slug: "ceiling-fan-installation",
  name: "Ceiling fan installation",
  nameNe: "सिलिङ फ्यान जडान",
  summary: "Fan mounted, wired and tested.",
  description: "Full description.",
  pricingModel: "FIXED" as const,
  basePricePaisa: 80000,
  durationMinutes: 60,
  inclusions: ["Mounting"],
  exclusions: ["Fan cost"],
  requiredItems: ["Fan"],
  category: { slug: "electrical", name: "Electrical", nameNe: "बिजुली", summary: "" },
};

test("service JSON-LD prices in rupees, not paisa", () => {
  const jsonLd = serviceJsonLd(service, "https://example.test");
  assert.equal(jsonLd.offers?.price, 800);
  assert.equal(jsonLd.offers?.priceCurrency, "NPR");
  assert.equal(jsonLd.url, "https://example.test/services/ceiling-fan-installation");
});

test("fractional rupee prices keep their paisa (80050 paisa -> 800.5)", () => {
  const jsonLd = serviceJsonLd({ ...service, basePricePaisa: 80050 }, "https://example.test");
  assert.equal(jsonLd.offers?.price, 800.5);
});

test("JSON-LD cannot close its script tag", () => {
  assert.equal(jsonLdHtml({ text: "</script><script>alert(1)</script>" }), '{"text":"\\u003c/script>\\u003cscript>alert(1)\\u003c/script>"}');
});

test("breadcrumbs are ordered from one", () => {
  const jsonLd = breadcrumbJsonLd(
    [
      { name: "Home", path: "/" },
      { name: "Services", path: "/services" },
    ],
    "https://example.test",
  );

  assert.equal(jsonLd.itemListElement[0]?.position, 1);
  assert.equal(jsonLd.itemListElement[1]?.item, "https://example.test/services");
});
