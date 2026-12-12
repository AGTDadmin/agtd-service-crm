import test from "node:test";
import assert from "node:assert/strict";
import { createHmac } from "node:crypto";
import { invoiceIdFromPayment, verifySquareSignature } from "../lib/square";
import { coverLabel, outLabel } from "../lib/coverage";

test("square webhook signatures reject a changed body", () => {
  const key = "square-key";
  const url = "https://crm.example.com/api/webhooks/square";
  const body = '{"type":"payment.updated"}';
  const signature = createHmac("sha256", key).update(url + body).digest("base64");
  assert.equal(verifySquareSignature({ body, signature, url, key }), true);
  assert.equal(verifySquareSignature({ body: body + " ", signature, url, key }), false);
  assert.equal(verifySquareSignature({ body, signature, url, key: "other" }), false);
  assert.equal(
    invoiceIdFromPayment({ note: "invoice:recAAAAAAAAAAAAAA" }),
    "recAAAAAAAAAAAAAA",
  );
});

test("coverage labels name both cleaners", () => {
  assert.equal(outLabel("Sick", "Blair"), "Out (Sick) - Covered by Blair");
  assert.equal(outLabel("Sick"), "Out (Sick)");
  assert.equal(coverLabel("Ada"), "Covering for Ada");
});
