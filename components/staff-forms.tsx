import { saveDayOut, saveEmployee, saveShift, saveTime } from "@/app/actions";
import { Input, Select } from "./forms";
import { arr, num, str, type Row } from "@/lib/db";
import { formatPhone } from "@/lib/format";
import { isDayOut, outReason } from "@/lib/payroll";
import { employeeStates, payTypes, shiftStates } from "@/lib/schema";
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
      <button>Save employee</button>
    </form>
  );
}

export function ShiftForm({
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
  const out = isDayOut(str(r, "Notes"));
  return (
    <form action={saveShift} className="card stack">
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
        <Select
          label="Status"
          name="status"
          options={shiftStates}
          value={str(r, "Status") || "Published"}
        />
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
        Employee is out this shift
      </label>
      <Input label="Out reason" name="reason" value={outReason(str(r, "Notes"))} />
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

export function DayOutForm({
  employees,
  clients,
  employee,
  date,
  next,
}: {
  employees: Row[];
  clients: Row[];
  employee?: string;
  date: string;
  next: string;
}) {
  return (
    <form action={saveDayOut} className="card stack">
      <input type="hidden" name="next" value={next} />
      <div className="grid2">
        <PersonChoice
          label="Employee"
          name="employee"
          people={employees}
          value={employee}
          required
        />
        <Input label="Date" name="date" type="date" value={date} required />
        <PersonChoice label="Client" name="client" people={clients} />
        <Input label="Reason" name="reason" required />
      </div>
      <button>Mark day out</button>
    </form>
  );
}
