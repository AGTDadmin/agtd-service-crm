import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import bcrypt from "bcryptjs";
import { completePasswordSetup, inspectPasswordLink } from "../../lib/password-setup";
import { issuePasswordToken, lookupPasswordToken } from "../../lib/password-tokens";
import type { Row } from "../../lib/db";

test("a valid password link sets Password Hash and Login Enabled, then cannot be reused", async () => {
  const id = (n: number) => "rec" + String(n).padStart(14, "0");
  const employee: Row = {
    id: id(1),
    fields: {
      Name: "Ada Lovelace",
      Email: "ada@example.com",
      Status: "Active",
      "Login Role": "Manager",
      "Login Enabled": false,
    },
  };
  Object.assign(process.env, {
    AIRTABLE_BASE_ID: "local",
    AIRTABLE_TOKEN: "fake",
    DATA_DIR: mkdtempSync(join(tmpdir(), "crm-password-setup-")),
  });
  const original = global.fetch;
  global.fetch = async (input, init) => {
    const u = new URL(String(input));
    assert.equal(u.hostname, "api.airtable.com");
    const [, , , encoded, recordId] = u.pathname.split("/");
    assert.equal(decodeURIComponent(encoded), "Employees");
    if (init?.method === "GET" && recordId === employee.id) return Response.json(employee);
    if (init?.method === "PATCH" && recordId === employee.id) {
      const payload = JSON.parse(String(init.body)) as { fields: Row["fields"] };
      Object.assign(employee.fields, payload.fields);
      return Response.json(employee);
    }
    throw Error("Unexpected request");
  };
  try {
    const issued = await issuePasswordToken(employee.id);
    const inspected = await inspectPasswordLink(issued.token);
    assert.equal(inspected?.email, "ada@example.com");
    assert.equal(inspected?.name, "Ada Lovelace");
    const mismatch = await completePasswordSetup({
      token: issued.token,
      password: "longenough",
      confirm: "different1",
    });
    assert.equal(mismatch.ok, false);
    assert.equal((await lookupPasswordToken(issued.token))?.employeeId, employee.id);
    const saved = await completePasswordSetup({
      token: issued.token,
      password: "longenough",
      confirm: "longenough",
    });
    assert.equal(saved.ok, true);
    if (!saved.ok) throw Error("expected success");
    assert.equal(saved.role, "Manager");
    assert.equal(employee.fields["Login Enabled"], true);
    const hash = String(employee.fields["Password Hash"] || "");
    assert.match(hash, /^\$2[aby]\$12\$/);
    assert.equal(await bcrypt.compare("longenough", hash), true);
    assert.equal(hash.includes("longenough"), false);
    const stored = readFileSync(join(process.env.DATA_DIR!, "password-tokens.json"), "utf8");
    assert.equal(stored.includes(issued.token), false);
    assert.equal(stored.includes("longenough"), false);
    const reused = await completePasswordSetup({
      token: issued.token,
      password: "anotherone",
      confirm: "anotherone",
    });
    assert.equal(reused.ok, false);
    employee.fields.Status = "Inactive";
    const next = await issuePasswordToken(employee.id);
    assert.equal(await inspectPasswordLink(next.token), null);
    const blocked = await completePasswordSetup({
      token: next.token,
      password: "longenough",
      confirm: "longenough",
    });
    assert.equal(blocked.ok, false);
    assert.equal(await bcrypt.compare("longenough", String(employee.fields["Password Hash"])), true);
  } finally {
    global.fetch = original;
  }
});
