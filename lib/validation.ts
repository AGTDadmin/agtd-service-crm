import { z } from "zod";
import {
  agreementStates,
  clientStates,
  weekdays,
  tasks,
  methods,
} from "./schema";
import { frequencies } from "./schedule";
export const id = z.string().regex(/^rec[a-zA-Z0-9]{14}$/);
const optionalId = z.union([id, z.literal("")]);
const name = z.string().trim().min(1).max(300),
  notes = z.string().max(6000);
export const date = z.iso.date(),
  optionalDate = z.union([date, z.literal("")]);
const cents = (n: number) => Math.round(n * 100) / 100;
const amount = z.coerce.number().min(0).max(1e8).transform(cents);
const link = z.union([z.literal(""), z.httpUrl()]);
const numeric = z.coerce.number().min(0.01).max(1e6).transform(cents);
export const client = z.object({
  id: optionalId,
  name,
  contact: notes,
  email: z.union([z.email(), z.literal("")]),
  phone: z.string().regex(/^(?:\d{3}-\d{3}-\d{4})?$/),
  service: notes,
  billing: notes,
  status: z.enum(clientStates),
  notes,
});
const item = z.object({
  id: optionalId,
  description: name,
  area: notes,
  frequency: z.enum(tasks),
});
export const agreement = z
  .object({
    id: optionalId,
    name,
    client: id,
    status: z.enum(agreementStates),
    price: amount,
    frequency: z.enum(frequencies),
    next: date,
    start: date,
    end: optionalDate,
    days: z.array(z.enum(weekdays)),
    visits: z.coerce.number().int().min(0).max(1000),
    notes,
    items: z.array(item).max(150),
  })
  .refine(
    (v) => v.next >= v.start && (!v.end || v.end >= v.start),
    "Check the agreement dates.",
  );
export const documentInput = z
  .object({
    kind: z.enum(["quotes", "invoices"]),
    client: id,
    title: notes,
    issue: date,
    until: date,
    tax: z.coerce.number().min(0).max(100).transform(cents),
    frequency: z.enum(frequencies),
    notes,
    pay: link,
    lines: z
      .array(z.object({ description: name, quantity: numeric, price: amount }))
      .min(1)
      .max(150),
  })
  .refine(
    (v) =>
      v.until >= v.issue &&
      (v.kind === "invoices" || v.title.trim().length > 0),
    "Check the title and dates.",
  );
export const payment = z.object({
  id,
  amount: z.coerce.number().positive().max(1e8).transform(cents),
  date,
  method: z.enum(methods),
});
