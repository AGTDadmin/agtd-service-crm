import { requireAdmin } from "@/lib/auth";
import { saveSettings } from "@/app/actions";
import { list, num, str } from "@/lib/db";
import { brand } from "@/lib/brand";
import { formatPhone } from "@/lib/format";
import { emailStatus } from "@/lib/email";
import { squareConfigured } from "@/lib/square";
import { ColorField } from "@/components/color-field";

export const dynamic = "force-dynamic";

export default async function SettingsPage() {
  await requireAdmin();
  const [record] = await list("settings");
  if (!record) throw Error("Create the business Settings record first.");
  const b = await brand();
  const email = emailStatus();
  const square = squareConfigured();
  return (
    <main className="workspace stack" style={{ "--brand": b.color } as React.CSSProperties}>
      <a href="/admin">Back to the office</a>
      <h1>Settings</h1>
      <div className="row">
        <span className="badge">Email: {email.provider}</span>
        {!email.ready && email.provider !== "Console" && (
          <span className="badge" data-status="Overdue">
            Not configured
          </span>
        )}
        <span className="badge" data-status={square ? "Active" : "Overdue"}>
          Square payments: {square ? "Configured" : "Not configured"}
        </span>
      </div>
      <form action={saveSettings} className="card stack">
        <label>
          Business name
          <input name="name" defaultValue={b.name} required />
        </label>
        <label>
          Phone (000-000-0000)
          <input
            name="phone"
            defaultValue={formatPhone(str(record, "Phone"))}
            pattern="[0-9]{3}-[0-9]{3}-[0-9]{4}"
          />
        </label>
        <label>
          Email
          <input name="email" type="email" defaultValue={str(record, "Email")} />
        </label>
        <label>
          Website
          <input name="website" type="url" defaultValue={str(record, "Website")} />
        </label>
        <ColorField value={str(record, "Brand Color") || b.color} />
        <label>
          Invoice prefix
          <input name="prefix" defaultValue={str(record, "Invoice Prefix")} />
        </label>
        <label>
          Default payment terms (days)
          <input
            name="terms"
            type="number"
            min="0"
            max="365"
            defaultValue={
              record.fields["Default Payment Terms Days"] == null
                ? 30
                : num(record, "Default Payment Terms Days")
            }
            required
          />
        </label>
        <label>
          Default tax rate (%)
          <input
            name="tax"
            type="number"
            min="0"
            max="100"
            step=".01"
            defaultValue={Math.round(b.tax * 10000) / 100}
            required
          />
        </label>
        <button>Save settings</button>
      </form>
    </main>
  );
}
