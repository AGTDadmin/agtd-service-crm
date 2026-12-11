import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
const cookie = "crm_session";
const windowMs = 600000;
const attemptLimit = 10;
const buckets = new Map<string, { start: number; count: number }>();
export const randomToken = () => randomBytes(32).toString("hex");
export function equal(a: string, b: string) {
  const digest = (value: string) => createHash("sha256").update(value).digest();
  return timingSafeEqual(digest(a), digest(b));
}
function sessionOptions(maxAge: number) {
  return {
    httpOnly: true,
    secure: process.env.NODE_ENV === "production",
    sameSite: "lax" as const,
    path: "/",
    maxAge,
  };
}
function blocked(key: string) {
  const bucket = buckets.get(key);
  return !!bucket && Date.now() - bucket.start <= windowMs && bucket.count >= attemptLimit;
}
function fail(key: string) {
  const now = Date.now();
  const bucket = buckets.get(key);
  if (!bucket || now - bucket.start > windowMs)
    buckets.set(key, { start: now, count: 1 });
  else bucket.count += 1;
  if (buckets.size > 500)
    for (const [name, value] of buckets)
      if (now - value.start > windowMs) buckets.delete(name);
}
async function clientIp() {
  const requestHeaders = await headers();
  const forwarded = requestHeaders.get("x-forwarded-for") ?? "";
  const last = forwarded
    .split(",")
    .map((part) => part.trim())
    .filter(Boolean)
    .at(-1);
  return (last || requestHeaders.get("x-real-ip") || "local").slice(0, 100);
}
function sign(payload: string) {
  const key = process.env.SESSION_SECRET;
  if (!key || key.length < 32)
    throw Error("Configure a strong session secret.");
  return createHmac("sha256", key)
    .update(
      [
        payload,
        process.env.ADMIN_EMAIL,
        process.env.ADMIN_PASSWORD_HASH,
        process.env.APP_URL,
      ].join("|"),
    )
    .digest("hex");
}
export async function authenticated() {
  const value = (await cookies()).get(cookie)?.value;
  if (!value) return false;
  const parts = value.split(".");
  if (parts.length !== 3) return false;
  const [expiry, nonce, mac] = parts;
  if (!(Number(expiry) > Date.now() && nonce && mac)) return false;
  try {
    return equal(mac, sign(expiry + "." + nonce));
  } catch {
    return false;
  }
}
export async function requireAdmin() {
  if (!(await authenticated())) redirect("/login");
}
export async function login(email: string, password: string) {
  const keys = [
    "ip:" + (await clientIp()),
    "email:" + email.toLowerCase().slice(0, 200),
  ];
  if (keys.some(blocked)) return false;
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (!hash || !process.env.ADMIN_EMAIL || password.length === 0 || password.length > 256) {
    keys.forEach(fail);
    return false;
  }
  const ok =
    (await bcrypt.compare(password, hash)) &&
    email.toLowerCase() === process.env.ADMIN_EMAIL.toLowerCase();
  if (!ok) {
    keys.forEach(fail);
    return false;
  }
  const payload = Date.now() + 8 * 3600000 + "." + randomToken();
  (await cookies()).set(cookie, payload + "." + sign(payload), sessionOptions(8 * 3600));
  return true;
}
export async function logout() {
  (await cookies()).set(cookie, "", sessionOptions(0));
}
