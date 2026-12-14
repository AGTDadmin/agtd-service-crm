import { z } from "zod";
import {
  agreementStates,
  clientStates,
  employeeStates,
  loginRoles,
  methods,
  outReasons,
  payTypes,
  pricingModes,
  shiftStates,
  tasks,
  weekdays,
} from "./schema";
import { frequencies } from "./schedule";
import { presetIds, securities } from "./mail-presets";
export const id = z.string().regex(/^rec[a-zA-Z0-9]{14}$/);
const optionalId = z.union([id, z.literal("")]);
const name = z.string().trim().min(1).max(300),
  notes = z.string().max(6000);
export const date = z.iso.date(),
  optionalDate = z.union([date, z.literal("")]);
const cents = (n: number) => Math.round(n * 100) / 100;
const amount = z.coerce.number().min(0).max(1e8).transform(cents);
const link = z.union([z.literal(""), z.httpUrl()]);
const numeric = z.coerce.number().min(0).max(1e6).transform(cents);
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
  access: z.string().max(6000).optional().default(""),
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
    pricingMode: z.enum(pricingModes).optional().default("Flat per period"),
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
      .array(
        z.object({
          id: optionalId.optional().default(""),
          description: name,
          quantity: numeric,
          price: amount,
        }),
      )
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
  reference: z.string().max(200).optional().default(""),
  notes: z.string().max(2000).optional().default(""),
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
  loginEnabled: z.enum(["yes", "no"]).optional().default("no"),
  loginRole: z.union([z.enum(loginRoles), z.literal("")]).optional().default(""),
  password: z.union([z.literal(""), z.string().min(8).max(256)]).optional().default(""),
  pin: z.union([z.literal(""), z.string().regex(/^\d{4,6}$/)]).optional().default(""),
  clearPin: z.enum(["yes", "no"]).optional().default("no"),
});
export const shiftInput = z
  .object({
    id: optionalId,
    employee: optionalId,
    client: optionalId,
    agreement: optionalId.optional().default(""),
    date,
    start: optionalLocal,
    end: optionalLocal,
    status: z.enum(shiftStates),
    notes,
    out: z.union([z.literal("on"), z.literal("")]),
    reason: z.union([z.enum(outReasons), z.literal("")]),
    cover: optionalId.optional().default(""),
  })
  .refine(
    (v) => !v.start || !v.end || v.end > v.start,
    "End time must be after start time.",
  )
  .refine(
    (v) => (v.out !== "on" && v.status !== "Out") || v.reason.length > 0,
    "Choose an out reason.",
  )
  .refine((v) => !v.cover || v.cover !== v.employee, "Choose a different covering cleaner.");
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
  reason: z.enum(outReasons),
  cover: optionalId.optional().default(""),
  note: z.string().max(2000).optional().default(""),
});
export const dayOutInput = z.object({
  employee: id,
  client: optionalId,
  date,
  reason: z.enum(outReasons),
});
export const settingsInput = z.object({
  name: z.string().trim().min(1).max(200),
  phone: z.string().regex(/^(?:\d{3}-\d{3}-\d{4})?$/),
  email: z.union([z.email(), z.literal("")]),
  website: link,
  color: z.string().regex(/^#[0-9a-fA-F]{6}$/),
  prefix: z
    .string()
    .trim()
    .regex(/^$|^[A-Za-z0-9][A-Za-z0-9-]{0,20}$/),
  terms: z.coerce.number().int().min(0).max(365),
  tax: z.coerce.number().min(0).max(100).transform(cents),
});
export const convertInput = z.object({
  id,
  pricingMode: z.enum(pricingModes),
  frequency: z.enum(frequencies),
  days: z.array(z.enum(weekdays)),
  start: date,
  next: date,
  lines: z
    .array(
      z.object({
        id,
        include: z.boolean(),
        frequency: z.enum(tasks),
      }),
    )
    .max(150),
});
export const payPeriod = z
  .object({ from: date, to: date })
  .refine((v) => v.from <= v.to, "Check the pay period.");
export const pinInput = z.object({
  phone: z.string().regex(/^\d{3}-\d{3}-\d{4}$/),
  pin: z.string().regex(/^\d{4,6}$/),
});
export const mailboxInput = z.object({
  preset: z.enum(presetIds),
  fromName: z.string().trim().min(1).max(120),
  email: z.email(),
  password: z.string().min(1).max(200),
  smtpHost: z.string().trim().max(253).optional().default(""),
  smtpPort: z.string().trim().max(6).optional().default(""),
  security: z.enum(securities).optional().default("starttls"),
});
export const helpQuestionInput = z.object({
  name: z.string().trim().min(1).max(120),
  message: z.string().trim().min(1).max(4000),
  topic: z.string().trim().max(200).optional().default(""),
});
