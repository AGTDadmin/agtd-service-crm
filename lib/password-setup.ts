import "server-only";
import bcrypt from "bcryptjs";
import { exclusive, get, put, str, type Row } from "./db";
import {
  consumePasswordToken,
  lookupPasswordToken,
  passwordsReady,
} from "./password-tokens";
import { loginRoles } from "./schema";

export const invalidLinkCopy =
  "This password link is not valid. Ask your admin for a new link.";
export const passwordRuleCopy =
  "Use a password of at least 8 characters, and type it the same way twice.";
export const passwordLinkNeedCopy =
  "Add an email and a login role, and keep the person Active, before creating a password link.";

export function officeLoginRole(row: Row) {
  const role = str(row, "Login Role");
  return (loginRoles as readonly string[]).includes(role)
    ? (role as (typeof loginRoles)[number])
    : "";
}

export function canCreatePasswordLink(row: Row) {
  return (
    str(row, "Status") !== "Inactive" &&
    Boolean(str(row, "Email").trim()) &&
    Boolean(officeLoginRole(row))
  );
}

export async function inspectPasswordLink(token: string) {
  const found = await lookupPasswordToken(token);
  if (!found) return null;
  try {
    const employee = await get("employees", found.employeeId);
    if (!canCreatePasswordLink(employee)) return null;
    return {
      employeeId: employee.id,
      name: str(employee, "Name") || "there",
      email: str(employee, "Email"),
      role: officeLoginRole(employee),
    };
  } catch {
    return null;
  }
}

export async function completePasswordSetup(input: {
  token: string;
  password: string;
  confirm: string;
}) {
  if (!passwordsReady(input.password, input.confirm))
    return { ok: false as const, error: passwordRuleCopy, retry: true };
  return exclusive(async () => {
    const consumed = await consumePasswordToken(input.token);
    if (!consumed)
      return { ok: false as const, error: invalidLinkCopy, retry: false };
    let employee: Row;
    try {
      employee = await get("employees", consumed.employeeId);
    } catch {
      return { ok: false as const, error: invalidLinkCopy, retry: false };
    }
    const role = officeLoginRole(employee);
    if (!canCreatePasswordLink(employee) || !role)
      return { ok: false as const, error: invalidLinkCopy, retry: false };
    const passwordHash = await bcrypt.hash(input.password, 12);
    await put(
      "employees",
      { "Password Hash": passwordHash, "Login Enabled": true },
      employee.id,
    );
    return {
      ok: true as const,
      role,
      employeeId: employee.id,
      passwordHash,
    };
  });
}
