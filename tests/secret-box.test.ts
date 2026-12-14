import test from "node:test";
import assert from "node:assert/strict";
import { decryptSecret, encryptSecret, encryptionReady, missingKeyCopy } from "../lib/secret-box";

test("AES-256-GCM round trip refuses a missing key and hides the password", () => {
  const previous = process.env.EMAIL_ENCRYPTION_KEY;
  try {
    delete process.env.EMAIL_ENCRYPTION_KEY;
    assert.equal(encryptionReady(), false);
    assert.throws(() => encryptSecret("correct horse"), { message: missingKeyCopy });
    process.env.EMAIL_ENCRYPTION_KEY = "ab".repeat(32);
    assert.equal(encryptionReady(), true);
    const stored = encryptSecret("correct horse");
    assert.equal(stored.includes("correct horse"), false);
    assert.equal(decryptSecret(stored), "correct horse");
    process.env.EMAIL_ENCRYPTION_KEY = "cd".repeat(32);
    assert.throws(() => decryptSecret(stored));
  } finally {
    if (previous === undefined) delete process.env.EMAIL_ENCRYPTION_KEY;
    else process.env.EMAIL_ENCRYPTION_KEY = previous;
  }
});
