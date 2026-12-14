import { createCipheriv, createDecipheriv, randomBytes } from "node:crypto";

export const missingKeyCopy =
  "Email was not saved. Add EMAIL_ENCRYPTION_KEY on the server, then try again.";

export function encryptionReady() {
  return /^[0-9a-fA-F]{64}$/.test(process.env.EMAIL_ENCRYPTION_KEY || "");
}

function keyBytes() {
  if (!encryptionReady()) throw Error(missingKeyCopy);
  return Buffer.from(process.env.EMAIL_ENCRYPTION_KEY || "", "hex");
}

export function encryptSecret(plain: string) {
  const iv = randomBytes(12);
  const cipher = createCipheriv("aes-256-gcm", keyBytes(), iv);
  const data = Buffer.concat([cipher.update(plain, "utf8"), cipher.final()]);
  const tag = cipher.getAuthTag();
  return Buffer.concat([iv, tag, data]).toString("base64");
}

export function decryptSecret(payload: string) {
  const buf = Buffer.from(payload, "base64");
  if (buf.length < 29) throw Error("Saved mailbox could not be read.");
  const iv = buf.subarray(0, 12);
  const tag = buf.subarray(12, 28);
  const data = buf.subarray(28);
  const decipher = createDecipheriv("aes-256-gcm", keyBytes(), iv);
  decipher.setAuthTag(tag);
  return Buffer.concat([decipher.update(data), decipher.final()]).toString("utf8");
}
