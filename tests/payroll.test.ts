import test from "node:test";
import assert from "node:assert/strict";
import { encodeFields } from "../lib/fields";
import {
  csvCell,
  dayOutHelp,
  entryRate,
  grossHelp,
  hoursBetween,
  isDayOut,
  lineGrossCents,
  matchingPreset,
  monthRange,
  outNote,
  parseRange,
  payrollCsv,
  payrollDetails,
  payrollSummary,
  periodRange,
  shiftLinkHelp,
  stripOutNote,
  weekRange,
  workedHours,
  type PayEmployee,
  type PayEntry,
  type PayShift,
} from "../lib/payroll";
import {
  adminReturnPath,
  dayOutFields,
  dayOutPatch,
  employeeFields,
  shiftFields,
  timeEntryFields,
  wire,
} from "../lib/staff";
import { isoToZonedInput, zonedDateTimeToIso } from "../lib/zoned";
import { dayOutInput, employeeInput, shiftInput, timeInput } from "../lib/validation";

const id = "rec" + "A".repeat(14);
const other = "rec" + "B".repeat(14);
const noDash = (text: string) => !text.includes("\u2014") && !text.includes("\u2013");

const hourly: PayEmployee = {
  id,
  name: "Ada Lovelace",
  payType: "Hourly",
  payRate: 20,
  active: true,
};
const salary: PayEmployee = {
  id: other,
  name: "Grace Hopper",
  payType: "Salary",
  payRate: 800,
  active: true,
};

function entry(partial: Partial<PayEntry> & Pick<PayEntry, "date">): PayEntry {
  return {
    id: "rec" + "C".repeat(14),
    employeeIds: [id],
    hours: 0,
    clockIn: "",
    clockOut: "",
    snapshot: 0,
    approved: true,
    notes: "",
    clientId: "",
    ...partial,
  };
}

function shift(partial: Partial<PayShift> & Pick<PayShift, "date" | "status">): PayShift {
  return {
    id: "rec" + "D".repeat(14),
    employeeIds: [id],
    notes: "",
    clientId: "",
    ...partial,
  };
}

test("gross pay uses cents and ignores whole-dollar rounding", () => {
  assert.equal(lineGrossCents(1.5, 10.1), 1515);
  assert.equal(lineGrossCents(7.5, 20), 15000);
  assert.equal(lineGrossCents(0, 20), 0);
  assert.equal(lineGrossCents(-2, 20), 0);
  assert.equal(hoursBetween("2026-12-12T14:00:00.000Z", "2026-12-12T18:30:00.000Z"), 4.5);
  assert.equal(hoursBetween("2026-12-12T18:00:00.000Z", "2026-12-12T14:00:00.000Z"), 0);
  assert.equal(
    workedHours(entry({ date: "2026-12-12", hours: 0, clockIn: "2026-12-12T14:00:00.000Z", clockOut: "2026-12-12T18:00:00.000Z" })),
    4,
  );
  assert.equal(workedHours(entry({ date: "2026-12-12", hours: 3 })), 3);
});

test("payroll summary uses snapshots, hourly rates, and out notes", () => {
  const range = { start: "2026-12-07", end: "2026-12-13" };
  const lines = payrollSummary(
    [hourly, salary, { ...hourly, id: "rec" + "E".repeat(14), name: "Inactive Ian", active: false, payRate: 15 }],
    [
      entry({ date: "2026-12-07", hours: 1.5, snapshot: 10.1 }),
      entry({ date: "2026-12-08", hours: 2, snapshot: 0, approved: false }),
      entry({ date: "2026-12-06", hours: 9 }),
      entry({ date: "2026-12-09", hours: 8, employeeIds: [other], snapshot: 0 }),
      entry({ date: "2026-12-10", hours: 2, employeeIds: [other], snapshot: 18 }),
    ],
    [
      shift({ date: "2026-12-07", status: "Completed" }),
      shift({ date: "2026-12-08", status: "Completed", notes: "Out: Sick" }),
      shift({ date: "2026-12-09", status: "Cancelled", notes: "Client rescheduled" }),
      shift({ date: "2026-12-10", status: "Published" }),
      shift({ date: "2026-12-11", status: "Completed", employeeIds: [id, other] }),
    ],
    range,
  );
  const ada = lines.find((line) => line.employeeId === id);
  const grace = lines.find((line) => line.employeeId === other);
  assert.ok(ada);
  assert.equal(ada.hours, 1.5);
  assert.equal(ada.regularHours, 1.5);
  assert.equal(ada.overtimeHours, 0);
  assert.equal(ada.unapprovedHours, 2);
  assert.equal(ada.grossCents, 1515);
  assert.equal(ada.shiftsWorked, 2);
  assert.equal(ada.daysOut, 1);
  assert.ok(grace);
  assert.equal(grace.hours, 10);
  assert.equal(grace.grossCents, 80000);
  assert.equal(entryRate({ snapshot: 0 }, grace), 0);
  assert.equal(entryRate({ snapshot: 18 }, grace), 18);
  assert.equal(lines.some((line) => line.name === "Inactive Ian"), false);
  assert.equal(lines[0].name < lines[1].name, true);
});

test("four pay types, overtime, and covered shifts", () => {
  const range = { start: "2026-12-07", end: "2026-12-13" };
  const hourly = {
    id,
    name: "Hourly",
    payType: "Hourly",
    payRate: 20,
    active: true,
  };
  const cleaning = {
    id: "rec" + "C".repeat(14),
    name: "Cleaning",
    payType: "Per Cleaning",
    payRate: 85,
    active: true,
  };
  const daily = {
    id: "rec" + "D".repeat(14),
    name: "Daily",
    payType: "Daily",
    payRate: 100,
    active: true,
  };
  const salary = {
    id: other,
    name: "Salary",
    payType: "Salary",
    payRate: 700,
    active: true,
  };
  const lines = payrollSummary(
    [hourly, cleaning, daily, salary],
    [
      entry({ date: "2026-12-07", hours: 45, employeeIds: [id] }),
      entry({ date: "2026-12-08", hours: 8, employeeIds: ["rec" + "D".repeat(14)] }),
    ],
    [
      shift({ date: "2026-12-07", status: "Out", employeeIds: ["rec" + "C".repeat(14)] }),
      shift({ date: "2026-12-07", status: "Completed", employeeIds: [id], notes: "" }),
      shift({
        date: "2026-12-08",
        status: "Completed",
        employeeIds: ["rec" + "C".repeat(14)],
        originalEmployeeId: id,
      }),
      shift({ date: "2026-12-09", status: "Completed", employeeIds: ["rec" + "C".repeat(14)] }),
      shift({ date: "2026-12-10", status: "Out", employeeIds: [other] }),
    ],
    range,
    { prorateSalary: true },
  );
  const hourLine = lines.find((line) => line.employeeId === id);
  const cleanLine = lines.find((line) => line.payType === "Per Cleaning");
  const dailyLine = lines.find((line) => line.payType === "Daily");
  const salaryLine = lines.find((line) => line.payType === "Salary");
  assert.ok(hourLine && cleanLine && dailyLine && salaryLine);
  assert.equal(hourLine.regularHours, 40);
  assert.equal(hourLine.overtimeHours, 5);
  assert.equal(hourLine.grossCents, 95000);
  assert.equal(cleanLine.shiftsWorked, 2);
  assert.equal(cleanLine.daysOut, 1);
  assert.equal(cleanLine.grossCents, 17000);
  assert.equal(dailyLine.daysWorked, 1);
  assert.equal(dailyLine.grossCents, 10000);
  assert.equal(salaryLine.daysOut, 1);
  assert.equal(salaryLine.grossCents, 60000);
});

test("active employees stay on the payroll sheet with zero hours", () => {
  const lines = payrollSummary(
    [hourly],
    [],
    [],
    { start: "2026-12-07", end: "2026-12-13" },
  );
  assert.equal(lines.length, 1);
  assert.equal(lines[0].hours, 0);
  assert.equal(lines[0].grossCents, 0);
});

test("pay periods use Monday weeks and calendar months", () => {
  assert.deepEqual(weekRange("2026-12-12"), { start: "2026-12-07", end: "2026-12-13" });
  assert.deepEqual(weekRange("2026-12-13"), { start: "2026-12-07", end: "2026-12-13" });
  assert.deepEqual(weekRange("2026-12-14"), { start: "2026-12-14", end: "2026-12-20" });
  assert.deepEqual(periodRange("last-week", "2026-12-12"), {
    start: "2026-11-30",
    end: "2026-12-06",
  });
  assert.deepEqual(periodRange("last-14", "2026-12-12"), {
    start: "2026-11-29",
    end: "2026-12-12",
  });
  assert.deepEqual(periodRange("this-month", "2026-12-12"), {
    start: "2026-12-01",
    end: "2026-12-31",
  });
  assert.deepEqual(monthRange("2026-02-10"), { start: "2026-02-01", end: "2026-02-28" });
  assert.deepEqual(monthRange("2024-02-10"), { start: "2024-02-01", end: "2024-02-29" });
  assert.deepEqual(parseRange("2026-12-12", "2026-12-01", "2026-12-15"), {
    start: "2026-12-01",
    end: "2026-12-15",
  });
  assert.deepEqual(parseRange("2026-12-12", "2026-12-20", "2026-12-01"), weekRange("2026-12-12"));
  assert.equal(matchingPreset("2026-12-12", "2026-12-07", "2026-12-13"), "this-week");
  assert.equal(matchingPreset("2026-12-12", "2026-12-01", "2026-12-03"), "");
});

test("csv cells escape quotes, commas, and formula injection", () => {
  assert.equal(csvCell("Ada Lovelace"), "Ada Lovelace");
  assert.equal(csvCell('Ann "Ace" Lee'), '"Ann ""Ace"" Lee"');
  assert.equal(csvCell("Ada, Lee"), '"Ada, Lee"');
  assert.equal(csvCell("=1+1"), "'=1+1");
  assert.equal(csvCell("+1"), "'+1");
  assert.equal(csvCell("-10"), "'-10");
  assert.equal(csvCell("@cmd"), "'@cmd");
  assert.equal(csvCell('=HYPERLINK("http://evil.test")'), '"\'=HYPERLINK(""http://evil.test"")"');
  assert.equal(csvCell("\t=1"), "'\t=1");
  const csv = payrollCsv(
    [
      {
        employeeId: id,
        name: "=cmd",
        payType: "Hourly",
        payRate: 20,
        hours: 1.5,
        regularHours: 1.5,
        overtimeHours: 0,
        unapprovedHours: 0,
        shiftsWorked: 1,
        daysWorked: 0,
        daysOut: 0,
        grossCents: 3000,
      },
    ],
    payrollDetails({
      lines: [],
      employees: [hourly],
      entries: [entry({ date: "2026-12-07", hours: 1.5, notes: "Bring, keys" })],
      shifts: [shift({ date: "2026-12-08", status: "Cancelled", notes: "Out: Sick" })],
      clientName: () => "North, Office",
      range: { start: "2026-12-07", end: "2026-12-13" },
    }),
  );
  assert.equal(csv.charCodeAt(0), 0xfeff);
  assert.match(
    csv,
    /Employee,Pay type,Pay rate,Worked hours,Regular hours,Overtime hours,Unapproved hours,Shifts worked,Days worked,Days out,Gross pay/,
  );
  assert.match(csv, /'=cmd,Hourly,20.00,1.50,1.50,0.00,0.00,1,0,0,30.00/);
  assert.match(csv, /Time entry,Ada Lovelace,2026-12-07,1.50,20.00,30.00,Approved,"Bring, keys"/);
  assert.match(csv, /Shift,Ada Lovelace,2026-12-08,,,,Out,Out: Sick,"North, Office"/);
  assert.equal(noDash(dayOutHelp) && noDash(grossHelp) && noDash(shiftLinkHelp), true);
});

test("day out records use Out and keep a readable note", () => {
  assert.equal(outNote("Sick", "Bring keys\nOut: Late"), "Out: Sick\nBring keys");
  assert.equal(isDayOut("Out: Sick"), true);
  assert.equal(isDayOut("out: vacation"), true);
  assert.equal(isDayOut("Client rescheduled"), false);
  assert.equal(stripOutNote("Out: Sick\nBring keys"), "Bring keys");
  const created = wire(
    dayOutFields({
      date: "2026-12-12",
      employeeId: id,
      clientId: "",
      reason: "Sick",
      previousNotes: "Bring keys",
    }),
  );
  assert.equal(created.Status, "Out");
  assert.equal(created["Out Reason"], "Sick");
  assert.equal(created.Notes, "Out: Sick\nBring keys");
  assert.equal(created["Start Time"], null);
  assert.equal(created["End Time"], null);
  assert.deepEqual(created.Employee, [id]);
  assert.deepEqual(created.Client, []);
  assert.equal("Shift" in created, false);
  const patched = encodeFields(dayOutPatch("Bring keys", "Vacation"));
  assert.equal(patched.Status, "Out");
  assert.equal(patched["Out Reason"], "Other");
  assert.equal(patched.Notes, "Out: Vacation\nBring keys");
});

test("employee, shift, and time entry writes drop formulas and empty contact fields", () => {
  const employee = wire(
    employeeFields({
      name: "Ada Lovelace",
      email: "",
      phone: "(334) 246-1179",
      status: "Active",
      role: "Lead",
      payType: "Hourly",
      payRate: 20.5,
      hireDate: "",
      notes: "Keys",
    }),
  );
  assert.equal(employee.Email, null);
  assert.equal(employee.Phone, "334-246-1179");
  assert.equal(employee["Hire Date"], null);
  assert.equal(employee["Pay Rate"], 20.5);
  assert.equal(employee.Status, "Active");
  assert.equal("PIN Hash" in employee, false);
  assert.equal("Time Entries" in employee, false);
  assert.equal("Shifts" in employee, false);
  const dirty = encodeFields({
    ...employeeFields({
      name: "Ada Lovelace",
      email: "ada@example.com",
      phone: "",
      status: "Inactive",
      role: "",
      payType: "Salary",
      payRate: 0,
      hireDate: "2026-01-02",
      notes: "",
    }),
    Entry: "formula",
    "Labor Cost": 15,
  });
  assert.equal(dirty.Email, "ada@example.com");
  assert.equal(dirty.Phone, null);
  assert.equal("Entry" in dirty, false);
  assert.equal("Labor Cost" in dirty, false);
  const time = wire(
    timeEntryFields({
      date: "2026-12-12",
      clockIn: "",
      clockOut: "",
      hours: 7.5,
      snapshot: null,
      approved: false,
      notes: "",
      employeeId: id,
      clientId: "",
    }),
  );
  assert.equal(time["Clock In"], null);
  assert.equal(time["Clock Out"], null);
  assert.equal(time["Pay Rate Snapshot"], null);
  assert.equal(time.Hours, 7.5);
  assert.equal(time.Approved, false);
  assert.deepEqual(time.Employee, [id]);
  assert.deepEqual(time.Client, []);
  assert.equal("Entry" in time, false);
  assert.equal("Labor Cost" in time, false);
  const scheduled = wire(
    shiftFields({
      date: "2026-12-12",
      start: "2026-12-12T14:00:00.000Z",
      end: "2026-12-12T18:00:00.000Z",
      status: "Published",
      notes: "",
      employeeId: id,
      clientId: other,
    }),
  );
  assert.equal(scheduled.Status, "Published");
  assert.deepEqual(scheduled.Client, [other]);
  assert.equal("Shift" in scheduled, false);
});

test("office times convert through the business timezone", () => {
  assert.equal(
    zonedDateTimeToIso("2026-12-12T09:00", "America/New_York"),
    "2026-12-12T14:00:00.000Z",
  );
  assert.equal(
    zonedDateTimeToIso("2026-07-12T09:00", "America/New_York"),
    "2026-07-12T13:00:00.000Z",
  );
  assert.equal(
    isoToZonedInput("2026-12-12T14:00:00.000Z", "America/New_York"),
    "2026-12-12T09:00",
  );
  assert.equal(
    isoToZonedInput("2026-12-12T05:00:00.000Z", "America/New_York"),
    "2026-12-12T00:00",
  );
});

test("shift forms accept Out when a reason is chosen", () => {
  const shiftBase = {
    id: "",
    employee: id,
    client: "",
    date: "2026-12-12",
    start: "",
    end: "",
    notes: "",
    out: "",
    reason: "",
  };
  assert.equal(shiftInput.safeParse({ ...shiftBase, status: "Out" }).success, false);
  assert.equal(
    shiftInput.safeParse({ ...shiftBase, status: "Out", reason: "Sick" }).success,
    true,
  );
  assert.equal(shiftInput.safeParse({ ...shiftBase, status: "Cancelled" }).success, true);
  assert.equal(
    shiftInput.safeParse({ ...shiftBase, status: "Published", out: "on", reason: "" }).success,
    false,
  );
  assert.equal(employeeInput.safeParse({
    id: "",
    name: "Ada",
    email: "",
    phone: "334-246-1179",
    status: "Active",
    role: "Lead",
    payType: "Hourly",
    payRate: "20.5",
    hireDate: "",
    notes: "",
  }).success, true);
  assert.equal(
    timeInput.safeParse({
      id: "",
      employee: id,
      client: "",
      date: "2026-12-12",
      clockIn: "",
      clockOut: "",
      hours: "",
      rate: "",
      notes: "",
    }).success,
    false,
  );
  assert.equal(
    timeInput.safeParse({
      id: "",
      employee: id,
      client: other,
      date: "2026-12-12",
      clockIn: "2026-12-12T09:00",
      clockOut: "2026-12-12T13:00",
      hours: "",
      rate: "",
      notes: "",
    }).success,
    true,
  );
  assert.equal(
    dayOutInput.safeParse({
      employee: id,
      client: "",
      date: "2026-12-12",
      reason: "Sick",
    }).success,
    true,
  );
});

test("admin return paths stay inside the office", () => {
  assert.equal(
    adminReturnPath("/admin/days-out?from=2026-12-07&to=2026-12-13&employee=" + id, "/admin"),
    "/admin/days-out?from=2026-12-07&to=2026-12-13&employee=" + id,
  );
  assert.equal(adminReturnPath("https://evil.test", "/admin"), "/admin");
  assert.equal(adminReturnPath("/admin/../../secret", "/admin"), "/admin");
  assert.equal(adminReturnPath("//evil.test", "/admin"), "/admin");
});
