import { saveClient, saveAgreement, createDocument } from "@/app/actions";
import { weekdays, clientStates, agreementStates } from "@/lib/schema";
import { frequencies, today, addDays } from "@/lib/schedule";
import { arr, str, num, type Row } from "@/lib/db";
import { formatPhone } from "@/lib/format";
import { randomToken } from "@/lib/auth";
import { Editor } from "./editor";
export function Input({
  label,
  name,
  value = "",
  type = "text",
  required = false,
  ...rest
}: {
  label: string;
  name: string;
  value?: string | number;
  type?: string;
  required?: boolean;
  step?: string;
  min?: string;
  max?: string;
  pattern?: string;
  placeholder?: string;
}) {
  return (
    <label>
      {label}
      <input
        name={name}
        type={type}
        defaultValue={value}
        required={required}
        {...rest}
      />
    </label>
  );
}
export function Select({
  label,
  name,
  value,
  options,
}: {
  label: string;
  name: string;
  value?: string;
  options: readonly string[];
}) {
  return (
    <label>
      {label}
      <select name={name} defaultValue={value}>
        {options.map((x) => (
          <option key={x}>{x}</option>
        ))}
      </select>
    </label>
  );
}
function Notes({
  label = "Notes",
  name = "notes",
  value = "",
}: {
  label?: string;
  name?: string;
  value?: string;
}) {
  return (
    <label>
      {label}
      <textarea name={name} defaultValue={value} />
    </label>
  );
}
const empty: Row = { id: "", fields: {} };
function ClientChoice({ clients, value }: { clients: Row[]; value?: string }) {
  return (
    <label>
      Client
      <select name="client" required defaultValue={value || ""}>
        <option value="">Choose a client</option>
        {clients.map((r) => (
          <option key={r.id} value={r.id}>
            {str(r, "Name")}
          </option>
        ))}
      </select>
    </label>
  );
}
export function ClientForm({ r = empty }: { r?: Row }) {
  return (
    <form action={saveClient} className="card stack">
      <input type="hidden" name="id" value={r.id} />
      <div className="grid2">
        <Input
          label="Client name"
          name="name"
          value={str(r, "Name")}
          required
        />
        <Select
          label="Status"
          name="status"
          options={clientStates}
          value={str(r, "Status")}
        />
        <Input
          label="Contact name"
          name="contact"
          value={str(r, "Contact Name")}
        />
        <Input
          type="email"
          label="Email"
          name="email"
          value={str(r, "Email")}
        />
        <Input
          type="tel"
          label="Phone (000-000-0000)"
          name="phone"
          pattern="[0-9]{3}-[0-9]{3}-[0-9]{4}"
          value={formatPhone(str(r, "Phone"))}
        />
      </div>
      <Notes
        label="Service address"
        name="service"
        value={str(r, "Service Address")}
      />
      <Notes
        label="Billing address"
        name="billing"
        value={str(r, "Billing Address")}
      />
      <Notes value={str(r, "Notes")} />
      <button>Save client</button>
    </form>
  );
}
export function AgreementForm({
  r = empty,
  items,
  clients,
  client,
}: {
  r?: Row;
  items: Row[];
  clients: Row[];
  client?: string;
}) {
  return (
    <form action={saveAgreement} className="card stack">
      <input type="hidden" name="id" value={r.id} />
      <div className="grid2">
        <Input
          label="Agreement name"
          name="name"
          value={str(r, "Name")}
          required
        />
        <ClientChoice clients={clients} value={arr(r, "Client")[0] || client} />
        <Select
          label="Status"
          name="status"
          options={agreementStates}
          value={str(r, "Status")}
        />
        <Input
          label="Price per billing period ($)"
          type="number"
          min="0"
          step=".01"
          name="price"
          value={num(r, "Price")}
          required
        />
        <Select
          label="Billing frequency"
          options={frequencies}
          name="frequency"
          value={str(r, "Billing Frequency")}
        />
        <Input
          label="Visits per billing period"
          type="number"
          min="0"
          name="visits"
          value={num(r, "Visits Per Period")}
        />
        {(
          [
            ["Start date", "start", "Start Date"],
            ["Next invoice date", "next", "Next Invoice Date"],
            ["End date", "end", "End Date"],
          ] as const
        ).map(([label, name, k]) => (
          <Input
            key={name}
            type="date"
            label={label}
            name={name}
            value={str(r, k) || (name === "end" ? "" : today())}
            required={name !== "end"}
          />
        ))}
      </div>
      <fieldset>
        <legend>Service days</legend>
        <div className="row">
          {weekdays.map((day) => (
            <label key={day} className="check">
              <input
                type="checkbox"
                name="days"
                value={day}
                defaultChecked={arr(r, "Service Days").includes(day)}
              />
              {day}
            </label>
          ))}
        </div>
      </fieldset>
      <Notes value={str(r, "Notes")} />
      <Editor
        items
        initial={items
          .sort((a, b) => num(a, "Sort Order") - num(b, "Sort Order"))
          .map((l) => ({
            id: l.id,
            description: str(l, "Description"),
            frequency: str(l, "Frequency"),
            area: str(l, "Area"),
            quantity: "",
            price: "",
          }))}
      />
      <button>Save agreement</button>
    </form>
  );
}
export function DocForm({
  kind,
  clients,
  client,
  tax,
  terms,
}: {
  kind: "quotes" | "invoices";
  clients: Row[];
  client?: string;
  tax: number;
  terms: number;
}) {
  const quote = kind === "quotes";
  return (
    <form className="card stack" action={createDocument}>
      <input type="hidden" name="kind" value={kind} />
      <input type="hidden" name="request" value={randomToken()} />
      <div className="grid2">
        <ClientChoice clients={clients} value={client} />
        {quote ? (
          <Input label="Quote title" name="title" required />
        ) : (
          <input type="hidden" name="title" value="" />
        )}
        <Input
          label="Issue date"
          type="date"
          name="issue"
          value={today()}
          required
        />
        <Input
          label={quote ? "Valid until" : "Due date"}
          type="date"
          name="until"
          value={addDays(today(), terms)}
          required
        />
        <Input
          label="Tax rate (%)"
          type="number"
          min="0"
          max="100"
          step=".01"
          name="tax"
          value={Math.round(tax * 10000) / 100}
        />
        {quote ? (
          <Select
            label="Proposed billing frequency"
            options={frequencies}
            name="frequency"
          />
        ) : (
          <input type="hidden" name="frequency" value="Monthly" />
        )}
        {quote ? (
          <input type="hidden" name="pay" value="" />
        ) : (
          <Input label="Pay link" type="url" name="pay" />
        )}
      </div>
      <Editor />
      {quote ? <Notes /> : <input type="hidden" name="notes" value="" />}
      <button>Save draft</button>
    </form>
  );
}
