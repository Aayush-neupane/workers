import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { join } from "node:path";
import test from "node:test";
import { companyInvoiceMessage } from "../../src/features/admin/company-invoice-message.ts";

const root = join(import.meta.dirname, "..", "..");

test("company invoice message carries number, total, period and due date without contact details", () => {
  const text = companyInvoiceMessage({
    invoiceNo: "SD-INV-2026-0007",
    totalPaisa: 1_250_000,
    periodStart: new Date("2026-11-30T18:15:00.000Z"),
    periodEnd: new Date("2026-12-31T18:14:59.000Z"),
    dueAt: new Date("2027-01-07T06:00:00.000Z"),
  });
  assert.match(text, /SD-INV-2026-0007/);
  assert.match(text, /Rs 12,500/);
  assert.match(text, /Please pay by/);
  assert.doesNotMatch(text, /\d{10}/);
});

test("sending a company invoice queues its WhatsApp notice inside the same transaction", () => {
  const src = readFileSync(join(root, "src/features/admin/companies.ts"), "utf8");
  assert.match(src, /if \(input\.action === "send" && sentDueAt\) \{\s*await enqueueOutbox\(\{\s*db: tx,/);
  assert.match(src, /channel: "WHATSAPP"/);
});
