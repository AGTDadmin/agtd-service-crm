import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { realEmail } from "../../lib/email";
import { saveQuestion, listQuestions } from "../../lib/help-store";
import { recurringMailAllowed } from "../../lib/mail-presets";
import {
  clearMailbox,
  mailboxStatus,
  markMicrosoftReauth,
  saveConnected,
  saveMicrosoft,
  setAutoInvoice,
} from "../../lib/mailbox";

test("a connected mailbox overrides console email and does not store the password in clear text", () => {
  const previous = {
    DATA_DIR: process.env.DATA_DIR,
    EMAIL_ENCRYPTION_KEY: process.env.EMAIL_ENCRYPTION_KEY,
    EMAIL_PROVIDER: process.env.EMAIL_PROVIDER,
  };
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "crm-mail-"));
  process.env.EMAIL_ENCRYPTION_KEY = "ab".repeat(32);
  process.env.EMAIL_PROVIDER = "console";
  const password = "mailbox-secret-value";
  try {
    assert.equal(realEmail(), false);
    saveConnected({
      preset: "workspace",
      fromName: "Magouirk's Cleaning",
      email: "office@example.com",
      password,
      smtpHost: "smtpout.secureserver.net",
      smtpPort: 465,
      security: "ssl",
    });
    const status = mailboxStatus();
    assert.equal(status.state, "connected");
    assert.equal(status.email, "office@example.com");
    assert.equal(status.autoInvoice, false);
    assert.equal(recurringMailAllowed(status), false);
    assert.equal(JSON.stringify(status).includes(password), false);
    const raw = readFileSync(join(process.env.DATA_DIR, "email-settings.json"), "utf8");
    assert.equal(raw.includes(password), false);
    assert.equal(realEmail(), true);
    setAutoInvoice(true);
    assert.equal(recurringMailAllowed(mailboxStatus()), true);
    clearMailbox();
    assert.equal(mailboxStatus().state, "off");
    assert.equal(mailboxStatus().autoInvoice, true);
    assert.equal(realEmail(), false);
    saveQuestion({ name: "Ada", message: "Where is payroll?", topic: "Payroll" });
    const [saved] = listQuestions();
    assert.equal(saved.name, "Ada");
    assert.equal(saved.topic, "Payroll");
    assert.equal(JSON.stringify(saved).includes(password), false);
    const refresh = "refresh-token-secret";
    const access = "access-token-secret";
    saveMicrosoft({
      email: "info@cleaninglagrange.com",
      fromName: "Magouirk's Cleaning",
      refreshToken: refresh,
      accessToken: access,
      expiresIn: 3600,
    });
    const microsoft = mailboxStatus();
    assert.equal(microsoft.method, "microsoft");
    assert.equal(microsoft.state, "connected");
    assert.equal(microsoft.email, "info@cleaninglagrange.com");
    assert.equal(JSON.stringify(microsoft).includes(refresh), false);
    const stored = readFileSync(join(process.env.DATA_DIR, "email-settings.json"), "utf8");
    assert.equal(stored.includes(refresh), false);
    assert.equal(stored.includes(access), false);
    assert.equal(stored.includes(password), false);
    markMicrosoftReauth();
    assert.equal(mailboxStatus().state, "reauth");
    assert.equal(realEmail(), false);
    assert.equal(recurringMailAllowed(mailboxStatus()), false);
  } finally {
    for (const [key, value] of Object.entries(previous)) {
      if (value === undefined) delete process.env[key];
      else process.env[key] = value;
    }
  }
});
