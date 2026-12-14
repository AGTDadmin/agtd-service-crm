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
import { emailHold, emailProvider, realEmail } from "./email";
import { mailboxStatus } from "./mailbox";
import { recurringMailAllowed } from "./mail-presets";
import { claimSend, releaseSend } from "./send-ledger";
import { invoiceLine } from "./visits";
import { createSquareLink, squareConfigured } from "./square";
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
  let current = r;
  if (
    kind === "invoices" &&
    squareConfigured() &&
    !str(current, "Pay Link") &&
    !reminder
  ) {
    const preview = await documentData(kind, current);
    const cents = Math.round(preview.totals.balance * 100);
    if (cents > 0) {
      const link = await createSquareLink({
        invoiceId: current.id,
        label: preview.label,
        amountCents: cents,
        redirectUrl: publicUrl(kind, current),
      });
      current = await put(
        "invoices",
        { "Pay Link": link.url, "Square Payment Link ID": link.id },
        current.id,
      );
    }
  }
  const stamp = new Date().toISOString();
  const hold = emailHold();
  if (hold) throw Error(hold);
  if (!realEmail()) {
    if (reminder) return;
    await put(kind, { "Sent At": stamp, Status: "Sent" }, current.id);
    return;
  }
  const d = await documentData(kind, current);
  const to = z.email().parse(str(d.client, "Email"));
  if (!d.lines.length) throw Error("Add a line before sending.");
  const subject =
    (reminder ? "Payment reminder: " : "") + d.label + " from " + d.b.name;
  const msg = {
    to,
    subject,
    text:
      "View your " +
      (kind === "quotes" ? "quote" : "invoice") +
      ": " +
      publicUrl(kind, current),
    attachment: {
      name: d.label.replace(/[^a-z0-9-]/gi, "_") + ".pdf",
      bytes: await pdf(d),
    },
  };
  const provider = emailProvider();
  provider.checkReady?.();
  // Reserve reminder before delivery. A lost acknowledgement must not trigger a duplicate reminder.
  if (reminder) await put(kind, { "Last Reminder At": stamp }, current.id);
  await provider.send(msg);
  if (!reminder) await put(kind, { "Sent At": stamp, Status: "Sent" }, current.id);
}
export async function cron() {
  const day = today(),
    b = await brand();
  const failures: { id: string; reason: string }[] = [];
  let issued = 0,
    reminders = 0;
  let live = false;
  let autoSend = false;
  let mailState = "off";
  try {
    const status = mailboxStatus();
    mailState = status.state;
    live = realEmail();
    autoSend = recurringMailAllowed(status);
  } catch (error) {
    return {
      issued,
      reminders,
      failures: [
        {
          id: "email",
          reason: error instanceof Error ? error.message : "Email is not configured.",
        },
      ],
      email: "not-configured",
    };
  }
  if (mailState === "reauth")
    console.info(
      "[invoices] Microsoft sign-in expired. Recurring invoices were left as drafts. Sign in with Microsoft again.",
    );
  else if (mailState === "locked")
    console.info(
      "[invoices] The saved mailbox could not be unlocked. Recurring invoices were left as drafts and reminders were not sent.",
    );
  else if (!live)
    console.info(
      "[invoices] Real email is not configured. Recurring invoices were left as drafts and reminders were not sent.",
    );
  else if (!autoSend)
    console.info(
      "[invoices] Recurring invoices were left as drafts. Turn on Automatically email recurring invoices after email is connected.",
    );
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
            if (!(await list("il")).some((l) => linked(l, "Invoice", r.id))) {
              const mode = str(a, "Pricing Mode");
              const cancelled =
                mode === "Per visit"
                  ? (await list("shifts"))
                      .filter(
                        (shift) =>
                          linked(shift, "Agreement", a.id) &&
                          str(shift, "Status") === "Cancelled",
                      )
                      .map((shift) => str(shift, "Date"))
                  : [];
              const line = invoiceLine({
                mode,
                name: str(a, "Name"),
                price: num(a, "Price"),
                periodStart: p.day,
                periodEnd: p.last,
                serviceDays: arr(a, "Service Days"),
                cancelledDates: cancelled,
              });
              await put("il", {
                Invoice: [r.id],
                Description: line.description,
                Quantity: line.quantity,
                "Unit Price": line.unitPrice,
              });
            }
            if (!autoSend) return;
            const period = str(r, "Period Start");
            // Claim agreement + period before delivery so a retry cannot send a second copy.
            if (!claimSend(a.id, period)) {
              if (!str(r, "Sent At"))
                await put(
                  "invoices",
                  { "Sent At": new Date().toISOString(), Status: "Sent" },
                  r.id,
                );
              return;
            }
            try {
              await sendDoc("invoices", await get("invoices", r.id));
            } catch (error) {
              releaseSend(a.id, period);
              throw error;
            }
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
      !["Sent", "Overdue", "Partially Paid"].includes(str(r, "Status")) ||
      !str(r, "Due Date") ||
      str(r, "Due Date") >= day ||
      rowFigures("invoices", r, invoiceLines).balance <= 0
    )
      continue;
    try {
      if (str(r, "Status") === "Sent" && num(r, "Amount Paid") <= 0)
        await put("invoices", { Status: "Overdue" }, r.id);
      if (live && !emailHold() && reminderDue(str(r, "Last Reminder At"))) {
        await sendDoc("invoices", r, true);
        reminders++;
      }
    } catch {
      failures.push({ id: r.id, reason: "Reminder or status update failed." });
    }
  }
  return { issued, reminders, failures, email: live ? "live" : "not-configured" };
}
