import test from "node:test";
import assert from "node:assert/strict";
import { mailPresets, resolveOutgoing } from "../lib/mail-presets";
import { formatFrom, plainMailError, transportOptions } from "../lib/smtp";
import { smtpAuthHint } from "../lib/mail-copy";

test("GoDaddy presets and mail errors stay free of the password", () => {
  const m365 = resolveOutgoing({
    preset: "m365",
    smtpHost: "ignored.example",
    smtpPort: "25",
    security: "none",
  });
  assert.equal(m365.ok, true);
  if (!m365.ok) return;
  assert.equal(m365.smtpHost, mailPresets.m365.smtpHost);
  assert.equal(m365.smtpPort, 587);
  assert.equal(m365.security, "starttls");
  const options = transportOptions({
    host: m365.smtpHost,
    port: m365.smtpPort,
    security: m365.security,
    user: "office@example.com",
    pass: "s3cret-value",
  });
  assert.equal(options.secure, false);
  assert.equal(options.requireTLS, true);
  const workspace = transportOptions({
    host: mailPresets.workspace.smtpHost,
    port: mailPresets.workspace.smtpPort,
    security: "ssl",
    user: "office@example.com",
    pass: "s3cret-value",
  });
  assert.equal(workspace.secure, true);
  assert.equal(workspace.port, 465);
  assert.equal(formatFrom("Magouirk's\nCleaning", "office@example.com"), '"Magouirk\'sCleaning" <office@example.com>');
  const failure = plainMailError(Error("535 auth failed for s3cret-value"), {
    password: "s3cret-value",
    preset: "m365",
    host: "smtp.office365.com",
  });
  assert.equal(failure.includes("s3cret-value"), false);
  assert.match(failure, /rejected that email address or password/);
  assert.match(failure, new RegExp(smtpAuthHint.slice(0, 24)));
  const custom = resolveOutgoing({
    preset: "custom",
    smtpHost: "mail.example.com",
    smtpPort: "2525",
    security: "starttls",
  });
  assert.equal(custom.ok && custom.smtpPort, 2525);
});
