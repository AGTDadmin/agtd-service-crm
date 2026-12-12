import { encodeFields } from "./fields";
import { formatPhone } from "./format";
import { outNote } from "./payroll";
import {
  employeeStates,
  outReasons,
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
  agreementId?: string;
  originalEmployeeId?: string;
  outReason?: string;
  coverNote?: string;
}): Fields {
  return {
    Date: input.date,
    "Start Time": input.start || null,
    "End Time": input.end || null,
    Status: input.status,
    Notes: input.notes,
    Employee: input.employeeId ? [input.employeeId] : [],
    Client: input.clientId ? [input.clientId] : [],
    ...(input.agreementId ? { Agreement: [input.agreementId] } : {}),
    ...(input.originalEmployeeId
      ? { "Original Employee": [input.originalEmployeeId] }
      : {}),
    ...(input.outReason ? { "Out Reason": input.outReason } : {}),
    ...(input.coverNote ? { "Cover Note": input.coverNote } : {}),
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
  shiftId?: string;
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
    ...(input.shiftId ? { Shift: [input.shiftId] } : {}),
  };
}

export function knownReason(reason: string) {
  return (outReasons as readonly string[]).includes(reason) ? reason : "Other";
}

export function dayOutFields(input: {
  date: string;
  employeeId: string;
  clientId: string;
  reason: string;
  previousNotes?: string;
  coverNote?: string;
}): Fields {
  return shiftFields({
    date: input.date,
    start: "",
    end: "",
    status: "Out",
    notes: outNote(input.reason, input.previousNotes ?? ""),
    employeeId: input.employeeId,
    clientId: input.clientId,
    outReason: knownReason(input.reason),
    coverNote: input.coverNote,
  });
}

export function dayOutPatch(previousNotes: string, reason: string, coverNote = ""): Fields {
  return {
    Status: "Out",
    Notes: outNote(reason, previousNotes),
    "Out Reason": knownReason(reason),
    ...(coverNote ? { "Cover Note": coverNote } : {}),
  };
}

export function withoutOutChoice(fields: Fields): Fields {
  const next: Fields = { ...fields, Status: "Cancelled" };
  delete next["Out Reason"];
  return next;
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
