import { F, type Field } from "./schema";

// Airtable rejects writes to these. They are formula, rollup, or autonumber fields.
export const readOnlyFields = new Set<Field>([
  "Quote Number",
  "Subtotal",
  "Tax",
  "Total",
  "Line Total",
  "Label",
  "Invoice Number",
  "Balance",
  "Entry",
  "Labor Cost",
]);

export const linkFields = new Set<Field>([
  "Service Agreements",
  "Quotes",
  "Invoices",
  "Time Entries",
  "Shifts",
  "Client",
  "Agreement Items",
  "Agreement",
  "Converted Agreement",
  "Quote Lines",
  "Quote",
  "Invoice Lines",
  "Invoice",
  "Employee",
  "Original Employee",
]);

export function linkIds(value: unknown): string[] {
  const list = Array.isArray(value)
    ? value
    : value == null || value === ""
      ? []
      : [value];
  return list
    .map((item) => {
      if (typeof item === "string") return item;
      if (item && typeof item === "object" && "id" in item)
        return String((item as { id: unknown }).id);
      return "";
    })
    .filter((id) => /^rec[a-zA-Z0-9]{14}$/.test(id));
}

export function decodeValue(field: Field, value: unknown) {
  return linkFields.has(field) ? linkIds(value) : value;
}

export function encodeFields(fields: Partial<Record<Field, unknown>>) {
  return Object.fromEntries(
    Object.entries(fields).flatMap(([key, value]) =>
      readOnlyFields.has(key as Field) || value === undefined
        ? []
        : [[F[key as Field], value]],
    ),
  );
}
