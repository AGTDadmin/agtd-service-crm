import "server-only";
import { createHmac } from "node:crypto";
import { brand } from "./brand";
import {
  get,
  put,
  list,
  upsert,
  str,
  num,
  arr,
  linked,
  byToken,
  type Row,
  type Fields,
} from "./db";
import { documentData, pdf, rowFigures, type Kind } from "./documents";
import { emailProvider } from "./email";
import { frequencies, periods, today, addDays, reminderDue } from "./schedule";
import { issueOnce } from "./occurrence";
import { z } from "zod";
export function publicUrl(kind: Kind, r: Row) {
  return new URL(
    "/share/" + kind + "/" + str(r, "Public Token"),
    process.env.APP_URL,
  ).href;
}
export async function sendDoc(kind: Kind, r: Row, reminder = false) {
  if (!reminder && str(r, "Sent At")) return;
  const d = await documentData(kind, r);
  const to = z.email().parse(str(d.client, "Email"));
  if (!d.lines.length) throw Error("Add a line before sending.");
  const stamp = new Date().toISOString();
  const subject =
    (reminder ? "Payment reminder: " : "") + d.label + " from " + d.b.name;
  const msg = {
    to,
    subject,
    text:
      "View your " +
      (kind === "quotes" ? "quote" : "invoice") +
      ": " +
      publicUrl(kind, r),
    attachment: {
      name: d.label.replace(/[^a-z0-9-]/gi, "_") + ".pdf",
      bytes: await pdf(d),
    },
  };
  const provider = emailProvider();
  provider.checkReady?.();
  // Reserve reminder before delivery. A lost acknowledgement must not trigger a duplicate reminder.
  if (reminder) await put(kind, { "Last Reminder At": stamp }, r.id);
  await provider.send(msg);
  if (!reminder) await put(kind, { "Sent At": stamp, Status: "Sent" }, r.id);
}
export async function cron() {
  const day = today(),
    b = await brand();
  const failures: { id: string; reason: string }[] = [];
  let issued = 0,
    reminders = 0;
  const agreements = await list("agreements");
  const invoices = await list("invoices");
  for (const a of agreements.filter((r) => str(r, "Status") === "Active")) {
    try {
      const frequency = z.enum(frequencies).parse(str(a, "Billing Frequency"));
      const start = str(a, "Start Date"),
        next = str(a, "Next Invoice Date");
      if (!start || !next || next < start)
        throw Error("Check the agreement schedule.");
      for (const p of periods(
        next,
        frequency,
        day,
        Number(start.slice(-2)),
        str(a, "End Date"),
      )) {
        const key = process.env.SESSION_SECRET;
        if (!key || key.length < 32)
          throw Error("Configure the session secret.");
        const token = createHmac("sha256", key)
          .update("invoice:" + a.id + ":" + p.day)
          .digest("hex");
        await issueOnce({
          find: async () =>
            invoices.find(
              (r) =>
                linked(r, "Agreement", a.id) &&
                str(r, "Period Start") === p.day,
            ) || (await byToken("invoices", token)),
          create: async () => {
            const fields: Fields = {
              Agreement: [a.id],
              Client: arr(a, "Client"),
              Status: "Draft",
              "Public Token": token,
              "Period Start": p.day,
              "Period End": p.last,
              "Issue Date": day,
              "Due Date": addDays(day, b.terms),
              "Tax Rate": b.tax,
            };
            const r = await upsert("invoices", "Public Token", fields);
            invoices.push(r);
            return r;
          },
          complete: async (r) => {
            if (str(r, "Status") !== "Draft" || str(r, "Sent At")) return;
            if (!(await list("il")).some((l) => linked(l, "Invoice", r.id)))
              await put("il", {
                Invoice: [r.id],
                Description:
                  str(a, "Name") + " (" + p.day + " to " + p.last + ")",
                Quantity: 1,
                "Unit Price": num(a, "Price"),
              });
            await sendDoc("invoices", await get("invoices", r.id));
          },
          advance: async () => {
            await put("agreements", { "Next Invoice Date": p.next }, a.id);
          },
        });
        issued++;
      }
    } catch (e) {
      failures.push({
        id: a.id,
        reason: e instanceof Error ? e.message : "Agreement failed.",
      });
    }
  }
  const invoiceLines = await list("il");
  for (const r of await list("invoices")) {
    if (
      !["Sent", "Overdue"].includes(str(r, "Status")) ||
      !str(r, "Due Date") ||
      str(r, "Due Date") >= day ||
      rowFigures("invoices", r, invoiceLines).balance <= 0
    )
      continue;
    try {
      if (str(r, "Status") !== "Overdue")
        await put("invoices", { Status: "Overdue" }, r.id);
      if (reminderDue(str(r, "Last Reminder At"))) {
        await sendDoc("invoices", r, true);
        reminders++;
      }
    } catch {
      failures.push({ id: r.id, reason: "Reminder or status update failed." });
    }
  }
  return { issued, reminders, failures };
}
