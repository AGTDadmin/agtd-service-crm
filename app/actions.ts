"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import { requireAdmin, login, logout, randomToken } from "@/lib/auth";
import {
  arr,
  byToken,
  exclusive,
  get,
  list,
  linked,
  num,
  put,
  remove,
  str,
  upsert,
} from "@/lib/db";
import * as v from "@/lib/validation";
import { today } from "@/lib/schedule";
import { sendDoc } from "@/lib/billing";
import { rowFigures } from "@/lib/documents";
import { breakdown, formatPhone } from "@/lib/format";
import { hoursBetween, outNote, stripOutNote } from "@/lib/payroll";
import {
  adminReturnPath,
  dayOutFields,
  dayOutPatch,
  employeeFields,
  shiftFields,
  timeEntryFields,
} from "@/lib/staff";
import { businessZone, zonedDateTimeToIso } from "@/lib/zoned";
const raw = (d: FormData) => Object.fromEntries(d.entries());
const string = (d: FormData, k: string) => String(d.get(k) ?? "");
const json = (d: FormData, k: string) => JSON.parse(string(d, k));
function finish(path: string): never {
  revalidatePath("/admin", "layout");
  redirect(path);
}
export async function signIn(d: FormData) {
  if (await login(string(d, "email"), string(d, "password")))
    redirect("/admin");
  redirect("/login?failed=1");
}
export async function signOut() {
  await logout();
  redirect("/login");
}
export async function saveClient(d: FormData) {
  await requireAdmin();
  const p = v.client.parse(raw(d));
  const r = await exclusive(() =>
    put(
      "clients",
      {
        Name: p.name,
        "Contact Name": p.contact,
        Email: p.email || null,
        Phone: p.phone || null,
        "Service Address": p.service,
        "Billing Address": p.billing,
        Status: p.status,
        Notes: p.notes,
        ...(!p.id && { "Portal Token": randomToken() }),
      },
      p.id,
    ),
  );
  finish("/admin/clients/" + r.id);
}
export async function saveAgreement(d: FormData) {
  await requireAdmin();
  const p = v.agreement.parse({
    ...raw(d),
    days: d.getAll("days"),
    items: json(d, "items"),
  });
  await exclusive(async () => {
    const old = p.id
      ? (await list("items")).filter((r) => linked(r, "Agreement", p.id))
      : [];
    if (
      p.items.some((i) => i.id && !old.some((o) => o.id === i.id)) ||
      new Set(p.items.map((i) => i.id).filter(Boolean)).size !==
        p.items.filter((i) => i.id).length
    )
      throw Error("Checklist changed. Reload and retry.");
    const a = await put(
      "agreements",
      {
        Name: p.name,
        Client: [p.client],
        Status: p.status,
        Price: p.price,
        "Billing Frequency": p.frequency,
        "Next Invoice Date": p.next,
        "Start Date": p.start,
        "End Date": p.end || null,
        "Service Days": p.days,
        "Visits Per Period": p.visits,
        Notes: p.notes,
      },
      p.id,
    );
    for (const [index, i] of p.items.entries())
      await put(
        "items",
        {
          Description: i.description,
          Area: i.area,
          Frequency: i.frequency,
          "Sort Order": index + 1,
          Agreement: [a.id],
        },
        i.id,
      );
    for (const o of old)
      if (!p.items.some((i) => i.id === o.id)) await remove("items", o.id);
  });
  finish("/admin/clients/" + p.client);
}
export async function createDocument(d: FormData) {
  await requireAdmin();
  const p = v.documentInput.parse({ ...raw(d), lines: json(d, "lines") });
  const token = z
    .string()
    .regex(/^[a-f0-9]{64}$/)
    .parse(d.get("request"));
  const quote = p.kind === "quotes";
  const r = await exclusive(async () => {
    const r =
      (await byToken(p.kind, token)) ??
      (await upsert(p.kind, "Public Token", {
        Client: [p.client],
        Status: "Draft",
        "Tax Rate": p.tax / 100,
        "Public Token": token,
        "Issue Date": p.issue,
        ...(quote
          ? {
              Title: p.title,
              "Valid Until": p.until,
              "Proposed Billing Frequency": p.frequency,
              Notes: p.notes,
            }
          : { "Due Date": p.until, "Pay Link": p.pay || null }),
      }));
    if (str(r, "Status") !== "Draft") return r;
    const table = quote ? "ql" : "il",
      key = quote ? "Quote" : "Invoice";
    const existing = (await list(table)).filter((l) => linked(l, key, r.id));
    for (const line of p.lines) {
      const i = existing.findIndex(
        (l) =>
          str(l, "Description") === line.description &&
          num(l, "Unit Price") === line.price &&
          num(l, "Quantity") === line.quantity,
      );
      if (i >= 0) {
        existing.splice(i, 1);
        continue;
      }
      await put(table, {
        [key]: [r.id],
        Description: line.description,
        Quantity: line.quantity,
        "Unit Price": line.price,
      });
    }
    return r;
  });
  finish("/admin/" + p.kind + "/" + r.id);
}
export async function send(d: FormData) {
  await requireAdmin();
  const kind = z.enum(["quotes", "invoices"]).parse(d.get("kind")),
    id = v.id.parse(d.get("id"));
  await exclusive(async () => {
    const r = await get(kind, id);
    if (str(r, "Status") === "Draft") await sendDoc(kind, r);
  });
  finish("/admin/" + kind + "/" + id);
}
export async function decide(d: FormData) {
  const token = string(d, "token"),
    status = z.enum(["Accepted", "Declined"]).parse(d.get("decision"));
  await exclusive(async () => {
    const r = await byToken("quotes", token);
    if (!r || str(r, "Status") !== "Sent") return;
    if (str(r, "Valid Until") < today()) {
      await put("quotes", { Status: "Expired" }, r.id);
      return;
    }
    await put(
      "quotes",
      {
        Status: status,
        ...(status === "Accepted" && {
          "Accepted At": new Date().toISOString(),
        }),
      },
      r.id,
    );
  });
  finish("/share/quotes/" + token);
}
export async function convert(d: FormData) {
  await requireAdmin();
  const id = v.id.parse(d.get("id"));
  const a = await exclusive(async () => {
    const q = await get("quotes", id);
    if (str(q, "Status") !== "Accepted")
      throw Error("Accept the quote before converting.");
    const existing = arr(q, "Converted Agreement")[0];
    // Keep a recoverable marker until all quote lines have become checklist items.
    const marker = "Preparing checklist from quote " + id;
    const current = existing ? await get("agreements", existing) : undefined;
    if (current && str(current, "Notes") !== marker) return current.id;
    const lines = (await list("ql"))
      .filter((l) => linked(l, "Quote", id))
      .sort((a, b) => a.id.localeCompare(b.id));
    const price = lines.length
      ? breakdown({
          lines: lines.map((line) => ({
            id: line.id,
            quantity: num(line, "Quantity"),
            unitPrice: num(line, "Unit Price"),
          })),
          taxRate: 0,
          amountPaid: 0,
        }).subtotal
      : num(q, "Subtotal");
    const r =
      current ??
      (await put("agreements", {
        Name: str(q, "Title"),
        Client: arr(q, "Client"),
        Quotes: [id],
        Notes: marker,
        Status: "Paused",
        Price: price,
        "Billing Frequency": str(q, "Proposed Billing Frequency"),
        "Start Date": today(),
        "Next Invoice Date": today(),
      }));
    const items = (await list("items")).filter((i) =>
      linked(i, "Agreement", r.id),
    );
    for (const [i, line] of lines.entries())
      if (!items.some((item) => num(item, "Sort Order") === i + 1))
        await put("items", {
          Agreement: [r.id],
          Description: str(line, "Description"),
          Frequency: "As Needed",
          "Sort Order": i + 1,
        });
    await put("agreements", { Notes: str(q, "Notes") }, r.id);
    return r.id;
  });
  finish("/admin/agreements/" + a);
}
export async function recordPayment(d: FormData) {
  await requireAdmin();
  const p = v.payment.parse(raw(d));
  const previous = z.coerce.number().parse(d.get("previous"));
  await exclusive(async () => {
    const r = await get("invoices", p.id);
    const lines = (await list("il")).filter((line) =>
      linked(line, "Invoice", p.id),
    );
    if (
      !["Sent", "Overdue"].includes(str(r, "Status")) ||
      num(r, "Amount Paid") !== previous
    )
      throw Error("Invoice changed. Reload before recording payment.");
    const paidCents = Math.round(previous * 100) + Math.round(p.amount * 100);
    const totalCents = Math.round(rowFigures("invoices", r, lines).total * 100);
    if (paidCents > totalCents || p.date > today())
      throw Error("Check the payment date and amount.");
    await put(
      "invoices",
      {
        "Amount Paid": paidCents / 100,
        "Paid Date": p.date,
        "Payment Method": p.method,
        ...(paidCents === totalCents && { Status: "Paid" }),
      },
      p.id,
    );
  });
  finish("/admin/invoices/" + p.id);
}
export async function saveEmployee(d: FormData) {
  await requireAdmin();
  const p = v.employeeInput.parse({
    ...raw(d),
    phone: formatPhone(string(d, "phone")),
  });
  const r = await exclusive(() =>
    put(
      "employees",
      employeeFields({
        name: p.name,
        email: p.email,
        phone: p.phone,
        status: p.status,
        role: p.role,
        payType: p.payType,
        payRate: p.payRate,
        hireDate: p.hireDate,
        notes: p.notes,
      }),
      p.id,
    ),
  );
  finish("/admin/employees/" + r.id);
}
export async function saveShift(d: FormData) {
  await requireAdmin();
  const p = v.shiftInput.parse({
    ...raw(d),
    out: d.get("out") === "on" ? "on" : "",
    reason: string(d, "reason"),
  });
  const zone = businessZone();
  const r = await exclusive(() =>
    put(
      "shifts",
      shiftFields({
        date: p.date,
        start: p.start ? zonedDateTimeToIso(p.start, zone) : "",
        end: p.end ? zonedDateTimeToIso(p.end, zone) : "",
        status: p.out === "on" ? "Cancelled" : p.status,
        notes: p.out === "on" ? outNote(p.reason, p.notes) : stripOutNote(p.notes),
        employeeId: p.employee,
        clientId: p.client,
      }),
      p.id,
    ),
  );
  finish(adminReturnPath(string(d, "next"), "/admin/schedules/" + r.id));
}
export async function markShiftOut(d: FormData) {
  await requireAdmin();
  const p = v.markOutInput.parse({
    id: d.get("id"),
    reason: string(d, "reason"),
  });
  await exclusive(async () => {
    const current = await get("shifts", p.id);
    await put("shifts", dayOutPatch(str(current, "Notes"), p.reason), p.id);
  });
  finish(adminReturnPath(string(d, "next"), "/admin/days-out"));
}
export async function saveDayOut(d: FormData) {
  await requireAdmin();
  const p = v.dayOutInput.parse(raw(d));
  await exclusive(() =>
    put(
      "shifts",
      dayOutFields({
        date: p.date,
        employeeId: p.employee,
        clientId: p.client,
        reason: p.reason,
      }),
    ),
  );
  finish(adminReturnPath(string(d, "next"), "/admin/days-out"));
}
export async function saveTime(d: FormData) {
  await requireAdmin();
  const p = v.timeInput.parse(raw(d));
  const zone = businessZone();
  const clockIn = p.clockIn ? zonedDateTimeToIso(p.clockIn, zone) : "";
  const clockOut = p.clockOut ? zonedDateTimeToIso(p.clockOut, zone) : "";
  const hours = p.hours === "" ? hoursBetween(clockIn, clockOut) : p.hours;
  await exclusive(() =>
    put(
      "entries",
      timeEntryFields({
        date: p.date,
        clockIn,
        clockOut,
        hours,
        snapshot: p.rate === "" ? null : p.rate,
        approved: d.get("approved") === "on",
        notes: p.notes,
        employeeId: p.employee,
        clientId: p.client,
      }),
      p.id,
    ),
  );
  finish(adminReturnPath(string(d, "next"), "/admin/hours"));
}
export async function setPayLink(d: FormData) {
  await requireAdmin();
  const id = v.id.parse(d.get("id")),
    url = z.union([z.literal(""), z.httpUrl()]).parse(d.get("pay"));
  await exclusive(() => put("invoices", { "Pay Link": url || null }, id));
  finish("/admin/invoices/" + id);
}
