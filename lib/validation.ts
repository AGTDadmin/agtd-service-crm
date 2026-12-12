import { z } from "zod";
import {
  agreementStates,
  clientStates,
  employeeStates,
  payTypes,
  shiftStates,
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
const localDateTime = z.string().regex(/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/);
const optionalLocal = z.union([localDateTime, z.literal("")]);
const optionalAmount = z.union([z.literal(""), amount]);
const optionalHours = z.union([
  z.literal(""),
  z.coerce.number().min(0).max(336).transform(cents),
]);
export const employeeInput = z.object({
  id: optionalId,
  name,
  email: z.union([z.email(), z.literal("")]),
  phone: z.string().regex(/^(?:\d{3}-\d{3}-\d{4})?$/),
  status: z.enum(employeeStates),
  role: z.string().trim().max(300),
  payType: z.enum(payTypes),
  payRate: amount,
  hireDate: optionalDate,
  notes,
});
export const shiftInput = z
  .object({
    id: optionalId,
    employee: id,
    client: optionalId,
    date,
    start: optionalLocal,
    end: optionalLocal,
    status: z.enum(shiftStates),
    notes,
    out: z.union([z.literal("on"), z.literal("")]),
    reason: z.string().trim().max(500),
  })
  .refine(
    (v) => !v.start || !v.end || v.end > v.start,
    "End time must be after start time.",
  )
  .refine(
    (v) => v.out !== "on" || v.reason.length > 0,
    "Add a reason for the day out.",
  );
export const timeInput = z
  .object({
    id: optionalId,
    employee: id,
    client: optionalId,
    date,
    clockIn: optionalLocal,
    clockOut: optionalLocal,
    hours: optionalHours,
    rate: optionalAmount,
    notes,
  })
  .refine(
    (v) =>
      (typeof v.hours === "number" && v.hours > 0) ||
      (v.clockIn !== "" && v.clockOut !== ""),
    "Enter hours or a start and end.",
  )
  .refine(
    (v) => !v.clockIn || !v.clockOut || v.clockOut > v.clockIn,
    "Clock out must be after clock in.",
  );
export const markOutInput = z.object({
  id,
  reason: z.string().trim().min(1).max(500),
});
export const dayOutInput = z.object({
  employee: id,
  client: optionalId,
  date,
  reason: z.string().trim().min(1).max(500),
});
export const payPeriod = z
  .object({ from: date, to: date })
  .refine((v) => v.from <= v.to, "Check the pay period.");
