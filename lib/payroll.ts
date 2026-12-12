import { round2 } from "./format";
import { addDays } from "./schedule";

export const dayOutHelp =
  "Airtable has no Out choice on shifts. Marking someone out sets Status to Cancelled and saves the reason in Notes, starting with Out:. An Out choice can be added to that field later if you want days out kept separate from other cancellations.";

export const grossHelp =
  "Gross pay is calculated in this office from hours times rate. Each time entry uses its pay rate snapshot when one is saved. Otherwise an hourly employee uses their pay rate. A salary amount is not multiplied by hours. The Airtable Labor Cost field is a whole-dollar formula, so it is not used.";

export const shiftLinkHelp =
  "Shifts link to an employee and a client. The shift table does not link to a service agreement.";

export type PayEmployee = {
  id: string;
  name: string;
  payType: string;
  payRate: number;
  active: boolean;
};

export type PayEntry = {
  id: string;
  employeeIds: string[];
  date: string;
  hours: number;
  clockIn: string;
  clockOut: string;
  snapshot: number;
  approved: boolean;
  notes: string;
  clientId: string;
};

export type PayShift = {
  id: string;
  employeeIds: string[];
  date: string;
  status: string;
  notes: string;
  clientId: string;
};

export type PayrollLine = {
  employeeId: string;
  name: string;
  payType: string;
  payRate: number;
  hours: number;
  unapprovedHours: number;
  shiftsWorked: number;
  daysOut: number;
  grossCents: number;
};

export type PayrollDetail = {
  kind: "Time entry" | "Shift";
  employee: string;
  date: string;
  hours: string;
  rate: string;
  gross: string;
  status: string;
  notes: string;
  client: string;
};

export function outNote(reason: string, previous = "") {
  const clean = reason.replace(/\s+/g, " ").trim() || "Absent";
  const rest = previous
    .split(/\n/)
    .map((line) => line.trim())
    .filter((line) => line && !/^out\s*:/i.test(line))
    .join("\n");
  return rest ? `Out: ${clean}\n${rest}` : `Out: ${clean}`;
}

export function stripOutNote(notes: string) {
  return notes
    .split(/\n/)
    .filter((line) => !/^out\s*:/i.test(line.trim()))
    .join("\n")
    .trim();
}

export function isDayOut(notes: string) {
  return notes.split(/\n/).some((line) => /^out\s*:/i.test(line.trim()));
}

export function outReason(notes: string) {
  const line = notes.split(/\n/).find((item) => /^out\s*:/i.test(item.trim()));
  return line ? line.trim().replace(/^out\s*:\s*/i, "") : "";
}

export function hoursBetween(startIso: string, endIso: string) {
  const start = Date.parse(startIso);
  const end = Date.parse(endIso);
  if (!Number.isFinite(start) || !Number.isFinite(end) || end <= start) return 0;
  return round2((end - start) / 3600000);
}

export function workedHours(entry: Pick<PayEntry, "hours" | "clockIn" | "clockOut">) {
  if (Number.isFinite(entry.hours) && entry.hours > 0) return round2(entry.hours);
  return hoursBetween(entry.clockIn, entry.clockOut);
}

export function entryRate(
  entry: Pick<PayEntry, "snapshot">,
  employee: Pick<PayEmployee, "payType" | "payRate"> | undefined,
) {
  if (Number.isFinite(entry.snapshot) && entry.snapshot > 0)
    return round2(entry.snapshot);
  if (employee && employee.payType === "Hourly" && employee.payRate > 0)
    return round2(employee.payRate);
  return 0;
}

// Integer cents. 1.50 hours at $10.10 is 1515 cents, not the whole-dollar formula result.
export function lineGrossCents(hours: number, rate: number) {
  if (!Number.isFinite(hours) || !Number.isFinite(rate)) return 0;
  const hourCents = Math.round(round2(hours) * 100);
  const rateCents = Math.round(round2(rate) * 100);
  if (hourCents <= 0 || rateCents <= 0) return 0;
  return Math.round((hourCents * rateCents) / 100);
}

export function inRange(day: string, start: string, end: string) {
  return Boolean(day) && day >= start && day <= end;
}

function isDay(value: string) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(value)) return false;
  return new Date(value + "T12:00:00Z").toISOString().slice(0, 10) === value;
}

export function weekRange(day: string) {
  const date = new Date(day + "T12:00:00Z");
  const weekday = date.getUTCDay();
  const mondayOffset = weekday === 0 ? -6 : 1 - weekday;
  const start = addDays(day, mondayOffset);
  return { start, end: addDays(start, 6) };
}

export function monthRange(day: string) {
  const start = day.slice(0, 8) + "01";
  const cursor = new Date(start + "T12:00:00Z");
  cursor.setUTCMonth(cursor.getUTCMonth() + 1);
  cursor.setUTCDate(0);
  return { start, end: cursor.toISOString().slice(0, 10) };
}

export type Preset = "this-week" | "last-week" | "last-14" | "this-month";

export function periodRange(preset: Preset, day: string) {
  if (preset === "last-14") return { start: addDays(day, -13), end: day };
  if (preset === "this-month") return monthRange(day);
  const week = weekRange(day);
  if (preset === "last-week") {
    const start = addDays(week.start, -7);
    return { start, end: addDays(start, 6) };
  }
  return week;
}

export function parseRange(day: string, from?: string, to?: string) {
  if (from && to && isDay(from) && isDay(to) && from <= to)
    return { start: from, end: to };
  return periodRange("this-week", day);
}

export function matchingPreset(day: string, start: string, end: string): Preset | "" {
  const names: Preset[] = ["this-week", "last-week", "last-14", "this-month"];
  return (
    names.find((name) => {
      const range = periodRange(name, day);
      return range.start === start && range.end === end;
    }) ?? ""
  );
}

export function displayDay(day: string) {
  if (!isDay(day)) return day;
  return new Intl.DateTimeFormat("en-US", {
    month: "short",
    day: "numeric",
    year: "numeric",
    timeZone: "UTC",
  }).format(new Date(day + "T12:00:00Z"));
}

export function payrollSummary(
  employees: PayEmployee[],
  entries: PayEntry[],
  shifts: PayShift[],
  range: { start: string; end: string },
): PayrollLine[] {
  const byId = new Map(employees.map((employee) => [employee.id, employee]));
  const totals = new Map<string, PayrollLine>();
  const ensure = (employeeId: string) => {
    const existing = totals.get(employeeId);
    if (existing) return existing;
    const employee = byId.get(employeeId);
    const line: PayrollLine = {
      employeeId,
      name: employee?.name || "Employee",
      payType: employee?.payType || "",
      payRate: round2(employee?.payRate || 0),
      hours: 0,
      unapprovedHours: 0,
      shiftsWorked: 0,
      daysOut: 0,
      grossCents: 0,
    };
    totals.set(employeeId, line);
    return line;
  };
  for (const employee of employees) if (employee.active) ensure(employee.id);
  const hourParts = new Map<string, number>();
  const unapprovedParts = new Map<string, number>();
  for (const entry of entries) {
    if (!inRange(entry.date, range.start, range.end)) continue;
    const hours = workedHours(entry);
    for (const employeeId of entry.employeeIds) {
      const line = ensure(employeeId);
      line.grossCents += lineGrossCents(hours, entryRate(entry, byId.get(employeeId)));
      hourParts.set(employeeId, (hourParts.get(employeeId) ?? 0) + Math.round(hours * 100));
      if (!entry.approved)
        unapprovedParts.set(
          employeeId,
          (unapprovedParts.get(employeeId) ?? 0) + Math.round(hours * 100),
        );
    }
  }
  for (const [employeeId, cents] of hourParts) ensure(employeeId).hours = cents / 100;
  for (const [employeeId, cents] of unapprovedParts)
    ensure(employeeId).unapprovedHours = cents / 100;
  for (const shift of shifts) {
    if (!inRange(shift.date, range.start, range.end)) continue;
    const out = isDayOut(shift.notes);
    for (const employeeId of shift.employeeIds) {
      const line = ensure(employeeId);
      if (out) line.daysOut += 1;
      else if (shift.status === "Completed") line.shiftsWorked += 1;
    }
  }
  return [...totals.values()]
    .filter(
      (line) =>
        byId.get(line.employeeId)?.active ||
        line.hours > 0 ||
        line.shiftsWorked > 0 ||
        line.daysOut > 0 ||
        line.grossCents > 0,
    )
    .sort(
      (a, b) => a.name.localeCompare(b.name) || a.employeeId.localeCompare(b.employeeId),
    );
}

export function payrollDetails(input: {
  lines: PayrollLine[];
  entries: PayEntry[];
  shifts: PayShift[];
  employees: PayEmployee[];
  clientName: (id: string) => string;
  range: { start: string; end: string };
}): PayrollDetail[] {
  const names = new Map(input.employees.map((employee) => [employee.id, employee]));
  const details: PayrollDetail[] = [];
  for (const entry of input.entries) {
    if (!inRange(entry.date, input.range.start, input.range.end)) continue;
    for (const employeeId of entry.employeeIds) {
      const employee = names.get(employeeId);
      const hours = workedHours(entry);
      const rate = entryRate(entry, employee);
      details.push({
        kind: "Time entry",
        employee: employee?.name || "Employee",
        date: entry.date,
        hours: hours.toFixed(2),
        rate: rate.toFixed(2),
        gross: moneyFromCents(lineGrossCents(hours, rate)),
        status: entry.approved ? "Approved" : "Not approved",
        notes: entry.notes,
        client: input.clientName(entry.clientId),
      });
    }
  }
  for (const shift of input.shifts) {
    if (!inRange(shift.date, input.range.start, input.range.end)) continue;
    for (const employeeId of shift.employeeIds) {
      const employee = names.get(employeeId);
      details.push({
        kind: "Shift",
        employee: employee?.name || "Employee",
        date: shift.date,
        hours: "",
        rate: "",
        gross: "",
        status: isDayOut(shift.notes) ? "Out" : shift.status,
        notes: shift.notes,
        client: input.clientName(shift.clientId),
      });
    }
  }
  return details.sort(
    (a, b) =>
      a.date.localeCompare(b.date) ||
      a.employee.localeCompare(b.employee) ||
      a.kind.localeCompare(b.kind),
  );
}

export function moneyFromCents(cents: number) {
  const sign = cents < 0 ? "-" : "";
  const abs = Math.abs(Math.round(cents));
  return sign + Math.floor(abs / 100) + "." + String(abs % 100).padStart(2, "0");
}

export function csvCell(value: unknown) {
  const text = value == null ? "" : String(value).replace(/\r\n|\n|\r/g, " ");
  const safe = /^[\t ]*[=+\-@]/.test(text) ? "'" + text : text;
  if (/[",]/.test(safe)) return `"${safe.replace(/"/g, '""')}"`;
  return safe;
}

const summaryHeader = [
  "Employee",
  "Pay type",
  "Pay rate",
  "Worked hours",
  "Unapproved hours",
  "Shifts worked",
  "Days out",
  "Gross pay",
];

export function payrollCsv(lines: PayrollLine[], details?: PayrollDetail[]) {
  const rows = [
    summaryHeader.map(csvCell).join(","),
    ...lines.map((line) =>
      [
        line.name,
        line.payType,
        line.payRate.toFixed(2),
        line.hours.toFixed(2),
        line.unapprovedHours.toFixed(2),
        String(line.shiftsWorked),
        String(line.daysOut),
        moneyFromCents(line.grossCents),
      ]
        .map(csvCell)
        .join(","),
    ),
  ];
  if (details) {
    rows.push("");
    rows.push(
      ["Kind", "Employee", "Date", "Hours", "Rate", "Gross", "Status", "Notes", "Client"]
        .map(csvCell)
        .join(","),
    );
    for (const detail of details)
      rows.push(
        [
          detail.kind,
          detail.employee,
          detail.date,
          detail.hours,
          detail.rate,
          detail.gross,
          detail.status,
          detail.notes,
          detail.client,
        ]
          .map(csvCell)
          .join(","),
      );
  }
  return "\uFEFF" + rows.join("\r\n") + "\r\n";
}
