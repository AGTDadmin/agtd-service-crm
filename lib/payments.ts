import "server-only";
import { exclusive, get, list, num, put, str, linked } from "./db";
import { rowFigures } from "./documents";
import { methods } from "./schema";
import { today } from "./schedule";

export async function applyPayment(input: {
  invoiceId: string;
  amount: number;
  date: string;
  method: (typeof methods)[number];
  reference?: string;
  notes?: string;
  previous?: number;
  capToBalance?: boolean;
}) {
  return exclusive(async () => {
    const invoice = await get("invoices", input.invoiceId);
    const status = str(invoice, "Status");
    if (["Draft", "Void", "Paid"].includes(status))
      throw Error("This invoice cannot take a payment.");
    if (
      input.previous !== undefined &&
      num(invoice, "Amount Paid") !== input.previous
    )
      throw Error("Invoice changed. Reload before recording payment.");
    const reference = input.reference?.trim() || "";
    if (reference) {
      const existing = await list("payments");
      if (existing.some((row) => str(row, "Reference") === reference))
        return invoice;
    }
    const lines = (await list("il")).filter((line) =>
      linked(line, "Invoice", input.invoiceId),
    );
    const figures = rowFigures("invoices", invoice, lines);
    const totalCents = Math.round(figures.total * 100);
    const paidCents = Math.round(num(invoice, "Amount Paid") * 100);
    const balanceCents = Math.max(0, totalCents - paidCents);
    if (balanceCents <= 0) return invoice;
    let addCents = Math.round(input.amount * 100);
    if (input.capToBalance) addCents = Math.min(addCents, balanceCents);
    if (addCents <= 0) throw Error("Check the payment amount.");
    if (!input.capToBalance && paidCents + addCents > totalCents)
      throw Error("Check the payment date and amount.");
    if (input.date > today()) throw Error("Check the payment date and amount.");
    const nextPaid = (paidCents + addCents) / 100;
    const nextStatus = nextPaid * 100 >= totalCents ? "Paid" : "Partially Paid";
    await put(
      "payments",
      {
        Payment: input.method + " " + input.date,
        Invoice: [input.invoiceId],
        Date: input.date,
        Amount: addCents / 100,
        Method: input.method,
        Reference: reference || null,
        Notes: input.notes || null,
      },
    );
    return put(
      "invoices",
      {
        "Amount Paid": nextPaid,
        "Paid Date": input.date,
        "Payment Method": input.method,
        Status: nextStatus,
      },
      input.invoiceId,
    );
  });
}
