import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { crewHelp, helpGuide } from "../lib/help-guide";
import * as mailCopy from "../lib/mail-copy";

function texts() {
  return [
    ...helpGuide.flatMap((section) => [
      section.title,
      ...section.blocks.flatMap((block) => (block.type === "p" ? [block.text] : block.items)),
    ]),
    ...crewHelp,
    ...Object.values(mailCopy),
  ];
}

test("help copy uses real controls and no em dashes or parenthesized phone numbers", () => {
  const copy = texts().join("\n");
  assert.equal(copy.includes("\u2014"), false);
  assert.equal(copy.includes("\u2013"), false);
  assert.equal(/\(\d{3}\)\s*\d{3}/.test(copy), false);
  assert.match(copy, /334-246-1179/);
  for (const label of [
    "Save client",
    "Access notes",
    "Save draft",
    "Send quote",
    "Email not connected: Mark as sent",
    "Convert to service agreement",
    "Create agreement",
    "Void quote",
    "Flat per period",
    "Per visit",
    "Save agreement",
    "Record payment",
    "Partially Paid",
    "Generate week from agreements",
    "Mark cleaner out for this shift",
    "Covering cleaner",
    "Clock in",
    "Approve all hours",
    "Download payroll CSV",
    "Test & save",
    "Sign in with Microsoft",
    "Automatically email recurring invoices",
    "Office login",
    "Login role",
    "Crew PIN",
    "Create password link",
    "Save password",
  ]) {
    assert.match(copy, new RegExp(label.replace(/[.*+?^${}()|[\]\\]/g, "\\$&")));
  }
  const compose = readFileSync("docker-compose.yml", "utf8");
  assert.match(compose, /path: \.env\.runtime/);
  assert.match(compose, /format: raw/);
  assert.equal(compose.includes("path: .env\n"), false);
  assert.match(compose, /crm-data:\/app\/data/);
  const envExample = readFileSync(".env.example", "utf8");
  assert.match(envExample, /^HOST_PORT=/m);
  assert.equal(/^ADMIN_PASSWORD_HASH=/m.test(envExample), false);
  assert.equal(/^EMAIL_ENCRYPTION_KEY=/m.test(envExample), false);
  const runtime = readFileSync(".env.runtime.example", "utf8");
  assert.match(runtime, /^EMAIL_ENCRYPTION_KEY=/m);
  assert.match(runtime, /^ADMIN_PASSWORD_HASH=/m);
  assert.equal(/^HOST_PORT=/m.test(runtime), false);
  assert.match(readFileSync("Dockerfile", "utf8"), /mkdir -p \/app\/data/);
});
