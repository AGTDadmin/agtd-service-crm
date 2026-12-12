import { encodeFields } from "./fields";
import { formatPhone } from "./format";
import { outNote } from "./payroll";
import {
  employeeStates,
  payTypes,
  shiftStates,
  type Field,
} from "./schema";

type Fields = Partial<Record<Field, unknown>>;

// PIN Hash is the later phone-PIN secret. Leave it untouched.
// Time Entries and Shifts on an employee are inverse links. Write them from the other table.
export function employeeFields(input: {
  name: string;
  email: string;
  phone: string;
  status: (typeof employeeStates)[number];
  role: string;
  payType: (typeof payTypes)[number];
  payRate: number;
  hireDate: string;
  notes: string;
}): Fields {
  return {
    Name: input.name,
    Email: input.email.trim() || null,
    Phone: input.phone.trim() ? formatPhone(input.phone) : null,
    Status: input.status,
    Role: input.role,
    "Pay Type": input.payType,
    "Pay Rate": input.payRate,
    "Hire Date": input.hireDate || null,
    Notes: input.notes,
  };
}

export function shiftFields(input: {
  date: string;
  start: string;
  end: string;
  status: (typeof shiftStates)[number];
  notes: string;
  employeeId: string;
  clientId: string;
}): Fields {
  return {
    Date: input.date,
    "Start Time": input.start || null,
    "End Time": input.end || null,
    Status: input.status,
    Notes: input.notes,
    Employee: input.employeeId ? [input.employeeId] : [],
    Client: input.clientId ? [input.clientId] : [],
  };
}

export function timeEntryFields(input: {
  date: string;
  clockIn: string;
  clockOut: string;
  hours: number;
  snapshot: number | null;
  approved: boolean;
  notes: string;
  employeeId: string;
  clientId: string;
}): Fields {
  return {
    Date: input.date,
    "Clock In": input.clockIn || null,
    "Clock Out": input.clockOut || null,
    Hours: input.hours,
    "Pay Rate Snapshot": input.snapshot,
    Approved: input.approved,
    Notes: input.notes,
    Employee: input.employeeId ? [input.employeeId] : [],
    Client: input.clientId ? [input.clientId] : [],
  };
}

export function dayOutFields(input: {
  date: string;
  employeeId: string;
  clientId: string;
  reason: string;
  previousNotes?: string;
}): Fields {
  return shiftFields({
    date: input.date,
    start: "",
    end: "",
    status: "Cancelled",
    notes: outNote(input.reason, input.previousNotes ?? ""),
    employeeId: input.employeeId,
    clientId: input.clientId,
  });
}

export function dayOutPatch(previousNotes: string, reason: string): Fields {
  return {
    Status: "Cancelled",
    Notes: outNote(reason, previousNotes),
  };
}

export function wire(fields: Fields) {
  return encodeFields(fields);
}

export function adminReturnPath(value: string, fallback: string) {
  if (
    /^(?:\/admin(?:\/[a-z-]+)?(?:\/(?:new|rec[a-zA-Z0-9]{14}))?(?:\/edit)?)(?:\?[A-Za-z0-9=&_-]{0,240})?$/.test(
      value,
    )
  )
    return value;
  return fallback;
}
