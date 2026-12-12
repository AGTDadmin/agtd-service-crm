import type { ReactNode } from "react";
import { notFound } from "next/navigation";
import { markShiftOut } from "@/app/actions";
import { DayOutForm, EmployeeForm, ShiftForm, TimeForm } from "./staff-forms";
import { Badge } from "./document";
import { arr, idPattern, num, str, type Row } from "@/lib/db";
import { money } from "@/lib/brand";
import { formatPhone } from "@/lib/format";
import { loadStaff, rowEmployee, rowEntry, rowShift } from "@/lib/payroll-data";
import {
  dayOutHelp,
  displayDay,
  grossHelp,
  isDayOut,
  matchingPreset,
  outReason,
  parseRange,
  payrollSummary,
  periodRange,
  shiftLinkHelp,
  type Preset,
} from "@/lib/payroll";
import { today } from "@/lib/schedule";
import { businessZone, formatClock } from "@/lib/zoned";

export const staffSections = {
  employees: "Employees",
  schedules: "Schedules",
  hours: "Hours",
  "days-out": "Days out",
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
    section === "hours"
      ? "/admin/hours"
      : section === "days-out"
        ? "/admin/days-out"
        : "/admin/schedules",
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
            <p className="row">
              <a href={"/admin/schedules/new?employee=" + row.id}>Add shift</a>
              <a href={"/admin/hours/new?employee=" + row.id}>Log hours</a>
              <a href={"/admin/days-out?employee=" + row.id}>Mark a day out</a>
            </p>
          </section>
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
    if (id) {
      const row = id === "new" ? undefined : findRow(shifts, id);
      return (
        <>
          {Heading({
            title: row ? "Edit shift" : "New shift",
            action: (
              <a className="btn secondary" href={back}>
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
            employee={employeeId}
            client={query.client}
            date={day}
            zone={zone}
            next={back}
          />
          </div>
        </>
      );
    }
    const rows = shifts
      .filter((row) => {
        const date = str(row, "Date");
        return (
          date >= range.start &&
          date <= range.end &&
          (!employeeId || arr(row, "Employee").includes(employeeId))
        );
      })
      .sort(
        (a, b) =>
          str(a, "Date").localeCompare(str(b, "Date")) ||
          str(a, "Start Time").localeCompare(str(b, "Start Time")),
      );
    return (
      <>
        {Heading({
          title: "Schedules",
          action: (
            <a className="btn" href={withQuery("/admin/schedules/new", range, employeeId)}>
              Add shift
            </a>
          ),
        })}
        <section className="card stack">
          <p>
            {displayDay(range.start)} to {displayDay(range.end)}. Weeks run Monday through Sunday.
          </p>
          <RangeLinks
            base="/admin/schedules"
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
          <p className="muted">{shiftLinkHelp}</p>
          <ShiftList
            rows={rows}
            employees={roster}
            clients={clientRows}
            zone={zone}
            next={back}
            empty="No shifts in this period."
          />
        </section>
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

  if (section === "days-out") {
    const upcoming = shifts
      .filter((row) => {
        const date = str(row, "Date");
        const status = str(row, "Status");
        return (
          date >= range.start &&
          date <= range.end &&
          !isDayOut(str(row, "Notes")) &&
          (status === "Draft" || status === "Published") &&
          (!employeeId || arr(row, "Employee").includes(employeeId))
        );
      })
      .sort((a, b) => str(a, "Date").localeCompare(str(b, "Date")));
    const recorded = shifts
      .filter((row) => {
        const date = str(row, "Date");
        return (
          date >= range.start &&
          date <= range.end &&
          isDayOut(str(row, "Notes")) &&
          (!employeeId || arr(row, "Employee").includes(employeeId))
        );
      })
      .sort((a, b) => str(b, "Date").localeCompare(str(a, "Date")));
    return (
      <>
        {Heading({ title: "Days out" })}
        <div className="stack">
        <p className="muted">{dayOutHelp}</p>
        <h2>Mark a day out</h2>
        <DayOutForm
          employees={roster}
          clients={clientRows}
          employee={employeeId}
          date={day}
          next={back}
        />
        <section className="card stack">
          <h2>Scheduled shifts</h2>
          <p>Mark a published or draft shift out without leaving this page.</p>
          <RangeLinks
            base="/admin/days-out"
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
          {upcoming.length ? (
            upcoming.map((row) => (
              <div className="listrow" key={row.id}>
                <div>
                  <a href={"/admin/schedules/" + row.id}>{displayDay(str(row, "Date"))}</a>
                  <small>
                    {[
                      namesFor(roster, arr(row, "Employee")) || "Unassigned",
                      namesFor(clientRows, arr(row, "Client")),
                      str(row, "Status"),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
                  </small>
                </div>
                <form action={markShiftOut} className="inline-form">
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="next" value={back} />
                  <label>
                    Out reason
                    <input name="reason" required maxLength={500} />
                  </label>
                  <button className="secondary">Mark out</button>
                </form>
              </div>
            ))
          ) : (
            <p className="empty">No open shifts in this period.</p>
          )}
        </section>
        <section className="card">
          <h2>Recorded days out</h2>
          {recorded.length ? (
            <div className="listing">
              {recorded.map((row) => (
                <div className="listrow" key={row.id}>
                  <div>
                    <a href={"/admin/schedules/" + row.id}>{displayDay(str(row, "Date"))}</a>
                    <small>
                      {[
                        namesFor(roster, arr(row, "Employee")) || "Unassigned",
                        outReason(str(row, "Notes")),
                      ]
                        .filter(Boolean)
                        .join(" · ")}
                    </small>
                  </div>
                  <Badge s="Out" />
                </div>
              ))}
            </div>
          ) : (
            <p className="empty">No days out in this period.</p>
          )}
        </section>
        </div>
      </>
    );
  }

  const people = employees.map(rowEmployee);
  const summary = payrollSummary(
    people,
    entries.map(rowEntry),
    shifts.map(rowShift),
    range,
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
        <div className="row">
          <a className="btn" href={csv}>
            Download payroll CSV
          </a>
          <a className="btn secondary" href={csv + "&detail=1"}>
            Download CSV with details
          </a>
        </div>
        {summary.length ? (
          <div className="table-wrap">
            <table className="sheet">
              <thead>
                <tr>
                  <th>Employee</th>
                  <th className="num">Pay rate</th>
                  <th className="num">Worked hours</th>
                  <th className="num">Shifts worked</th>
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
                      {line.hours.toFixed(2)}
                      {line.unapprovedHours > 0 && (
                        <small className="block">
                          {line.unapprovedHours.toFixed(2)} not approved
                        </small>
                      )}
                    </td>
                    <td className="num">{line.shiftsWorked}</td>
                    <td className="num">{line.daysOut}</td>
                    <td className="num">
                      {money(line.grossCents / 100)}
                      {line.payType === "Salary" && line.hours > 0 && line.grossCents === 0 && (
                        <small className="block">Add a pay rate snapshot on the time entry.</small>
                      )}
                    </td>
                  </tr>
                ))}
                <tr>
                  <td>Total</td>
                  <td className="num" />
                  <td className="num">{(totals.hours / 100).toFixed(2)}</td>
                  <td className="num">{totals.shifts}</td>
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
        const out = isDayOut(str(row, "Notes"));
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
            <div className="stack">
              <Badge s={out ? "Out" : str(row, "Status")} />
              {!out && (str(row, "Status") === "Draft" || str(row, "Status") === "Published") && (
                <form action={markShiftOut} className="inline-form">
                  <input type="hidden" name="id" value={row.id} />
                  <input type="hidden" name="next" value={next} />
                  <label>
                    Out reason
                    <input name="reason" required maxLength={500} />
                  </label>
                  <button className="secondary">Mark out</button>
                </form>
              )}
            </div>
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
