import "server-only";
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import { cookies, headers } from "next/headers";
import { redirect } from "next/navigation";
import bcrypt from "bcryptjs";
import { flag, get, idPattern, list, str } from "./db";
import { formatPhone } from "./format";
import type { loginRoles } from "./schema";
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
export type Role = (typeof loginRoles)[number];
export type OfficeSession = {
  role: Role;
  employeeId: string;
  kind: "owner" | "office" | "crew";
};
function sign(payload: string, binding: string) {
  const key = process.env.SESSION_SECRET;
  if (!key || key.length < 32) throw Error("Configure a strong session secret.");
  return createHmac("sha256", key)
    .update([payload, binding, process.env.APP_URL || ""].join("|"))
    .digest("hex");
}
function ownerBinding() {
  return (process.env.ADMIN_EMAIL || "") + "|" + (process.env.ADMIN_PASSWORD_HASH || "");
}
async function setSession(input: OfficeSession & { binding: string }) {
  const exp = Date.now() + 8 * 3600000;
  const nonce = randomToken();
  const employeeId = input.employeeId || "-";
  const payload = [exp, input.role, employeeId, input.kind, nonce].join("|");
  (await cookies()).set(
    cookie,
    "2|" + payload + "|" + sign(payload, input.binding),
    sessionOptions(8 * 3600),
  );
}
export async function session(): Promise<OfficeSession | null> {
  const value = (await cookies()).get(cookie)?.value;
  if (!value) return null;
  const parts = value.split("|");
  if (parts[0] !== "2" || parts.length !== 7) return null;
  const [, exp, role, employeeId, kind, nonce, mac] = parts;
  if (!(Number(exp) > Date.now() && nonce && mac)) return null;
  if (role !== "Admin" && role !== "Manager" && role !== "Crew") return null;
  if (kind !== "owner" && kind !== "office" && kind !== "crew") return null;
  const payload = [exp, role, employeeId, kind, nonce].join("|");
  try {
    if (kind === "owner") {
      if (!equal(mac, sign(payload, ownerBinding()))) return null;
      return { role: "Admin", employeeId: "", kind: "owner" };
    }
    if (!idPattern.test(employeeId)) return null;
    const employee = await get("employees", employeeId);
    const binding =
      kind === "crew" ? str(employee, "PIN Hash") : str(employee, "Password Hash");
    if (!binding || !equal(mac, sign(payload, binding))) return null;
    if (kind === "office" && !flag(employee, "Login Enabled")) return null;
    if (str(employee, "Status") === "Inactive") return null;
    return { role, employeeId, kind };
  } catch {
    return null;
  }
}
export async function authenticated() {
  const current = await session();
  return !!current && current.kind !== "crew" && current.role !== "Crew";
}
export async function requireOffice() {
  const current = await session();
  if (!current || current.kind === "crew" || current.role === "Crew") {
    if (current?.kind === "crew" || current?.role === "Crew") redirect("/crew");
    redirect("/login");
  }
  return current;
}
export async function requireAdmin() {
  const current = await requireOffice();
  if (current.role !== "Admin") redirect("/admin");
  return current;
}
export async function requireCrew() {
  const current = await session();
  if (!current || current.kind !== "crew") redirect("/crew");
  return current;
}
export async function login(email: string, password: string) {
  const keys = [
    "ip:" + (await clientIp()),
    "email:" + email.toLowerCase().slice(0, 200),
  ];
  if (keys.some(blocked)) return false;
  const hash = process.env.ADMIN_PASSWORD_HASH;
  if (!process.env.ADMIN_EMAIL || password.length === 0 || password.length > 256) {
    keys.forEach(fail);
    return false;
  }
  if (email.toLowerCase() === process.env.ADMIN_EMAIL.toLowerCase()) {
    const ok = !!hash && (await bcrypt.compare(password, hash));
    if (!ok) {
      keys.forEach(fail);
      return false;
    }
    await setSession({
      role: "Admin",
      employeeId: "",
      kind: "owner",
      binding: ownerBinding(),
    });
    return "admin" as const;
  }
  const people = await list("employees");
  const person = people.find(
    (row) =>
      str(row, "Email").toLowerCase() === email.toLowerCase() &&
      flag(row, "Login Enabled") &&
      str(row, "Password Hash") &&
      str(row, "Status") !== "Inactive",
  );
  const role = str(person || { id: "", fields: {} }, "Login Role");
  const ok =
    !!person &&
    (role === "Admin" || role === "Manager" || role === "Crew") &&
    (await bcrypt.compare(password, str(person, "Password Hash")));
  if (!ok || !person) {
    keys.forEach(fail);
    return false;
  }
  await setSession({
    role,
    employeeId: person.id,
    kind: "office",
    binding: str(person, "Password Hash"),
  });
  return role === "Crew" ? ("crew" as const) : ("admin" as const);
}
export async function loginCrew(phone: string, pin: string) {
  const keys = ["ip:" + (await clientIp()), "phone:" + phone];
  if (keys.some(blocked)) return false;
  if (!/^\d{4,6}$/.test(pin)) {
    keys.forEach(fail);
    return false;
  }
  const wanted = formatPhone(phone);
  const people = (await list("employees")).filter(
    (row) =>
      formatPhone(str(row, "Phone")) === wanted &&
      str(row, "PIN Hash") &&
      str(row, "Status") !== "Inactive",
  );
  let match: (typeof people)[number] | undefined;
  for (const person of people) {
    if (await bcrypt.compare(pin, str(person, "PIN Hash"))) {
      match = person;
      break;
    }
  }
  if (!match) {
    keys.forEach(fail);
    return false;
  }
  await setSession({
    role: "Crew",
    employeeId: match.id,
    kind: "crew",
    binding: str(match, "PIN Hash"),
  });
  return true;
}
export async function logout() {
  (await cookies()).set(cookie, "", sessionOptions(0));
}
export async function setPasswordBlocked() {
  return blocked("set-password:" + (await clientIp()));
}
export async function noteSetPasswordFailure() {
  fail("set-password:" + (await clientIp()));
}
export async function startOfficeSession(
  role: Role,
  employeeId: string,
  passwordHash: string,
) {
  await setSession({
    role,
    employeeId,
    kind: "office",
    binding: passwordHash,
  });
}
