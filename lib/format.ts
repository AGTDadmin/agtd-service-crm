export function dollars(n: number) {
  return new Intl.NumberFormat("en-US", {
    style: "currency",
    currency: "USD",
  }).format(round2(n));
}

export function round2(n: number) {
  if (!Number.isFinite(n)) return 0;
  return Math.round(n * 100) / 100;
}

export function formatPhone(input: string) {
  const digits = input.replace(/\D/g, "");
  const local =
    digits.length === 11 && digits.startsWith("1") ? digits.slice(1) : digits;
  if (local.length === 10)
    return `${local.slice(0, 3)}-${local.slice(3, 6)}-${local.slice(6)}`;
  return input.replace(/[()]/g, "").replace(/\s+/g, " ").trim();
}

// Customer-facing header. Business street addresses are never part of this line.
export function businessContactLine(b: {
  phone: string;
  email: string;
  website: string;
}) {
  return [b.phone, b.email, b.website].filter(Boolean).join("   ");
}

export function quoteLabel(number: string) {
  const n = number.trim();
  return n ? "Quote " + n : "Quote";
}

export function invoiceLabel(prefix: string, number: string, formulaLabel: string) {
  const n = number.trim();
  const p = prefix.trim().replace(/-+$/, "");
  if (p && n && /^[A-Za-z0-9][A-Za-z0-9-]{0,20}$/.test(p)) return p + "-" + n;
  const fallback = formulaLabel.trim();
  if (fallback) return fallback;
  return n ? "INV-" + n : "Invoice";
}

export type LineInput = { id: string; quantity: number; unitPrice: number };
export type Breakdown = {
  subtotal: number;
  tax: number;
  total: number;
  paid: number;
  balance: number;
  lineTotal: (id: string) => number;
};

// Quantity, unit price, tax rate, and amount paid are writable. Formula and
// rollup money fields are only a fallback when a document has no lines.
export function breakdown(input: {
  lines: LineInput[];
  taxRate: number;
  amountPaid: number;
  fallback?: { subtotal: number; tax: number; total: number; balance: number };
}): Breakdown {
  if (!input.lines.length && input.fallback) {
    return {
      subtotal: round2(input.fallback.subtotal),
      tax: round2(input.fallback.tax),
      total: round2(input.fallback.total),
      paid: round2(input.amountPaid),
      balance: round2(input.fallback.balance),
      lineTotal: () => 0,
    };
  }
  const lineTotals = new Map<string, number>();
  let subtotalCents = 0;
  for (const line of input.lines) {
    const quantity = Number.isFinite(line.quantity) ? line.quantity : 0;
    const unitPrice = Number.isFinite(line.unitPrice) ? line.unitPrice : 0;
    const total = round2(quantity * unitPrice);
    lineTotals.set(line.id, total);
    subtotalCents += Math.round(total * 100);
  }
  const subtotal = subtotalCents / 100;
  const tax = round2(subtotal * (Number.isFinite(input.taxRate) ? input.taxRate : 0));
  const total = round2(subtotal + tax);
  const paid = round2(input.amountPaid);
  return {
    subtotal,
    tax,
    total,
    paid,
    balance: round2(total - paid),
    lineTotal: (id: string) => lineTotals.get(id) ?? 0,
  };
}
