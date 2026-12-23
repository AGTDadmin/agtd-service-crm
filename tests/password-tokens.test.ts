import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, readFileSync, statSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import {
  consumePasswordToken,
  hashPasswordToken,
  issuePasswordToken,
  listPasswordTokens,
  lookupPasswordToken,
  passwordTokenTtlMs,
  passwordsReady,
} from "../lib/password-tokens";

function withDataDir() {
  const previous = process.env.DATA_DIR;
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "crm-password-"));
  return () => {
    if (previous === undefined) delete process.env.DATA_DIR;
    else process.env.DATA_DIR = previous;
  };
}

test("password tokens persist only a hash, expire, and work once", async () => {
  const restore = withDataDir();
  try {
    const employeeId = "rec00000000000001";
    const issued = await issuePasswordToken(employeeId, 1_700_000_000_000);
    assert.match(issued.token, /^[a-f0-9]{64}$/);
    const raw = readFileSync(join(process.env.DATA_DIR!, "password-tokens.json"), "utf8");
    assert.equal(raw.includes(issued.token), false);
    assert.equal(raw.includes(hashPasswordToken(issued.token)), true);
    const mode = statSync(join(process.env.DATA_DIR!, "password-tokens.json")).mode & 0o777;
    assert.equal(mode, 0o600);
    const stored = listPasswordTokens();
    assert.equal(stored.length, 1);
    assert.equal(stored[0].employeeId, employeeId);
    assert.equal(stored[0].usedAt, null);
    assert.equal(stored[0].tokenHash, hashPasswordToken(issued.token));
    assert.equal(
      Date.parse(stored[0].expiresAt) - Date.parse(stored[0].createdAt),
      passwordTokenTtlMs,
    );
    const found = await lookupPasswordToken(issued.token, 1_700_000_000_000);
    assert.equal(found?.employeeId, employeeId);
    assert.equal(await lookupPasswordToken("ab".repeat(32), 1_700_000_000_000), undefined);
    assert.equal(await lookupPasswordToken("short", 1_700_000_000_000), undefined);
    const consumed = await consumePasswordToken(issued.token, 1_700_000_000_000);
    assert.equal(consumed?.employeeId, employeeId);
    assert.equal(await lookupPasswordToken(issued.token, 1_700_000_000_000), undefined);
    assert.equal(await consumePasswordToken(issued.token, 1_700_000_000_000), undefined);
    const later = await issuePasswordToken(employeeId, 1_700_000_000_000);
    assert.equal(
      await lookupPasswordToken(later.token, 1_700_000_000_000 + passwordTokenTtlMs),
      undefined,
    );
    assert.equal(
      await consumePasswordToken(later.token, 1_700_000_000_000 + passwordTokenTtlMs),
      undefined,
    );
  } finally {
    restore();
  }
});

test("issuing a new password token revokes the previous unused token", async () => {
  const restore = withDataDir();
  try {
    const employeeId = "rec00000000000002";
    const first = await issuePasswordToken(employeeId);
    const second = await issuePasswordToken(employeeId);
    assert.notEqual(first.token, second.token);
    assert.equal(await lookupPasswordToken(first.token), undefined);
    assert.equal((await lookupPasswordToken(second.token))?.employeeId, employeeId);
    const rows = listPasswordTokens().filter((row) => row.employeeId === employeeId);
    assert.equal(rows.length, 2);
    assert.equal(rows.filter((row) => !row.usedAt).length, 1);
    assert.equal(JSON.stringify(rows).includes(first.token), false);
    assert.equal(JSON.stringify(rows).includes(second.token), false);
  } finally {
    restore();
  }
});

test("password confirmation requires 8 to 256 matching characters", () => {
  assert.equal(passwordsReady("short", "short"), false);
  assert.equal(passwordsReady("longenough", "different1"), false);
  assert.equal(passwordsReady("a".repeat(257), "a".repeat(257)), false);
  assert.equal(passwordsReady("longenough", "longenough"), true);
});
