import test from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { claimSend, releaseSend, sendKey } from "../lib/send-ledger";

test("a recurring invoice send is claimed once per agreement and period", () => {
  process.env.DATA_DIR = mkdtempSync(join(tmpdir(), "crm-ledger-"));
  const agreement = "rec" + "a".repeat(14);
  const period = "2026-12-14";
  assert.equal(sendKey(agreement, period), agreement + ":" + period);
  assert.equal(claimSend(agreement, period), true);
  assert.equal(claimSend(agreement, period), false);
  assert.equal(claimSend(agreement, "2026-12-21"), true);
  releaseSend(agreement, period);
  assert.equal(claimSend(agreement, period), true);
});
