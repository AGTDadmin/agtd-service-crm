import { createHash, randomBytes, timingSafeEqual } from "node:crypto";
import { join } from "node:path";
import { dataDir, readJson, writeJson } from "./data-file";

export const passwordTokenTtlMs = 48 * 60 * 60 * 1000;
const keepMs = 7 * 24 * 60 * 60 * 1000;
const tokenPattern = /^[a-f0-9]{64}$/;

export type PasswordTokenRecord = {
  tokenHash: string;
  employeeId: string;
  createdAt: string;
  expiresAt: string;
  usedAt: string | null;
};

type Store = { tokens: PasswordTokenRecord[] };

let chain = Promise.resolve();

function locked<T>(fn: () => T): Promise<T> {
  const run = chain.then(fn, fn);
  chain = run.then(
    () => undefined,
    () => undefined,
  );
  return run;
}

function file() {
  return join(dataDir(), "password-tokens.json");
}

export function hashPasswordToken(token: string) {
  return createHash("sha256").update(token).digest("hex");
}

function isRecord(value: unknown): value is PasswordTokenRecord {
  if (!value || typeof value !== "object") return false;
  const row = value as PasswordTokenRecord;
  return (
    typeof row.tokenHash === "string" &&
    /^[a-f0-9]{64}$/.test(row.tokenHash) &&
    typeof row.employeeId === "string" &&
    typeof row.createdAt === "string" &&
    typeof row.expiresAt === "string" &&
    (row.usedAt === null || typeof row.usedAt === "string")
  );
}

function readStore(): Store {
  const parsed = readJson<unknown>(file());
  if (!parsed || typeof parsed !== "object") return { tokens: [] };
  const tokens = (parsed as Store).tokens;
  if (!Array.isArray(tokens)) return { tokens: [] };
  return { tokens: tokens.filter(isRecord) };
}

function writeStore(store: Store) {
  writeJson(file(), store);
}

function prune(tokens: PasswordTokenRecord[], now: number) {
  return tokens.filter((row) => {
    const stamp = Date.parse(row.usedAt || row.expiresAt);
    return Number.isFinite(stamp) && now - stamp < keepMs;
  });
}

function hashesMatch(left: string, right: string) {
  const a = Buffer.from(left, "hex");
  const b = Buffer.from(right, "hex");
  return a.length === b.length && a.length > 0 && timingSafeEqual(a, b);
}

function findRecord(tokens: PasswordTokenRecord[], token: string) {
  if (!tokenPattern.test(token)) return undefined;
  const wanted = hashPasswordToken(token);
  return tokens.find((row) => hashesMatch(row.tokenHash, wanted));
}

function usable(row: PasswordTokenRecord | undefined, now: number) {
  if (!row || row.usedAt) return false;
  const expires = Date.parse(row.expiresAt);
  return Number.isFinite(expires) && expires > now;
}

export function passwordsReady(password: string, confirm: string) {
  return (
    password.length >= 8 &&
    password.length <= 256 &&
    password === confirm
  );
}

export function listPasswordTokens() {
  return readStore().tokens;
}

export function issuePasswordToken(employeeId: string, now = Date.now()) {
  return locked(() => {
    const createdAt = new Date(now).toISOString();
    const expiresAt = new Date(now + passwordTokenTtlMs).toISOString();
    const token = randomBytes(32).toString("hex");
    const store = readStore();
    const tokens = prune(store.tokens, now).map((row) =>
      row.employeeId === employeeId && !row.usedAt
        ? { ...row, usedAt: createdAt }
        : row,
    );
    tokens.push({
      tokenHash: hashPasswordToken(token),
      employeeId,
      createdAt,
      expiresAt,
      usedAt: null,
    });
    writeStore({ tokens });
    return { token, expiresAt };
  });
}

export function lookupPasswordToken(token: string, now = Date.now()) {
  return locked(() => {
    const row = findRecord(readStore().tokens, token);
    return usable(row, now) ? row : undefined;
  });
}

export function consumePasswordToken(token: string, now = Date.now()) {
  return locked(() => {
    const store = readStore();
    const row = findRecord(store.tokens, token);
    if (!usable(row, now) || !row) return undefined;
    const usedAt = new Date(now).toISOString();
    writeStore({
      tokens: prune(
        store.tokens.map((item) =>
          item.tokenHash === row.tokenHash ? { ...item, usedAt } : item,
        ),
        now,
      ),
    });
    return { ...row, usedAt };
  });
}
