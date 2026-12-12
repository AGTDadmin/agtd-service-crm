import "server-only";
import { arr, list, num, str, type Row } from "./db";
import type { PayEmployee, PayEntry, PayShift } from "./payroll";

export async function loadStaff() {
  const [employees, entries, shifts, clients] = await Promise.all([
    list("employees"),
    list("entries"),
    list("shifts"),
    list("clients"),
  ]);
  return { employees, entries, shifts, clients };
}

export function rowEmployee(r: Row): PayEmployee {
  return {
    id: r.id,
    name: str(r, "Name"),
    payType: str(r, "Pay Type"),
    payRate: num(r, "Pay Rate"),
    active: str(r, "Status") === "Active",
  };
}

export function rowEntry(r: Row): PayEntry {
  return {
    id: r.id,
    employeeIds: arr(r, "Employee"),
    date: str(r, "Date"),
    hours: num(r, "Hours"),
    clockIn: str(r, "Clock In"),
    clockOut: str(r, "Clock Out"),
    snapshot: num(r, "Pay Rate Snapshot"),
    approved: r.fields.Approved === true,
    notes: str(r, "Notes"),
    clientId: arr(r, "Client")[0] ?? "",
  };
}

export function rowShift(r: Row): PayShift {
  return {
    id: r.id,
    employeeIds: arr(r, "Employee"),
    date: str(r, "Date"),
    status: str(r, "Status"),
    notes: str(r, "Notes"),
    clientId: arr(r, "Client")[0] ?? "",
    originalEmployeeId: arr(r, "Original Employee")[0] ?? "",
  };
}

export function clientLabel(clients: Row[], id: string) {
  const client = clients.find((row) => row.id === id);
  return client ? str(client, "Name") : "";
}
