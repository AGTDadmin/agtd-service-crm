import { applyPayment } from "@/lib/payments";
import { today } from "@/lib/schedule";
import {
  invoiceIdFromPayment,
  rememberSquarePayment,
  verifySquareSignature,
} from "@/lib/square";

export const dynamic = "force-dynamic";

export async function POST(request: Request) {
  const key = process.env.SQUARE_WEBHOOK_SIGNATURE_KEY;
  const body = await request.text();
  const signature = request.headers.get("x-square-hmacsha256-signature") || "";
  const url = new URL("/api/webhooks/square", process.env.APP_URL || "http://localhost").href;
  if (!key || !verifySquareSignature({ body, signature, url, key }))
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  let payload: {
    type?: string;
    data?: {
      object?: {
        payment?: {
          id?: string;
          status?: string;
          note?: string;
          reference_id?: string;
          created_at?: string;
          amount_money?: { amount?: number; currency?: string };
        };
      };
    };
  };
  try {
    payload = JSON.parse(body);
  } catch {
    return Response.json({ ignored: true });
  }
  const payment = payload.data?.object?.payment;
  if (!payment?.id || payment.status !== "COMPLETED")
    return Response.json({ ignored: true });
  if (payment.amount_money?.currency && payment.amount_money.currency !== "USD")
    return Response.json({ ignored: true });
  const invoiceId = invoiceIdFromPayment(payment);
  if (!invoiceId) return Response.json({ ignored: true });
  if (!rememberSquarePayment(payment.id)) return Response.json({ ok: true });
  const amount = (payment.amount_money?.amount || 0) / 100;
  if (amount <= 0) return Response.json({ ignored: true });
  const date = payment.created_at ? today(new Date(payment.created_at)) : today();
  try {
    await applyPayment({
      invoiceId,
      amount,
      date,
      method: "Card",
      reference: payment.id || "",
      notes: "Square",
      capToBalance: true,
    });
  } catch (error) {
    console.info(
      "[square] payment was not applied",
      payment.id,
      error instanceof Error ? error.message : "failed",
    );
    return Response.json({ error: "Payment was not applied." }, { status: 500 });
  }
  return Response.json({ ok: true });
}
