import { requireAdmin } from "@/lib/auth";
import { saveSettings } from "@/app/actions";
import { disconnectEmail, saveAutoInvoice } from "@/app/email-actions";
import { list, num, str } from "@/lib/db";
import { brand } from "@/lib/brand";
import { formatPhone } from "@/lib/format";
import { connectedBannerCopy, microsoftReasonCopy } from "@/lib/mail-copy";
import { mailboxStatus } from "@/lib/mailbox";
import { businessMailbox, microsoftConfigured } from "@/lib/microsoft";
import { securityLabels } from "@/lib/mail-presets";
import { encryptionReady } from "@/lib/secret-box";
import { ColorField } from "@/components/color-field";
import { ConfirmButton } from "@/components/confirm-button";
import { EmailConnect } from "@/components/email-connect";
import { OfficeShell } from "@/components/office-shell";

export const dynamic = "force-dynamic";

export default async function SettingsPage({
  searchParams,
}: {
  searchParams: Promise<{ email?: string; reason?: string }>;
}) {
  await requireAdmin();
  const [record] = await list("settings");
  if (!record) throw Error("Create the business Settings record first.");
  const b = await brand();
  const email = mailboxStatus();
  const query = await searchParams;
  const connected = email.state === "connected";
  const saved = query.email === "connected" && connected;
  const microsoftNote = microsoftReasonCopy(query.reason);
  const microsoftReady = microsoftConfigured() && encryptionReady();
  return (
    <OfficeShell current="/settings">
      <div className="stack">
        <h1>Settings</h1>
        <div className="row">
          {connected ? (
            <span className="badge">Email connected: {email.email}</span>
          ) : email.state === "reauth" ? (
            <span className="badge" data-status="Overdue">
              Sign in again
            </span>
          ) : email.state === "locked" ? (
            <span className="badge" data-status="Overdue">
              Email locked
            </span>
          ) : (
            <span className="badge" data-status="Overdue">
              Email not connected
            </span>
          )}
        </div>
        {saved && (
          <p className="banner good" role="status">
            {connectedBannerCopy}
          </p>
        )}
        <section className="card stack">
          <h2>Connect email</h2>
          <p className="muted">
            Sign in with Microsoft as {businessMailbox}. Quotes, invoices, and help questions send from that mailbox. The sign-in is stored encrypted on the server.
          </p>
          {microsoftNote && (
            <p className={query.reason === "consent" ? "banner good" : "banner bad"} role="status">
              {microsoftNote}
            </p>
          )}
          {(connected || email.state === "reauth") && (
            <div className="stack">
              <p>
                {email.state === "reauth" ? "Previously connected as " : "Connected as "}
                {email.fromName}, {email.email}.
              </p>
              {email.method === "microsoft" ? (
                <p className="muted">Signed in with Microsoft.</p>
              ) : (
                <>
                  <p className="muted">
                    {email.presetName}. Outgoing {email.smtpHost}, port {email.smtpPort}, {securityLabels[email.security]}.
                  </p>
                  <p>
                    Password: <span aria-label="Password saved">••••••••</span>
                  </p>
                  <p className="muted">The password stays on the server. It is not sent back to this browser.</p>
                </>
              )}
              {email.method === "microsoft" &&
                email.email.toLowerCase() !== businessMailbox && (
                  <p className="banner">
                    This is not {businessMailbox}. Mail will send from the address above until you sign in with the business mailbox.
                  </p>
                )}
              {email.state === "reauth" && (
                <p className="banner bad" role="status">
                  Microsoft sign-in expired. Press Sign in with Microsoft again to send email.
                </p>
              )}
              <ConfirmButton
                action={disconnectEmail}
                fields={{}}
                label="Disconnect"
                message="Disconnect this mailbox? Quotes and invoices will not be emailed until you connect again."
                secondary
              />
            </div>
          )}
          {email.state === "locked" && (
            <p className="banner bad" role="status">
              Email is saved but the server could not unlock it. Check EMAIL_ENCRYPTION_KEY, then try again.
            </p>
          )}
          {microsoftReady ? (
            <a className="btn" href="/api/email/microsoft/start">
              Sign in with Microsoft
            </a>
          ) : (
            <p className="banner bad" role="status">
              Microsoft sign-in is not set up on the server yet. Add MS_CLIENT_ID, MS_CLIENT_SECRET, MS_REDIRECT_URI, and EMAIL_ENCRYPTION_KEY, then restart.
            </p>
          )}
          <details className="guide">
            <summary>Other email / SMTP</summary>
            <div className="guide-body">
              <p className="muted">
                Use this only if Microsoft sign-in is not available. GoDaddy Microsoft 365 often has SMTP AUTH turned off.
              </p>
              <EmailConnect
                preset={email.method === "smtp" ? email.preset : "m365"}
                fromName={email.fromName || b.name}
                email={email.email || str(record, "Email") || businessMailbox}
                keyReady={encryptionReady()}
              />
            </div>
          </details>
        </section>
        <form action={saveAutoInvoice} className="card stack">
          <h2>Recurring invoices</h2>
          <label className="check">
            <input type="checkbox" name="autoInvoice" defaultChecked={email.autoInvoice} />
            Automatically email recurring invoices
          </label>
          <p className="muted">
            Leave this off until a test invoice looks right. The daily job still creates one draft per agreement and period. It emails that draft only when this is on and email is connected.
          </p>
          <button className="secondary">Save invoicing</button>
        </form>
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
      </div>
    </OfficeShell>
  );
}
