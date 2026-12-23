import { Fragment, type ReactNode } from "react";
import { notFound } from "next/navigation";
import { approveHours, generateWeek } from "@/app/actions";
import { EmployeeForm, ShiftForm, TimeForm } from "./staff-forms";
import { PasswordLinkPanel } from "./password-link";
import { canCreatePasswordLink } from "@/lib/password-setup";
import { Badge } from "./document";
import { arr, flag, idPattern, linked, list, num, str, type Row } from "@/lib/db";
import { money } from "@/lib/brand";
import { formatPhone } from "@/lib/format";
import { loadStaff, rowEmployee, rowEntry, rowShift } from "@/lib/payroll-data";
import {
  dayOutHelp,
  displayDay,
  grossHelp,
  matchingPreset,
  outReason,
  parseRange,
  payrollSummary,
  periodRange,
  shiftIsOut,
  shiftLinkHelp,
  weekRange,
  type Preset,
} from "@/lib/payroll";
import { addDays, today } from "@/lib/schedule";
import { coverLabel, coverNameFromNote, originalNameFromNote, outLabel } from "@/lib/coverage";
import { businessZone, formatClock } from "@/lib/zoned";

export const staffSections = {
  employees: "Employees",
  schedules: "Schedules",
  hours: "Hours",
  payroll: "Payroll",
} as const;
export type StaffSection = keyof typeof staffSections;

export function isStaffSection(value: string): value is StaffSection {
  return Object.hasOwn(staffSections, value);
}

export type OfficeQuery = {
  q?: string;
  status?: string;
  client?: string;
  employee?: string;
  from?: string;
  to?: string;
  week?: string;
  layout?: string;
  group?: string;
  shift?: string;
  prorate?: string;
};

function Heading({
  title,
  action,
}: {
  title: string;
  action?: ReactNode;
}) {
  return (
    <div className="heading">
      <h1>{title}</h1>
      {action}
    </div>
  );
}

function namesFor(rows: Row[], ids: string[]) {
  const labels = ids
    .map((id) => rows.find((row) => row.id === id))
    .filter((row): row is Row => Boolean(row))
    .map((row) => str(row, "Name"))
    .filter(Boolean);
  return labels.join(", ");
}

function withQuery(
  path: string,
  range: { start: string; end: string },
  employee = "",
) {
  const params = new URLSearchParams({ from: range.start, to: range.end });
  if (employee) params.set("employee", employee);
  return path + "?" + params.toString();
}

function RangeLinks({
  base,
  day,
  start,
  end,
  employee = "",
}: {
  base: string;
  day: string;
  start: string;
  end: string;
  employee?: string;
}) {
  const current = matchingPreset(day, start, end);
  const presets: [string, Preset][] = [
    ["This week", "this-week"],
    ["Last week", "last-week"],
    ["Last 14 days", "last-14"],
    ["This month", "this-month"],
  ];
  return (
    <div className="row">
      {presets.map(([label, preset]) => (
        <a
          key={preset}
          className={current === preset ? "btn" : "btn secondary"}
          href={withQuery(base, periodRange(preset, day), employee)}
        >
          {label}
        </a>
      ))}
    </div>
  );
}

function RangeForm({
  start,
  end,
  employee = "",
  employees,
}: {
  start: string;
  end: string;
  employee?: string;
  employees?: Row[];
}) {
  return (
    <form className="row" method="get">
      <label>
        Start
        <input type="date" name="from" defaultValue={start} required />
      </label>
      <label>
        End
        <input type="date" name="to" defaultValue={end} required />
      </label>
      {employees && (
        <label>
          Employee
          <select name="employee" defaultValue={employee}>
            <option value="">All employees</option>
            {employees.map((person) => (
              <option key={person.id} value={person.id}>
                {str(person, "Name")}
              </option>
            ))}
          </select>
        </label>
      )}
      <button>Show</button>
    </form>
  );
}

function findRow(rows: Row[], id: string) {
  const row = rows.find((item) => item.id === id);
  if (!row) notFound();
  return row;
}

export async function StaffView({
  section,
  id,
  editing,
  query,
}: {
  section: StaffSection;
  id: string;
  editing: boolean;
  query: OfficeQuery;
}) {
  const { employees, entries, shifts, clients } = await loadStaff();
  const roster = [...employees].sort((a, b) => {
    const active =
      Number(str(b, "Status") === "Active") - Number(str(a, "Status") === "Active");
    return active || str(a, "Name").localeCompare(str(b, "Name"));
  });
  const clientRows = [...clients].sort((a, b) =>
    str(a, "Name").localeCompare(str(b, "Name")),
  );
  const day = today();
  const zone = businessZone();
  const employeeId =
    query.employee && idPattern.test(query.employee) ? query.employee : "";
  const range = parseRange(day, query.from, query.to);
  const back = withQuery(
    section === "hours" ? "/admin/hours" : "/admin/schedules",
    range,
    employeeId,
  );

  if (section === "employees") {
    if (id === "new" || (id && editing)) {
      const row = id === "new" ? undefined : findRow(roster, id);
      return (
        <>
          {Heading({ title: row ? "Edit employee" : "New employee" })}
          <EmployeeForm r={row} />
        </>
      );
    }
    if (id) {
      const row = findRow(roster, id);
      const mine = (rows: Row[]) => rows.filter((item) => arr(item, "Employee").includes(row.id));
      return (
        <>
          {Heading({
            title: str(row, "Name"),
            action: (
              <a className="btn" href={"/admin/employees/" + row.id + "/edit"}>
                Edit employee
              </a>
            ),
          })}
          <section className="card">
            <Badge s={str(row, "Status") || "Active"} />
            <p className="mt-3">
              {[
                str(row, "Role"),
                str(row, "Pay Type"),
                money(num(row, "Pay Rate")),
                formatPhone(str(row, "Phone")),
                str(row, "Email"),
              ]
                .filter(Boolean)
                .join(" · ")}
            </p>
            {str(row, "Hire Date") && <p>Hired {displayDay(str(row, "Hire Date"))}</p>}
            <p className="muted whitespace-pre-line">{str(row, "Notes")}</p>
            <p>
              Office login: {flag(row, "Login Enabled") ? "yes" : "no"}
              {str(row, "Login Role") ? " · " + str(row, "Login Role") : ""}
              {str(row, "Password Hash")
                ? " · password set"
                : " · no password yet"}
            </p>
            <p className="row">
              <a href={"/admin/schedules/new?employee=" + row.id}>Add shift</a>
              <a href={"/admin/hours/new?employee=" + row.id}>Log hours</a>
            </p>
          </section>
          {canCreatePasswordLink(row) && <PasswordLinkPanel employeeId={row.id} />}
          <section className="card">
            <h2>Recent shifts</h2>
            <ShiftList
              rows={mine(shifts).sort((a, b) => str(b, "Date").localeCompare(str(a, "Date"))).slice(0, 12)}
              employees={roster}
              clients={clientRows}
              zone={zone}
              next={"/admin/employees/" + row.id}
            />
          </section>
          <section className="card">
            <h2>Recent hours</h2>
            <HourList
              rows={mine(entries).sort((a, b) => str(b, "Date").localeCompare(str(a, "Date"))).slice(0, 12)}
              employees={roster}
              clients={clientRows}
              next={"/admin/employees/" + row.id}
            />
          </section>
        </>
      );
    }
    return (
      <>
        {Heading({
          title: "Employees",
          action: (
            <a className="btn" href="/admin/employees/new">
              Add employee
            </a>
          ),
        })}
        <section className="card">
          {roster.length ? (
            <div className="listing">
              {roster.map((row) => (
                <div className="listrow" key={row.id}>
                  <div>
                    <a href={"/admin/employees/" + row.id}>{str(row, "Name")}</a>
                    <small>
                      {[
                        str(row, "Role"),
                        str(row, "Pay Type"),
                        money(num(row, "Pay Rate")),
                        formatPhone(str(row, "Phone")),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                  <Badge s={str(row, "Status") || "Active"} />
                </div>
              ))}
            </div>
          ) : (
            <p className="empty">No employees yet. Add the first person to start a schedule.</p>
          )}
        </section>
      </>
    );
  }

  if (section === "schedules") {
    const agreements = await list("agreements");
    const layout = query.layout === "list" ? "list" : "grid";
    const group = query.group === "day" ? "day" : "employee";
    const focus =
      query.week && /^\d{4}-\d{2}-\d{2}$/.test(query.week) ? query.week : range.start;
    const week = weekRange(focus);
    const href = (target = week.start, extra: Record<string, string> = {}) => {
      const span = weekRange(target);
      const params = new URLSearchParams({
        week: span.start,
        from: span.start,
        to: span.end,
        layout: extra.layout || layout,
        group: extra.group || group,
      });
      if (employeeId) params.set("employee", employeeId);
      if (extra.shift) params.set("shift", extra.shift);
      return "/admin/schedules?" + params.toString();
    };
    if (id) {
      const row = id === "new" ? undefined : findRow(shifts, id);
      return (
        <>
          {Heading({
            title: row ? "Edit shift" : "New shift",
            action: (
              <a className="btn secondary" href={href()}>
                Back to schedules
              </a>
            ),
          })}
          <div className="stack">
            <p className="muted">{shiftLinkHelp}</p>
            <p className="muted">{dayOutHelp}</p>
            <ShiftForm
              r={row}
              employees={roster}
              clients={clientRows}
              agreements={agreements}
              employee={employeeId}
              client={query.client}
              date={day}
              zone={zone}
              next={href()}
            />
          </div>
        </>
      );
    }
    const days = Array.from({ length: 7 }, (_, index) => addDays(week.start, index));
    const weekShifts = shifts
      .filter((row) => {
        const date = str(row, "Date");
        return date >= week.start && date <= week.end && (!employeeId || arr(row, "Employee").includes(employeeId));
      })
      .sort((a, b) => str(a, "Start Time").localeCompare(str(b, "Start Time")));
    const open =
      query.shift && idPattern.test(query.shift)
        ? shifts.find((row) => row.id === query.shift)
        : undefined;
    const peopleRows = [
      ...roster,
      { id: "", fields: { Name: "Unassigned" } } as Row,
    ];
    return (
      <>
        {Heading({
          title: "Schedules",
          action: (
            <a className="btn" href={"/admin/schedules/new?from=" + week.start}>
              Add shift
            </a>
          ),
        })}
        <section className="card stack">
          <p>
            {displayDay(week.start)} to {displayDay(week.end)}. Weeks run Monday through Sunday.
          </p>
          <div className="row">
            <a className="btn secondary" href={href(addDays(week.start, -7))}>
              Previous week
            </a>
            <a className="btn secondary" href={href(weekRange(day).start)}>
              Today
            </a>
            <a className="btn secondary" href={href(addDays(week.start, 7))}>
              Next week
            </a>
            <a className="btn secondary" href={href(week.start, { group: group === "day" ? "employee" : "day" })}>
              Group by {group === "day" ? "employee" : "day"}
            </a>
            <a className="btn secondary" href={href(week.start, { layout: layout === "list" ? "grid" : "list" })}>
              {layout === "list" ? "Week grid" : "List"}
            </a>
          </div>
          <form action={generateWeek}>
            <input type="hidden" name="week" value={week.start} />
            <button>Generate week from agreements</button>
          </form>
          <p className="muted">{shiftLinkHelp}</p>
          <p className="muted">{dayOutHelp}</p>
          {layout === "list" ? (
            <ShiftList
              rows={weekShifts}
              employees={roster}
              clients={clientRows}
              zone={zone}
              next={href()}
              empty="No shifts this week."
            />
          ) : group === "day" ? (
            <div className="week days">
              {days.map((date) => (
                <div key={date} className="cell">
                  <strong>{displayDay(date)}</strong>
                  {weekShifts
                    .filter((row) => str(row, "Date") === date)
                    .map((row) => (
                      <a key={row.id} className="chip" data-status={shiftIsOut(rowShiftLite(row)) ? "Out" : str(row, "Status")} href={href(week.start, { shift: row.id })}>
                        {shiftChip(row, roster, clientRows, weekShifts)}
                      </a>
                    ))}
                </div>
              ))}
            </div>
          ) : (
            <div className="week">
              <div />
              {days.map((date) => (
                <div key={date} className="dayhead">
                  {displayDay(date)}
                </div>
              ))}
              {peopleRows.map((person) => (
                <Fragment key={person.id || "none"}>
                  <strong>{str(person, "Name")}</strong>
                  {days.map((date) => (
                    <div key={date} className="cell">
                      {weekShifts
                        .filter((row) => {
                          const assigned = arr(row, "Employee");
                          const mine = person.id
                            ? assigned.includes(person.id)
                            : assigned.length === 0;
                          return mine && str(row, "Date") === date;
                        })
                        .map((row) => (
                          <a
                            key={row.id}
                            className="chip"
                            data-status={shiftIsOut(rowShiftLite(row)) ? "Out" : str(row, "Status")}
                            href={href(week.start, { shift: row.id })}
                          >
                            {shiftChip(row, roster, clientRows, weekShifts)}
                          </a>
                        ))}
                    </div>
                  ))}
                </Fragment>
              ))}
            </div>
          )}
        </section>
        {open && (
          <dialog open className="modal">
            <div className="card stack">
              <div className="row">
                <h2>Shift</h2>
                <a href={href()}>Close</a>
              </div>
              <ShiftForm
                r={open}
                employees={roster}
                clients={clientRows}
                agreements={agreements}
                date={str(open, "Date")}
                zone={zone}
                next={href()}
              />
            </div>
          </dialog>
        )}
      </>
    );
  }

  if (section === "hours") {
    if (id) {
      const row = id === "new" ? undefined : findRow(entries, id);
      return (
        <>
          {Heading({
            title: row ? "Edit hours" : "Log hours",
            action: (
              <a className="btn secondary" href={back}>
                Back to hours
              </a>
            ),
          })}
          <TimeForm
            r={row}
            employees={roster}
            clients={clientRows}
            employee={employeeId}
            client={query.client}
            date={day}
            zone={zone}
            next={back}
          />
        </>
      );
    }
    const rows = entries
      .filter((row) => {
        const date = str(row, "Date");
        return (
          date >= range.start &&
          date <= range.end &&
          (!employeeId || arr(row, "Employee").includes(employeeId))
        );
      })
      .sort((a, b) => str(b, "Date").localeCompare(str(a, "Date")));
    return (
      <>
        {Heading({
          title: "Hours",
          action: (
            <a className="btn" href={withQuery("/admin/hours/new", range, employeeId)}>
              Log hours
            </a>
          ),
        })}
        <section className="card stack">
          <p>
            {displayDay(range.start)} to {displayDay(range.end)}
          </p>
          <RangeLinks
            base="/admin/hours"
            day={day}
            start={range.start}
            end={range.end}
            employee={employeeId}
          />
          <RangeForm
            start={range.start}
            end={range.end}
            employee={employeeId}
            employees={roster}
          />
          <form action={approveHours}>
            <input type="hidden" name="from" value={range.start} />
            <input type="hidden" name="to" value={range.end} />
            <input type="hidden" name="next" value={back} />
            <button type="submit">Approve all hours</button>
          </form>
          <HourList
            rows={rows}
            employees={roster}
            clients={clientRows}
            next={back}
            empty="No time entries in this period."
          />
        </section>
      </>
    );
  }


  const people = employees.map(rowEmployee);
  const summary = payrollSummary(
    people,
    entries.map(rowEntry),
    shifts.map(rowShift),
    range,
    { prorateSalary: query.prorate === "1" },
  );
  const totals = summary.reduce(
    (sum, line) => ({
      hours: sum.hours + Math.round(line.hours * 100),
      shifts: sum.shifts + line.shiftsWorked,
      out: sum.out + line.daysOut,
      gross: sum.gross + line.grossCents,
    }),
    { hours: 0, shifts: 0, out: 0, gross: 0 },
  );
  const csv = `/api/payroll?from=${range.start}&to=${range.end}`;
  return (
    <>
      {Heading({ title: "Payroll" })}
      <section className="card stack">
        <p>
          {displayDay(range.start)} to {displayDay(range.end)}. Weeks run Monday through Sunday.
        </p>
        <RangeLinks base="/admin/payroll" day={day} start={range.start} end={range.end} />
        <RangeForm start={range.start} end={range.end} />
        <p className="muted">{grossHelp}</p>
        <form className="row" method="get">
          <input type="hidden" name="from" value={range.start} />
          <input type="hidden" name="to" value={range.end} />
          <label className="check">
            <input type="checkbox" name="prorate" value="1" defaultChecked={query.prorate === "1"} />
            Prorate salary for out days
          </label>
          <button>Apply</button>
        </form>
        <div className="row">
          <a className="btn" href={csv + (query.prorate === "1" ? "&prorate=1" : "")}>
            Download payroll CSV
          </a>
          <a className="btn secondary" href={csv + "&detail=1" + (query.prorate === "1" ? "&prorate=1" : "")}>
            Download CSV with details
          </a>
          <form action={approveHours}>
            <input type="hidden" name="from" value={range.start} />
            <input type="hidden" name="to" value={range.end} />
            <input type="hidden" name="next" value={"/admin/payroll?from=" + range.start + "&to=" + range.end + (query.prorate === "1" ? "&prorate=1" : "")} />
            <button type="submit">Approve all hours</button>
          </form>
        </div>
        {summary.length ? (
          <div className="table-wrap">
            <table className="sheet">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th className="num">Pay rate</th>
                  <th className="num">Regular hours</th>
                  <th className="num">Overtime hours</th>
                  <th className="num">Shifts</th>
                  <th className="num">Days worked</th>
                  <th className="num">Days out</th>
                  <th className="num">Gross pay</th>
                </tr>
              </thead>
              <tbody>
                {summary.map((line) => (
                  <tr key={line.employeeId}>
                    <td>
                      <a href={"/admin/employees/" + line.employeeId}>{line.name}</a>
                      {line.payType && <small className="block">{line.payType}</small>}
                    </td>
                    <td className="num">{money(line.payRate)}</td>
                    <td className="num">
                      {line.regularHours.toFixed(2)}
                      {line.unapprovedHours > 0 && (
                        <small className="block">
                          {line.unapprovedHours.toFixed(2)} not approved
                        </small>
                      )}
                    </td>
                    <td className="num">{line.overtimeHours.toFixed(2)}</td>
                    <td className="num">{line.shiftsWorked}</td>
                    <td className="num">{line.daysWorked}</td>
                    <td className="num">{line.daysOut}</td>
                    <td className="num">{money(line.grossCents / 100)}</td>
                  </tr>
                ))}
                <tr>
                  <td>Total</td>
                  <td className="num" />
                  <td className="num">{(totals.hours / 100).toFixed(2)}</td>
                  <td className="num" />
                  <td className="num">{totals.shifts}</td>
                  <td className="num" />
                  <td className="num">{totals.out}</td>
                  <td className="num">{money(totals.gross / 100)}</td>
                </tr>
              </tbody>
            </table>
          </div>
        ) : (
          <p className="empty">
            No employees to include. Add an active employee, or log hours in this period.
          </p>
        )}
      </section>
    </>
  );
}

function rowShiftLite(row: Row) {
  return { status: str(row, "Status"), notes: str(row, "Notes") };
}

function shiftChip(row: Row, employees: Row[], clients: Row[], all: Row[]) {
  const employeeId = arr(row, "Employee")[0] || "";
  const coverShift = all.find(
    (item) =>
      item.id !== row.id &&
      str(item, "Date") === str(row, "Date") &&
      employeeId &&
      linked(item, "Original Employee", employeeId),
  );
  const coverName =
    (coverShift && namesFor(employees, arr(coverShift, "Employee"))) ||
    coverNameFromNote(str(row, "Cover Note"));
  if (shiftIsOut(rowShiftLite(row)))
    return outLabel(str(row, "Out Reason") || outReason(str(row, "Notes")), coverName);
  const originalId = arr(row, "Original Employee")[0];
  const original =
    (originalId && namesFor(employees, [originalId])) ||
    originalNameFromNote(str(row, "Cover Note"));
  const client = namesFor(clients, arr(row, "Client"));
  if (original) return [client, coverLabel(original)].filter(Boolean).join(" · ");
  return [namesFor(employees, arr(row, "Employee")) || "Unassigned", client]
    .filter(Boolean)
    .join(" · ");
}

function ShiftList({
  rows,
  employees,
  clients,
  zone,
  next,
  empty = "No shifts to show.",
}: {
  rows: Row[];
  employees: Row[];
  clients: Row[];
  zone: string;
  next: string;
  empty?: string;
}) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  return (
    <div className="listing">
      {rows.map((row) => {
        const start = formatClock(str(row, "Start Time"), zone);
        const end = formatClock(str(row, "End Time"), zone);
        const out = shiftIsOut(rowShiftLite(row));
        return (
          <div className="listrow" key={row.id}>
            <div>
              <a href={"/admin/schedules/" + row.id}>{displayDay(str(row, "Date"))}</a>
              <small>
                {[
                  namesFor(employees, arr(row, "Employee")) || "Unassigned",
                  namesFor(clients, arr(row, "Client")),
                  start && end ? start + " - " + end : start,
                  out ? outReason(str(row, "Notes")) : "",
                ]
                  .filter(Boolean)
                  .join(" · ")}
              </small>
            </div>
            <Badge s={out ? "Out" : str(row, "Status")} />
          </div>
        );
      })}
    </div>
  );
}

function HourList({
  rows,
  employees,
  clients,
  next,
  empty = "No time entries to show.",
}: {
  rows: Row[];
  employees: Row[];
  clients: Row[];
  next: string;
  empty?: string;
}) {
  if (!rows.length) return <p className="empty">{empty}</p>;
  return (
    <div className="listing">
      {rows.map((row) => (
        <div className="listrow" key={row.id}>
          <div>
            <a
              href={
                "/admin/hours/" +
                row.id +
                (next.startsWith("/admin/hours?") ? next.slice("/admin/hours".length) : "")
              }
            >
              {displayDay(str(row, "Date"))}
            </a>
            <small>
              {[
                namesFor(employees, arr(row, "Employee")) || "Unassigned",
                namesFor(clients, arr(row, "Client")),
                str(row, "Hours") ? str(row, "Hours") + " h" : "",
                str(row, "Notes"),
              ]
                .filter(Boolean)
                .join(" · ")}
            </small>
          </div>
          <Badge s={row.fields.Approved === true ? "Approved" : "Not approved"} />
        </div>
      ))}
    </div>
  );
}
