import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { cron } from "../../lib/billing";
import { exclusive, type Row } from "../../lib/db";
import { today, addDays } from "../../lib/schedule";
// REST-shaped in-memory fixture. The production adapter, scheduler, PDFs and console sender run unchanged.
test("two overlapping runs issue one draft invoice when email is not configured; stale dates recover", async () => {
  const day = today(),
    weekAgo = addDays(day, -7);
  const id = (n: number) => "rec" + String(n).padStart(14, "0");
  const row = (n: number, fields: Row["fields"]): Row => ({
    id: id(n),
    fields,
  });
  const db: Record<string, Row[]> = {
    Settings: [
      row(1, {
        "Business Name": "Fixture Services",
        "Default Payment Terms Days": 14,
      }),
    ],
    Clients: [row(2, { Name: "Fixture customer", Email: "qa@example.com" })],
    "Service Agreements": [
      row(3, {
        Name: "Weekly cleaning",
        Client: [id(2)],
        Price: 99.95,
        Status: "Active",
        "Billing Frequency": "Weekly",
        "Start Date": day,
        "Next Invoice Date": day,
      }),
    ],
    Invoices: [
      row(4, {
        Client: [id(2)],
        Label: "INV-1",
        Status: "Sent",
        "Due Date": weekAgo,
        Balance: 10,
        Total: 10,
        "Public Token": "b".repeat(64),
      }),
    ],
    "Invoice Lines": [
      row(5, {
        Invoice: [id(4)],
        Description: "Earlier work",
        Quantity: 1,
        "Unit Price": 10,
        "Line Total": 10,
      }),
    ],
  };
  Object.assign(process.env, {
    AIRTABLE_BASE_ID: "local",
    AIRTABLE_TOKEN: "fake",
    APP_URL: "https://example.test",
    SESSION_SECRET: "x".repeat(48),
    EMAIL_PROVIDER: "console",
    BRAND_LOGO_PATH: "",
    DATA_DIR: mkdtempSync(join(tmpdir(), "crm-billing-")),
  });
  const original = global.fetch;
  let seq = 10,
    failAdvance = true;
  const messages: string[] = [];
  const log = console.info;
  console.info = (...a) => messages.push(JSON.stringify(a));
  global.fetch = async (input, init) => {
    const u = new URL(String(input));
    assert.equal(u.hostname, "api.airtable.com");
    const [, , , encoded, recordId] = u.pathname.split("/");
    const table = decodeURIComponent(encoded);
    const rows = db[table];
    assert.ok(rows, table);
    const payload = init?.body ? JSON.parse(String(init.body)) : {};
    let record = rows.find((r) => r.id === recordId);
    if (init?.method === "GET") {
      if (recordId) return Response.json(record);
      const filter = u.searchParams.get("filterByFormula");
      return Response.json({
        records: filter
          ? rows.filter((r) =>
              filter.includes(String(r.fields["Public Token"])),
            )
          : rows,
      });
    }
    if (init?.method === "PATCH" && record) {
      if (table === "Service Agreements" && failAdvance) {
        failAdvance = false;
        return new Response(null, { status: 503 });
      }
      Object.assign(record.fields, payload.fields);
      return Response.json(record);
    }
    if (init?.method === "POST" || payload.performUpsert) {
      const fields = payload.fields || payload.records[0].fields;
      record = rows.find(
        (r) =>
          payload.performUpsert &&
          r.fields["Public Token"] === fields["Public Token"],
      );
      if (!record) {
        record = row(++seq, fields);
        rows.push(record);
      }
      if (table === "Invoices")
        Object.assign(record.fields, {
          Label: "INV-2",
          Total: 99.95,
          Balance: 99.95,
        });
      if (table === "Invoice Lines") record.fields["Line Total"] = 99.95;
      return Response.json(
        payload.performUpsert ? { records: [record] } : record,
      );
    }
    throw Error("Unexpected request");
  };
  try {
    const [first, second] = await Promise.all([
      exclusive(cron),
      exclusive(cron),
    ]);
    assert.equal(first.failures.length, 1);
    assert.equal(second.failures.length, 0);
    assert.equal(db.Invoices.length, 2);
    assert.equal(db["Invoice Lines"].length, 2);
    assert.equal(db.Invoices[1].fields["Due Date"], addDays(day, 14));
    assert.equal(
      db["Service Agreements"][0].fields["Next Invoice Date"],
      addDays(day, 7),
    );
    assert.equal(db.Invoices[0].fields.Status, "Overdue");
    assert.equal(db.Invoices[0].fields["Last Reminder At"], undefined);
    assert.equal(db.Invoices[1].fields.Status, "Draft");
    assert.equal(db.Invoices[1].fields["Sent At"], undefined);
    assert.equal(messages.length, 2);
    assert.match(messages[0], /not configured/i);
    assert.equal(
      messages.some((m) => m.includes("b".repeat(64))),
      false,
    );
  } finally {
    global.fetch = original;
    console.info = log;
  }
});
