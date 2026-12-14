# Service CRM · Phase 1

A single-owner service office for tracking clients, cleaning or service checklists, proposals, invoices and payments. Each deployment uses one Airtable base and a separate domain. The same Docker image can serve different businesses.

## First deployment

The verified first-client base is `app09Vd6W9vHavLdU`. Its logo file is `deploy/first-client/logo.png`, an example asset, not an image default. Copy that file to `./branding/logo.png` on the server and copy the values from `deploy/first-client.env.example` into that deployment's `.env.runtime`. The example is optional for all other deployments. `./branding` is mounted at `/branding` and is not copied into the image. Uploaded Settings.Logo takes priority over the mounted image. Settings.Business Name and Settings.Brand Color take priority over BUSINESS_NAME and BRAND_COLOR. Website, phone, and email come from Settings. Set Default Payment Terms Days, Default Tax Rate, and Invoice Prefix there. Blank terms default to 30 days, blank tax to zero. In the Airtable percent field, enter 8.25 to mean 8.25 percent. The API stores 0.0825, and the app converts that for forms and writes. Phone numbers are shown as 334-246-1179. Customer documents show the business name, phone, email, and website only. They do not include a business street address. The service address on a quote or invoice is the customer's service location.

| Table | First deployment ID |
|---|---|
| Settings | tblKV6DPDqPaXBMZa |
| Clients | tblQzZ9QLgqdf5G0x |
| Service Agreements | tbl54O8gVwt0mWsOJ |
| Agreement Items | tbljtOJd3V8MgIIMg |
| Quotes | tblQrFI5pvL8MqRxY |
| Quote Lines | tblvE1n2CXja0j5OF |
| Invoices | tblPO10460oqStqs4 |
| Invoice Lines | tblEUD7to7TD2WDjL |
| Employees | tblDWh6fo7xdp3DCj |
| Time Entries | tbljECWRuiB4XAF8A |
| Shifts | tblgwSCcWLMPeE08H |
| Expenses | tblTbOAnEpFdxGN2s |

The REST adapter uses exact table names so a copied base works with new IDs. Edit lib/schema.ts to map a renamed table or field. Keep the original primary formulas, rollups and reciprocal fields, especially Quotes.Converted Agreement and the reciprocal Service Agreements.Quotes. This app creates no tables or sample records. It never writes formula, rollup, or autonumber fields. When Settings.Invoice Prefix is set, customer-facing invoice numbers use that prefix plus Invoice Number. When it is blank, they use Invoices.Label. On the verified base that formula is INV- plus the autonumber. Screen totals and PDF totals are calculated from quantity, unit price, tax rate, and amount paid. Formula money fields are only a fallback when a document has no lines.

## Deploy to an Ubuntu host

1. Install Docker Engine and the Docker Compose plugin 2.30 or newer. Clone the repository into a separate directory for each tenant. Choose a different Compose project name and loopback port for each one.
2. Copy `.env.runtime.example` to `.env.runtime`, set mode 600, and fill in the app environment. Copy `.env.example` to `.env` and set HOST_PORT only. Compose interpolates `.env` before the container starts, so a bcrypt hash in that file is rewritten and Compose warns that a variable is not set. `.env.runtime` is loaded with `format: raw` and is not interpolated. Create an Airtable personal access token with data.records:read and data.records:write scoped to the one base. Set APP_URL to the public HTTPS origin with no trailing path. Set ADMIN_EMAIL to the owner's email. Generate SESSION_SECRET, CRON_SECRET, and EMAIL_ENCRYPTION_KEY separately using `openssl rand -hex 32`. Put EMAIL_ENCRYPTION_KEY in `.env.runtime`. Add MS_CLIENT_ID, MS_CLIENT_SECRET, and MS_REDIRECT_URI to `.env.runtime` as well. For this office, MS_REDIRECT_URI is `https://crm.cleaninglagrange.com/api/email/microsoft/callback`. Do not put the Microsoft client secret in `.env`. Do not rotate SESSION_SECRET while a cron run is active.
3. Generate ADMIN_PASSWORD_HASH using the command below from a checkout with Node 20 and `npm ci`. It prompts silently and passes the password through standard input. Paste the bcrypt result into the raw Compose env file unchanged, without quotes. Do not put credentials in source control.
4. Set HOST_PORT in `.env` when launching. Start with `docker compose -p cleaning-office up -d --build`. The container serves `GET /api/health` and Compose uses that for its health check. Inspect `docker compose -p cleaning-office logs --tail=50 web`. Configure your HTTPS reverse proxy to forward the tenant's domain to 127.0.0.1:3011 and preserve the public Host header for Next server actions. The published port is bound to loopback. Sign-in allows 10 failures per 10 minutes for the client IP and for the email address. The IP is the last X-Forwarded-For value, which is correct for one reverse proxy on the host. Disable request-path/query logging for /share and /api/document. Expose HTTPS externally. Production session cookies require HTTPS. A named volume `crm-data` is mounted at `/app/data` for the encrypted mailbox and any saved help questions.
5. Sign in at /login. Complete real business contact details in Settings. Open Connect email and press Sign in with Microsoft. Choose info@cleaninglagrange.com. Leave Automatically email recurring invoices off until a draft looks right. Other email / SMTP remains available if Microsoft sign-in cannot be used. Configure the scheduler below. Test a customer send in a separate development base before turning that switch on.

### Register the Microsoft Entra app

The business mailbox is info@cleaninglagrange.com on Microsoft 365 bought through GoDaddy. Microsoft is retiring password sign-in for SMTP, and GoDaddy tenants often leave SMTP AUTH off, so the office uses Sign in with Microsoft. The app sends with Microsoft Graph as the signed-in mailbox. Register the app before that button will work.

1. Open the Microsoft Entra admin center at https://entra.microsoft.com or the Azure portal at https://portal.azure.com. Use an account that is allowed to register applications. That can be a Global Admin of the GoDaddy Microsoft 365 tenant, if that tenant can open Entra. It can also be a different tenant you control, if you register a multi-tenant app and then grant consent in the GoDaddy tenant.
2. Go to Identity, Applications, App registrations, New registration.
3. Name the app Cleaning Lagrange CRM.
4. Choose who can use it. Use Accounts in any organizational directory (multitenant) when the app is registered outside the GoDaddy tenant. Use Accounts in this organizational directory only (single tenant) when you are registering the app inside the GoDaddy tenant itself. A single-tenant app in some other tenant cannot sign in info@cleaninglagrange.com.
5. Under Redirect URI, choose the platform Web. Enter `https://crm.cleaninglagrange.com/api/email/microsoft/callback`. The platform must be Web because the server holds the client secret. Do not choose Single-page application.
6. Register the app. Copy the Application (client) ID into MS_CLIENT_ID in `.env.runtime`.
7. Open Certificates & secrets, New client secret. Copy the secret Value once, as soon as it is shown, into MS_CLIENT_SECRET in `.env.runtime`. Set MS_REDIRECT_URI to the same redirect URI. Do not commit these values, do not paste them into chat, and do not put them in `.env`.
8. Open API permissions, Add a permission, Microsoft Graph, Delegated permissions. Add Mail.Send and User.Read. The sign-in also requests offline_access so the office can renew access without asking every time. Add offline_access too if it is listed under OpenId permissions. Delegated Mail.Send lets the app send as the person who signed in, which must be info@cleaninglagrange.com.
9. If Grant admin consent is available on that page, grant it for the tenant you are in.
10. A GoDaddy-federated tenant often disables user consent. A Global Admin of the GoDaddy Microsoft 365 tenant then has to approve the app before the mailbox can sign in. Sign in as that admin and open this address, replacing the client id with the Application (client) ID. Do not put the client secret in the address.

```text
https://login.microsoftonline.com/organizations/adminconsent?client_id=YOUR_CLIENT_ID&redirect_uri=https://crm.cleaninglagrange.com/api/email/microsoft/callback
```

11. Approve the requested permissions. The CRM opens Settings and says admin consent was granted. Then press Sign in with Microsoft and choose info@cleaninglagrange.com, not a different admin account. If Entra is hard to open on the GoDaddy plan, the consent address above is enough. The Global Admin must be the one who opens it.
12. Restart the container with `docker compose up -d --build` after the three Microsoft values and EMAIL_ENCRYPTION_KEY are in `.env.runtime`. In Settings, Sign in with Microsoft. The page shows the connected address and Disconnect. It does not show the refresh token. If the sign-in later expires, Settings says to press Sign in with Microsoft again.

### Move an existing server off interpolated `.env`

Run this in the deployment directory after `git pull`, and before `docker compose up`. It keeps the container's environment values, moves them out of Compose interpolation, and appends EMAIL_ENCRYPTION_KEY to `.env.runtime` when that key is not already set. Replace the directory, Compose project name, and HOST_PORT fallback with the values this deployment already uses. The openssl line writes the key into the file and does not print it.

```bash
cd /srv/cleaning-office
git pull
if [ ! -f .env.runtime ]; then
  cp .env .env.runtime
  chmod 600 .env.runtime
fi
host_port=$(grep -E '^HOST_PORT=' .env.runtime | head -n 1 | cut -d= -f2-)
if [ -z "$host_port" ]; then
  host_port=$(grep -E '^HOST_PORT=' .env | head -n 1 | cut -d= -f2-)
fi
if [ -z "$host_port" ]; then
  host_port=3011
fi
printf 'HOST_PORT=%s\n' "$host_port" > .env
chmod 600 .env
if ! grep -q '^EMAIL_ENCRYPTION_KEY=[0-9a-fA-F]\{64\}$' .env.runtime; then
  printf '\nEMAIL_ENCRYPTION_KEY=%s\n' "$(openssl rand -hex 32)" >> .env.runtime
fi
docker compose -p cleaning-office up -d --build
```

```bash
read -rsp 'Admin password: ' crm_password
echo
printf '%s' "$crm_password" | node -e 'let s="";process.stdin.on("data",d=>s+=d);process.stdin.on("end",()=>console.log(require("bcryptjs").hashSync(s,12)))'
unset crm_password
```

### Scheduler

Install this daily line in the deployment owner's crontab, replacing the working directory and Compose project name. The command reads the secret inside the container. Run it once without the five schedule fields to check immediately. Use a separate entry per deployment. Configure the host timezone if the hour matters. Agreement dates are interpreted in BUSINESS_TIMEZONE (default America/New_York).

```cron
5 6 * * * cd /srv/cleaning-office && docker compose -p cleaning-office exec -T web node -e 'fetch("http://127.0.0.1:3000/api/cron/run-invoices",{method:"POST",headers:{"x-cron-secret":process.env.CRON_SECRET}}).then(async r=>{console.log(await r.text());if(!r.ok)process.exitCode=1}).catch(()=>{process.exitCode=1})'
```

The endpoint also accepts the literal CRON_SECRET header. A partial failure returns 503 with affected record IDs. Correct missing client emails or configuration, then rerun. The queue spaces Airtable calls by at least 215 ms, paginates results, and backs off for at least 30 seconds after throttling. One process owns each base; do not run clustered replicas or a separate worker pointing at that base. Other API consumers share Airtable's per-base limit.

## How billing works

- One invoice per agreement and period start. Overlapping admin and cron actions are serialized. The worker searches existing occurrences and uses a stable, secret-derived public token for atomic Airtable draft upsert. It completes a missing line, sends the document and only then advances the schedule. Previously sent invoices survive a failed schedule update. Do not manually remove period identifiers during recovery.
- Billing is in advance, with one line for the full period price. Catch-up bills each missed period separately, issued on the run date. Terms are calendar days from issue. Periods end the day before the next occurrence. A final partial period uses the full agreement price with its end date clipped; adjust the agreement before billing if proration is required.
- Weekly and biweekly periods advance by 7 and 14 calendar days. Monthly and quarterly periods use the start-date day of month, clamped for short months. Use the intended billing day as the agreement start-day anchor.
- Paid and void invoices are excluded from overdue processing. An unpaid or partly paid sent invoice becomes overdue the day after its due date. The reminder timestamp is reserved before delivery to prevent repeat attempts within seven days, including after an ambiguous delivery failure.
- A mailbox saved in Settings is used for quotes, invoices, and help questions, ahead of EMAIL_PROVIDER. The cron emails a new recurring invoice only when that mailbox is connected and Automatically email recurring invoices is on. Otherwise it still creates the draft and advances the schedule, and it does not mark the invoice Sent. A send is claimed by agreement and period before delivery, so a later run does not email that period again. The office send button reads "Email not connected: Mark as sent" when neither the mailbox nor the server email setup can send. Reminders for invoices that were already sent still go out when a mailbox or the server email setup can send.
- The public link works after sending. A quote may be accepted through its Valid Until date. Decisions are final. Converting a quote asks for pricing mode, billing frequency, service days, dates, and which lines become checklist items. A Payments table records each payment when it exists. Invoices.Amount Paid stays the running total. Square can create the pay link and mark the invoice paid from a signed webhook. Without Square, paste a pay link and record the payment by hand.
- The dashboard counts sent, unexpired quotes as open. Upcoming counts scheduled occurrences from today through the following six calendar days. Unpaid total includes issued, unpaid balances. Drafts are excluded.

## Local development and checks

Use Node 20.19+ and install DejaVu Sans (or set PDF_FONT_PATH to a compatible Unicode TTF). Use a fresh test Airtable base. Configure .env.local for Next development; quote and escape dollar signs in bcrypt hashes for Next dotenv expansion (for example, replace each dollar sign with a backslash and dollar sign). Put EMAIL_ENCRYPTION_KEY in .env.local as well. Local mailbox files are written under ./data and are not committed. The Compose runtime uses raw env-file parsing of .env.runtime, and the crm-data volume is mounted at /app/data. For the first-client logo in local development, set BRAND_LOGO_PATH to an absolute path to deploy/first-client/logo.png. Other companies should use their own file or Settings.Logo.

```bash
npm ci
npm test
npm run typecheck
npm run build
npm run dev
```

The tests exercise recurrence, recovery, overlapping cron requests, reminder suppression and PDF creation using an in-memory Airtable REST fixture. No tests issue requests to the client base.

## Later phases

Phase 2 adds pricing mode, draft editing, settings, quote conversion, list filters, a week schedule with coverage, four pay types, office roles, crew phone and PIN sign-in, SMTP or Resend email, and Square pay links. New Airtable fields are listed in docs/airtable-phase2-schema.md. The app skips a field or the Payments table when a base does not have it yet. Phase 3 will add monthly profit and loss, broader accountant exports, and the customer portal. Payroll tax calculations and QuickBooks remain outside this implementation.
