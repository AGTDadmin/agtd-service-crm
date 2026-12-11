import test from "node:test";
import assert from "node:assert/strict";
import {
  breakdown,
  businessContactLine,
  formatPhone,
  invoiceLabel,
  quoteLabel,
} from "../lib/format";
import { encodeFields, linkIds, readOnlyFields } from "../lib/fields";
import { client, payment } from "../lib/validation";

test("phone numbers render as 334-246-1179 without parentheses", () => {
  assert.equal(formatPhone("(334) 246-1179"), "334-246-1179");
  assert.equal(formatPhone("3342461179"), "334-246-1179");
  assert.equal(formatPhone("+1 334-246-1179"), "334-246-1179");
  assert.equal(formatPhone("334-246-1179"), "334-246-1179");
  assert.equal(formatPhone(""), "");
});

test("business contact line has no street address", () => {
  assert.equal(
    businessContactLine({
      phone: "334-246-1179",
      email: "office@example.com",
      website: "https://example.com",
    }),
    "334-246-1179   office@example.com   https://example.com",
  );
});

test("invoice labels prefer Settings prefix and otherwise keep the base formula", () => {
  assert.equal(invoiceLabel("MCS", "12", "INV-12"), "MCS-12");
  assert.equal(invoiceLabel("INV-", "4", "INV-4"), "INV-4");
  assert.equal(invoiceLabel("", "4", "INV-4"), "INV-4");
  assert.equal(quoteLabel("8"), "Quote 8");
});

test("document money is computed in cents from lines and tax rate", () => {
  const priced = breakdown({
    lines: [{ id: "recAAAAAAAAAAAAAA", quantity: 1, unitPrice: 99.95 }],
    taxRate: 0.08,
    amountPaid: 0,
  });
  assert.equal(priced.subtotal, 99.95);
  assert.equal(priced.tax, 8);
  assert.equal(priced.total, 107.95);
  assert.equal(priced.lineTotal("recAAAAAAAAAAAAAA"), 99.95);
  const fallback = breakdown({
    lines: [],
    taxRate: 0,
    amountPaid: 0,
    fallback: { subtotal: 10, tax: 0, total: 10, balance: 10 },
  });
  assert.equal(fallback.balance, 10);
});

test("writes omit formula, rollup, and autonumber fields and keep linked record ids", () => {
  const encoded = encodeFields({
    Label: "INV-1",
    Tax: 8,
    Total: 100,
    "Tax Rate": 0.08,
    Client: ["recAAAAAAAAAAAAAA"],
    Email: null,
  });
  assert.equal("Label" in encoded, false);
  assert.equal("Tax" in encoded, false);
  assert.equal("Total" in encoded, false);
  assert.equal(encoded["Tax Rate"], 0.08);
  assert.equal(encoded.Email, null);
  assert.equal(readOnlyFields.has("Balance"), true);
  assert.deepEqual(
    linkIds([{ id: "recAAAAAAAAAAAAAA" }, "Mon", "recBBBBBBBBBBBBBB"]),
    ["recAAAAAAAAAAAAAA", "recBBBBBBBBBBBBBB"],
  );
});

test("money amounts that are not binary-exact still save", () => {
  const id = "rec" + "a".repeat(14);
  assert.equal(
    payment.parse({ id, amount: 10.1, date: "2026-12-11", method: "Check" })
      .amount,
    10.1,
  );
  assert.equal(
    payment.parse({ id, amount: "19.99", date: "2026-12-11", method: "Cash" })
      .amount,
    19.99,
  );
  assert.equal(
    client.parse({
      id: "",
      name: "North office",
      contact: "",
      email: "",
      phone: "334-246-1179",
      service: "100 Main Street",
      billing: "",
      status: "Lead",
      notes: "",
    }).phone,
    "334-246-1179",
  );
});
