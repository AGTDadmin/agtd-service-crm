import { saveEmployee, saveShift, saveTime } from "@/app/actions";
import { Input, Select } from "./forms";
import { arr, flag, num, str, type Row } from "@/lib/db";
import { formatPhone } from "@/lib/format";
import { isDayOut, outReason } from "@/lib/payroll";
import { employeeStates, loginRoles, outReasons, payTypes, shiftStates } from "@/lib/schema";
import { isoToZonedInput } from "@/lib/zoned";

const empty: Row = { id: "", fields: {} };

function Notes({ value }: { value?: string }) {
  return (
    <label>
      Notes
      <textarea name="notes" defaultValue={value} />
    </label>
  );
}

function PersonChoice({
  label,
  name,
  people,
  value,
  required = false,
}: {
  label: string;
  name: string;
  people: Row[];
  value?: string;
  required?: boolean;
}) {
  return (
    <label>
      {label}
      <select name={name} required={required} defaultValue={value || ""}>
        <option value="">{required ? `Choose ${label.toLowerCase()}` : "None"}</option>
        {people.map((person) => (
          <option key={person.id} value={person.id}>
            {str(person, "Name")}
          </option>
        ))}
      </select>
    </label>
  );
}

export function EmployeeForm({ r = empty }: { r?: Row }) {
  return (
    <form action={saveEmployee} className="card stack">
      <input type="hidden" name="id" value={r.id} />
      <div className="grid2">
        <Input label="Name" name="name" value={str(r, "Name")} required />
        <Select
          label="Status"
          name="status"
          options={employeeStates}
          value={str(r, "Status") || "Active"}
        />
        <Input label="Role" name="role" value={str(r, "Role")} />
        <Select
          label="Pay type"
          name="payType"
          options={payTypes}
          value={str(r, "Pay Type") || "Hourly"}
        />
        <Input
          label="Pay rate ($)"
          name="payRate"
          type="number"
          min="0"
          step=".01"
          value={r.id ? num(r, "Pay Rate") : ""}
          required
        />
        <Input
          label="Phone (000-000-0000)"
          name="phone"
          type="tel"
          pattern="[0-9]{3}-[0-9]{3}-[0-9]{4}"
          value={formatPhone(str(r, "Phone"))}
        />
        <Input label="Email" name="email" type="email" value={str(r, "Email")} />
        <Input label="Hire date" name="hireDate" type="date" value={str(r, "Hire Date")} />
      </div>
      <Notes value={str(r, "Notes")} />
      <div className="grid2">
        <Select
          label="Office login"
          name="loginEnabled"
          options={["no", "yes"]}
          value={flag(r, "Login Enabled") ? "yes" : "no"}
        />
        <label>
          Login role
          <select name="loginRole" defaultValue={str(r, "Login Role")}>
            <option value="">None</option>
            {loginRoles.map((role) => (
              <option key={role}>{role}</option>
            ))}
          </select>
        </label>
        <Input
          label="New office password"
          name="password"
          type="password"
          autoComplete="new-password"
        />
        <Input
          label="Crew PIN (4 to 6 digits)"
          name="pin"
          type="password"
          inputMode="numeric"
          pattern="[0-9]{4,6}"
          autoComplete="new-password"
        />
        <Select
          label="Clear PIN"
          name="clearPin"
          options={["no", "yes"]}
          value="no"
        />
      </div>
      <p className="muted">
        {str(r, "PIN Hash") ? "A crew PIN is set." : "No crew PIN yet."}{" "}
        {str(r, "Password Hash") ? "An office password is set." : "No office password yet."} Leave the password and PIN blank to keep them.
        You can turn office login on without a password, then open the employee
        and press Create password link so they can choose their own.
      </p>
      <button>Save employee</button>
    </form>
  );
}

export function ShiftForm({
  r = empty,
  employees,
  clients,
  agreements = [],
  employee,
  client,
  date,
  zone,
  next,
}: {
  r?: Row;
  employees: Row[];
  clients: Row[];
  agreements?: Row[];
  employee?: string;
  client?: string;
  date: string;
  zone: string;
  next: string;
}) {
  const out = str(r, "Status") === "Out" || isDayOut(str(r, "Notes"));
  const reason = str(r, "Out Reason") || outReason(str(r, "Notes"));
  return (
    <form action={saveShift} className="card stack">
      <input type="hidden" name="id" value={r.id} />
      <input type="hidden" name="next" value={next} />
      <div className="grid2">
        <PersonChoice
          label="Assigned cleaner"
          name="employee"
          people={employees}
          value={arr(r, "Employee")[0] || employee}
        />
        <PersonChoice
          label="Client"
          name="client"
          people={clients}
          value={arr(r, "Client")[0] || client}
        />
        <label>
          Agreement
          <select name="agreement" defaultValue={arr(r, "Agreement")[0] || ""}>
            <option value="">None</option>
            {agreements.map((item) => (
              <option key={item.id} value={item.id}>
                {str(item, "Name")}
              </option>
            ))}
          </select>
        </label>
        <Input label="Date" name="date" type="date" value={str(r, "Date") || date} required />
        <Select
          label="Status"
          name="status"
          options={shiftStates}
          value={out ? "Out" : str(r, "Status") || "Published"}
        />
        <label>
          Out reason
          <select name="reason" defaultValue={outReasons.includes(reason as (typeof outReasons)[number]) ? reason : ""}>
            <option value="">Not out</option>
            {outReasons.map((item) => (
              <option key={item}>{item}</option>
            ))}
          </select>
        </label>
        <PersonChoice label="Covering cleaner" name="cover" people={employees} />
        <Input
          label={`Start (${zone})`}
          name="start"
          type="datetime-local"
          value={isoToZonedInput(str(r, "Start Time"), zone)}
        />
        <Input
          label={`End (${zone})`}
          name="end"
          type="datetime-local"
          value={isoToZonedInput(str(r, "End Time"), zone)}
        />
      </div>
      <label className="check">
        <input type="checkbox" name="out" defaultChecked={out} />
        Mark cleaner out for this shift
      </label>
      <p className="muted">
        Out shifts are unpaid. Choose a covering cleaner to put the visit on their schedule with a covering badge.
      </p>
      <Notes value={str(r, "Notes")} />
      <button>Save shift</button>
    </form>
  );
}

export function TimeForm({
  r = empty,
  employees,
  clients,
  employee,
  client,
  date,
  zone,
  next,
}: {
  r?: Row;
  employees: Row[];
  clients: Row[];
  employee?: string;
  client?: string;
  date: string;
  zone: string;
  next: string;
}) {
  return (
    <form action={saveTime} className="card stack">
      <input type="hidden" name="id" value={r.id} />
      <input type="hidden" name="next" value={next} />
      <div className="grid2">
        <PersonChoice
          label="Employee"
          name="employee"
          people={employees}
          value={arr(r, "Employee")[0] || employee}
          required
        />
        <PersonChoice
          label="Client"
          name="client"
          people={clients}
          value={arr(r, "Client")[0] || client}
        />
        <Input label="Date" name="date" type="date" value={str(r, "Date") || date} required />
        <Input
          label="Hours"
          name="hours"
          type="number"
          min="0"
          step=".01"
          value={r.id ? num(r, "Hours") : ""}
        />
        <Input
          label={`Clock in (${zone})`}
          name="clockIn"
          type="datetime-local"
          value={isoToZonedInput(str(r, "Clock In"), zone)}
        />
        <Input
          label={`Clock out (${zone})`}
          name="clockOut"
          type="datetime-local"
          value={isoToZonedInput(str(r, "Clock Out"), zone)}
        />
        <Input
          label="Pay rate snapshot ($)"
          name="rate"
          type="number"
          min="0"
          step=".01"
          placeholder="Uses hourly pay rate if blank"
          value={r.id && num(r, "Pay Rate Snapshot") ? num(r, "Pay Rate Snapshot") : ""}
        />
      </div>
      <label className="check">
        <input type="checkbox" name="approved" defaultChecked={r.fields.Approved === true} />
        Approved for payroll
      </label>
      <Notes value={str(r, "Notes")} />
      <button>Save hours</button>
    </form>
  );
}
