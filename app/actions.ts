"use server";
import { redirect } from "next/navigation";
import { revalidatePath } from "next/cache";
import { z } from "zod";
import {
  login,
  logout,
  noteSetPasswordFailure,
  randomToken,
  requireAdmin,
  requireOffice,
  setPasswordBlocked,
  startOfficeSession,
} from "@/lib/auth";
import {
  canCreatePasswordLink,
  completePasswordSetup,
  passwordLinkNeedCopy,
} from "@/lib/password-setup";
import { issuePasswordToken } from "@/lib/password-tokens";
import {
  AirtableError,
  arr,
  byToken,
  exclusive,
  flag,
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
import { addDays, today, weekdayOf } from "@/lib/schedule";
import { sendDoc } from "@/lib/billing";
import { rowFigures } from "@/lib/documents";
import { breakdown, formatPhone } from "@/lib/format";
import { hoursBetween, outNote, stripOutNote, weekRange } from "@/lib/payroll";
import { applyPayment } from "@/lib/payments";
import { coveredByNote, coverLabel } from "@/lib/coverage";
import {
  adminReturnPath,
  dayOutFields,
  dayOutPatch,
  employeeFields,
  knownReason,
  shiftFields,
  timeEntryFields,
  withoutOutChoice,
} from "@/lib/staff";
import bcrypt from "bcryptjs";
import { businessZone, zonedDateTimeToIso } from "@/lib/zoned";
const raw = (d: FormData) => Object.fromEntries(d.entries());
const string = (d: FormData, k: string) => String(d.get(k) ?? "");
const json = (d: FormData, k: string) => JSON.parse(string(d, k));
function finish(path: string): never {
  revalidatePath("/admin", "layout");
  redirect(path);
}
export async function signIn(d: FormData) {
  const result = await login(string(d, "email"), string(d, "password"));
  if (result === "crew") redirect("/crew");
  if (result === "admin") redirect("/admin");
  redirect("/login?failed=1");
}
export async function signOut() {
  await logout();
  redirect("/login");
}
export async function saveClient(d: FormData) {
  await requireOffice();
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
        "Access Notes": p.access || null,
        ...(!p.id && { "Portal Token": randomToken() }),
      },
      p.id,
    ),
  );
  finish("/admin/clients/" + r.id);
}
export async function saveAgreement(d: FormData) {
  await requireOffice();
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
        "Pricing Mode": p.pricingMode,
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
  await requireOffice();
  const p = v.documentInput.parse({ ...raw(d), lines: json(d, "lines") });
  const recordId = string(d, "id");
  const quote = p.kind === "quotes";
  const fields = {
    Client: [p.client],
    "Tax Rate": p.tax / 100,
    "Issue Date": p.issue,
    ...(quote
      ? {
          Title: p.title,
          "Valid Until": p.until,
          "Proposed Billing Frequency": p.frequency,
          Notes: p.notes,
        }
      : {
          "Due Date": p.until,
          "Pay Link": p.pay || null,
          Notes: p.notes,
        }),
  };
  const r = await exclusive(async () => {
    const table = quote ? "ql" : "il";
    const key = quote ? "Quote" : "Invoice";
    if (recordId) {
      const id = v.id.parse(recordId);
      const current = await get(p.kind, id);
      if (str(current, "Status") !== "Draft")
        throw Error("Only drafts can be edited.");
      await put(p.kind, fields, id);
      let existing = (await list(table)).filter((line) => linked(line, key, id));
      for (const line of p.lines) {
        const match = line.id
          ? existing.find((row) => row.id === line.id)
          : undefined;
        if (match) {
          existing = existing.filter((row) => row.id !== match.id);
          await put(
            table,
            {
              Description: line.description,
              Quantity: line.quantity,
              "Unit Price": line.price,
            },
            match.id,
          );
        } else {
          await put(table, {
            [key]: [id],
            Description: line.description,
            Quantity: line.quantity,
            "Unit Price": line.price,
          });
        }
      }
      for (const leftover of existing) await remove(table, leftover.id);
      return current;
    }
    const token = z
      .string()
      .regex(/^[a-f0-9]{64}$/)
      .parse(d.get("request"));
    const created =
      (await byToken(p.kind, token)) ??
      (await upsert(p.kind, "Public Token", {
        ...fields,
        Status: "Draft",
        "Public Token": token,
      }));
    if (str(created, "Status") !== "Draft") return created;
    const existing = (await list(table)).filter((line) =>
      linked(line, key, created.id),
    );
    for (const line of p.lines) {
      const index = existing.findIndex(
        (row) =>
          str(row, "Description") === line.description &&
          num(row, "Unit Price") === line.price &&
          num(row, "Quantity") === line.quantity,
      );
      if (index >= 0) {
        existing.splice(index, 1);
        continue;
      }
      await put(table, {
        [key]: [created.id],
        Description: line.description,
        Quantity: line.quantity,
        "Unit Price": line.price,
      });
    }
    return created;
  });
  finish("/admin/" + p.kind + "/" + r.id);
}
export async function send(d: FormData) {
  await requireOffice();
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
  await requireOffice();
  const selected = String(d.get("lines") || "[]");
  const parsed = v.convertInput.parse({
    id: d.get("id"),
    pricingMode: d.get("pricingMode"),
    frequency: d.get("frequency"),
    days: d.getAll("days"),
    start: d.get("start"),
    next: d.get("next"),
    lines: JSON.parse(selected),
  });
  const a = await exclusive(async () => {
    const q = await get("quotes", parsed.id);
    if (str(q, "Status") !== "Accepted")
      throw Error("Accept the quote before converting.");
    const existing = arr(q, "Converted Agreement")[0];
    const marker = "Preparing checklist from quote " + parsed.id;
    const current = existing ? await get("agreements", existing) : undefined;
    if (current && str(current, "Notes") !== marker) return current.id;
    const quoteLines = (await list("ql")).filter((line) =>
      linked(line, "Quote", parsed.id),
    );
    const chosen = parsed.lines.filter(
      (line) => line.include && quoteLines.some((row) => row.id === line.id),
    );
    const price = chosen.length
      ? breakdown({
          lines: chosen.map((line) => {
            const row = quoteLines.find((item) => item.id === line.id)!;
            return {
              id: line.id,
              quantity: num(row, "Quantity"),
              unitPrice: num(row, "Unit Price"),
            };
          }),
          taxRate: 0,
          amountPaid: 0,
        }).subtotal
      : quoteLines.length
        ? breakdown({
            lines: quoteLines.map((line) => ({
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
        Quotes: [parsed.id],
        Notes: marker,
        Status: "Paused",
        Price: price,
        "Pricing Mode": parsed.pricingMode,
        "Billing Frequency": parsed.frequency,
        "Service Days": parsed.days,
        "Start Date": parsed.start,
        "Next Invoice Date": parsed.next,
      }));
    const items = (await list("items")).filter((item) =>
      linked(item, "Agreement", r.id),
    );
    for (const [index, line] of chosen.entries()) {
      const row = quoteLines.find((item) => item.id === line.id);
      if (!row) continue;
      if (items.some((item) => str(item, "Description") === str(row, "Description")))
        continue;
      await put("items", {
        Agreement: [r.id],
        Description: str(row, "Description"),
        Frequency: line.frequency,
        "Sort Order": index + 1,
      });
    }
    await put("agreements", { Notes: str(q, "Notes") }, r.id);
    return r.id;
  });
  finish("/admin/agreements/" + a);
}
export async function recordPayment(d: FormData) {
  await requireOffice();
  const p = v.payment.parse(raw(d));
  const previous = z.coerce.number().parse(d.get("previous"));
  await applyPayment({
    invoiceId: p.id,
    amount: p.amount,
    date: p.date,
    method: p.method,
    reference: p.reference,
    notes: p.notes,
    previous,
  });
  finish("/admin/invoices/" + p.id);
}
export async function voidDocument(d: FormData) {
  await requireOffice();
  const kind = z.enum(["quotes", "invoices"]).parse(d.get("kind"));
  const id = v.id.parse(d.get("id"));
  await exclusive(async () => {
    const row = await get(kind, id);
    if (str(row, "Status") === "Void") return;
    await put(kind, { Status: "Void" }, id);
  });
  finish("/admin/" + kind + "/" + id);
}
async function putShift(fields: Parameters<typeof put>[1], id?: string) {
  try {
    return await put("shifts", fields, id);
  } catch (error) {
    if (error instanceof AirtableError && error.invalidOption === "Out")
      return put("shifts", withoutOutChoice(fields), id);
    throw error;
  }
}
export async function saveEmployee(d: FormData) {
  await requireAdmin();
  const p = v.employeeInput.parse({
    ...raw(d),
    phone: formatPhone(string(d, "phone")),
    loginEnabled: d.get("loginEnabled") === "yes" ? "yes" : "no",
    clearPin: d.get("clearPin") === "yes" ? "yes" : "no",
  });
  if (p.loginEnabled === "yes" && !p.loginRole)
    throw Error("Choose a login role before enabling office login.");
  const r = await exclusive(async () => {
    const saved = await put(
      "employees",
      {
        ...employeeFields({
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
        "Login Enabled": p.loginEnabled === "yes",
        "Login Role": p.loginRole || null,
        ...(p.password
          ? { "Password Hash": await bcrypt.hash(p.password, 12) }
          : {}),
        ...(p.clearPin === "yes"
          ? { "PIN Hash": null }
          : p.pin
            ? { "PIN Hash": await bcrypt.hash(p.pin, 12) }
            : {}),
      },
      p.id,
    );
    return saved;
  });
  finish("/admin/employees/" + r.id);
}
export async function createPasswordLink(
  _prev: { url: string; error: string },
  d: FormData,
) {
  await requireAdmin();
  const id = v.id.parse(string(d, "id"));
  const employee = await get("employees", id);
  if (!canCreatePasswordLink(employee))
    return { url: "", error: passwordLinkNeedCopy };
  if (!process.env.APP_URL)
    return {
      url: "",
      error: "Set APP_URL on the server before creating a password link.",
    };
  const issued = await issuePasswordToken(employee.id);
  return {
    url: new URL("/set-password?token=" + issued.token, process.env.APP_URL).href,
    error: "",
  };
}
export async function setPassword(d: FormData) {
  const token = string(d, "token");
  const retry = (failed: string): never => {
    const query = new URLSearchParams({ failed });
    if (token) query.set("token", token);
    redirect("/set-password?" + query);
  };
  if (await setPasswordBlocked()) retry("later");
  const result = await completePasswordSetup({
    token,
    password: string(d, "password"),
    confirm: string(d, "confirm"),
  });
  if (!result.ok) {
    await noteSetPasswordFailure();
    retry(result.retry ? "password" : "link");
  } else {
    try {
      await startOfficeSession(result.role, result.employeeId, result.passwordHash);
    } catch {
      redirect("/login?ready=1");
    }
    redirect(result.role === "Crew" ? "/crew" : "/admin");
  }
}
export async function saveShift(d: FormData) {
  await requireOffice();
  const p = v.shiftInput.parse({
    ...raw(d),
    out: d.get("out") === "on" ? "on" : "",
    reason: string(d, "reason"),
    agreement: string(d, "agreement"),
    cover: string(d, "cover"),
  });
  const zone = businessZone();
  const markingOut = p.out === "on" || p.status === "Out";
  const r = await exclusive(async () => {
    const people = await list("employees");
    const originalName =
      people.find((person) => person.id === p.employee)?.fields.Name || "Cleaner";
    const coverName =
      people.find((person) => person.id === p.cover)?.fields.Name || "";
    const saved = await putShift(
      shiftFields({
        date: p.date,
        start: p.start ? zonedDateTimeToIso(p.start, zone) : "",
        end: p.end ? zonedDateTimeToIso(p.end, zone) : "",
        status: markingOut ? "Out" : p.status,
        notes: markingOut ? outNote(p.reason, p.notes) : stripOutNote(p.notes),
        employeeId: p.employee,
        clientId: p.client,
        agreementId: p.agreement,
        outReason: markingOut ? knownReason(p.reason) : "",
        coverNote: markingOut && coverName ? coveredByNote(String(coverName), p.notes) : "",
      }),
      p.id,
    );
    if (markingOut && p.cover && p.employee) {
      const shifts = await list("shifts");
      const existing = shifts.find(
        (row) =>
          row.id !== saved.id &&
          str(row, "Date") === p.date &&
          linked(row, "Original Employee", p.employee) &&
          (p.agreement
            ? linked(row, "Agreement", p.agreement)
            : linked(row, "Client", p.client)),
      );
      await putShift(
        shiftFields({
          date: p.date,
          start: p.start ? zonedDateTimeToIso(p.start, zone) : "",
          end: p.end ? zonedDateTimeToIso(p.end, zone) : "",
          status: "Published",
          notes: "",
          employeeId: p.cover,
          clientId: p.client,
          agreementId: p.agreement,
          originalEmployeeId: p.employee,
          coverNote: coverLabel(String(originalName)),
        }),
        existing?.id,
      );
    }
    return saved;
  });
  finish(adminReturnPath(string(d, "next"), "/admin/schedules?shift=" + r.id));
}
export async function markShiftOut(d: FormData) {
  await requireOffice();
  const p = v.markOutInput.parse({
    id: d.get("id"),
    reason: string(d, "reason"),
    cover: string(d, "cover"),
    note: string(d, "note"),
  });
  await exclusive(async () => {
    const current = await get("shifts", p.id);
    const employeeId = arr(current, "Employee")[0] || "";
    const people = await list("employees");
    const coverName = people.find((person) => person.id === p.cover)?.fields.Name;
    await putShift(
      {
        ...dayOutPatch(
          str(current, "Notes"),
          p.reason,
          p.cover && coverName ? coveredByNote(String(coverName), p.note) : p.note,
        ),
      },
      p.id,
    );
    if (p.cover && employeeId && p.cover !== employeeId) {
      const originalName =
        people.find((person) => person.id === employeeId)?.fields.Name || "Cleaner";
      await putShift(
        shiftFields({
          date: str(current, "Date"),
          start: str(current, "Start Time"),
          end: str(current, "End Time"),
          status: "Published",
          notes: "",
          employeeId: p.cover,
          clientId: arr(current, "Client")[0] || "",
          agreementId: arr(current, "Agreement")[0] || "",
          originalEmployeeId: employeeId,
          coverNote: coverLabel(String(originalName)),
        }),
      );
    }
  });
  finish(adminReturnPath(string(d, "next"), "/admin/schedules"));
}
export async function saveDayOut(d: FormData) {
  await requireOffice();
  const p = v.dayOutInput.parse(raw(d));
  await exclusive(() =>
    putShift(
      dayOutFields({
        date: p.date,
        employeeId: p.employee,
        clientId: p.client,
        reason: p.reason,
      }),
    ),
  );
  finish(adminReturnPath(string(d, "next"), "/admin/schedules"));
}
export async function generateWeek(d: FormData) {
  await requireOffice();
  const week = v.date.parse(d.get("week"));
  const start = weekRange(week).start;
  await exclusive(async () => {
    const [agreements, shifts] = await Promise.all([
      list("agreements"),
      list("shifts"),
    ]);
    const zone = businessZone();
    for (const agreement of agreements) {
      if (str(agreement, "Status") !== "Active") continue;
      const serviceDays = arr(agreement, "Service Days");
      const begin = str(agreement, "Start Date");
      const end = str(agreement, "End Date");
      for (let offset = 0; offset < 7; offset++) {
        const date = addDays(start, offset);
        if (!serviceDays.includes(weekdayOf(date))) continue;
        if (begin && date < begin) continue;
        if (end && date > end) continue;
        if (
          shifts.some(
            (row) => linked(row, "Agreement", agreement.id) && str(row, "Date") === date,
          )
        )
          continue;
        const created = await putShift(
          shiftFields({
            date,
            start: zonedDateTimeToIso(date + "T09:00", zone),
            end: zonedDateTimeToIso(date + "T11:00", zone),
            status: "Published",
            notes: "",
            employeeId: "",
            clientId: arr(agreement, "Client")[0] || "",
            agreementId: agreement.id,
          }),
        );
        if (created.omitted?.includes("Agreement")) {
          if (created.id) await remove("shifts", created.id);
          throw Error("Add an Agreement link on Shifts before generating the week.");
        }
        shifts.push(created);
      }
    }
  });
  finish("/admin/schedules?from=" + start + "&to=" + addDays(start, 6) + "&layout=grid");
}
export async function approveHours(d: FormData) {
  await requireOffice();
  const range = v.payPeriod.parse({ from: d.get("from"), to: d.get("to") });
  await exclusive(async () => {
    const entries = await list("entries");
    for (const entry of entries) {
      const date = str(entry, "Date");
      if (date < range.from || date > range.to) continue;
      if (flag(entry, "Approved")) continue;
      if (!str(entry, "Clock Out") && !num(entry, "Hours")) continue;
      await put("entries", { Approved: true }, entry.id);
    }
  });
  finish(adminReturnPath(string(d, "next"), "/admin/hours?from=" + range.from + "&to=" + range.to));
}
export async function saveSettings(d: FormData) {
  await requireAdmin();
  const p = v.settingsInput.parse({
    ...raw(d),
    phone: formatPhone(string(d, "phone")),
  });
  await exclusive(async () => {
    const [current] = await list("settings");
    if (!current) throw Error("Create the business Settings record first.");
    await put(
      "settings",
      {
        "Business Name": p.name,
        Phone: p.phone || null,
        Email: p.email || null,
        Website: p.website || null,
        "Brand Color": p.color,
        "Invoice Prefix": p.prefix || null,
        "Default Payment Terms Days": p.terms,
        "Default Tax Rate": p.tax / 100,
      },
      current.id,
    );
  });
  finish("/settings");
}
export async function saveTime(d: FormData) {
  await requireOffice();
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
  await requireOffice();
  const id = v.id.parse(d.get("id")),
    url = z.union([z.literal(""), z.httpUrl()]).parse(d.get("pay"));
  await exclusive(() => put("invoices", { "Pay Link": url || null }, id));
  finish("/admin/invoices/" + id);
}
