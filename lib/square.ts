import { createHmac, randomUUID, timingSafeEqual } from "node:crypto";

export function squareConfigured() {
  return Boolean(process.env.SQUARE_ACCESS_TOKEN && process.env.SQUARE_LOCATION_ID);
}

export function squareBase() {
  return process.env.SQUARE_ENVIRONMENT === "sandbox"
    ? "https://connect.squareupsandbox.com"
    : "https://connect.squareup.com";
}

export function verifySquareSignature(input: {
  body: string;
  signature: string;
  url: string;
  key: string;
}) {
  if (!input.key || !input.signature) return false;
  const digest = createHmac("sha256", input.key)
    .update(input.url + input.body)
    .digest();
  const given = Buffer.from(input.signature, "base64");
  if (given.length !== digest.length) return false;
  return timingSafeEqual(given, digest);
}

export async function createSquareLink(input: {
  invoiceId: string;
  label: string;
  amountCents: number;
  redirectUrl?: string;
}) {
  if (!squareConfigured()) throw Error("Square is not configured.");
  if (input.amountCents <= 0) throw Error("There is no balance to collect.");
  const res = await fetch(squareBase() + "/v2/online-checkout/payment-links", {
    method: "POST",
    headers: {
      Authorization: "Bearer " + process.env.SQUARE_ACCESS_TOKEN,
      "Content-Type": "application/json",
      "Square-Version": "2025-01-23",
    },
    body: JSON.stringify({
      idempotency_key: randomUUID(),
      description: input.label.slice(0, 255),
      payment_note: "invoice:" + input.invoiceId,
      checkout_options: input.redirectUrl
        ? { redirect_url: input.redirectUrl }
        : undefined,
      order: {
        location_id: process.env.SQUARE_LOCATION_ID,
        reference_id: input.invoiceId,
        line_items: [
          {
            name: input.label.slice(0, 255),
            quantity: "1",
            base_price_money: {
              amount: input.amountCents,
              currency: "USD",
            },
          },
        ],
      },
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (!res.ok) throw Error("Square pay link could not be created.");
  const json = (await res.json()) as {
    payment_link?: { id?: string; url?: string };
  };
  const link = json.payment_link;
  if (!link?.id || !link.url) throw Error("Square pay link could not be created.");
  return { id: link.id, url: link.url };
}

const seenPayments = new Set<string>();

export function rememberSquarePayment(id: string) {
  if (seenPayments.has(id)) return false;
  seenPayments.add(id);
  if (seenPayments.size > 5000) seenPayments.clear();
  return true;
}

export function invoiceIdFromPayment(payment: {
  note?: string;
  reference_id?: string;
}) {
  const note = payment.note || "";
  const match = note.match(/invoice:(rec[a-zA-Z0-9]{14})/);
  if (match) return match[1];
  if (/^rec[a-zA-Z0-9]{14}$/.test(payment.reference_id || ""))
    return payment.reference_id;
  return "";
}
