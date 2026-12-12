# Service CRM · Phase 1

A single-owner service office for tracking clients, cleaning or service checklists, proposals, invoices and payments. Each deployment uses one Airtable base and a separate domain. The same Docker image can serve different businesses.

## First deployment

The verified first-client base is `app09Vd6W9vHavLdU`. Its logo file is `deploy/first-client/logo.png`, an example asset, not an image default. Copy that file to `./branding/logo.png` on the server and copy the values from `deploy/first-client.env.example` into that deployment's private environment. The example is optional for all other deployments. `./branding` is mounted at `/branding` and is not copied into the image. Uploaded Settings.Logo takes priority over the mounted image. Settings.Business Name and Settings.Brand Color take priority over BUSINESS_NAME and BRAND_COLOR. Website, phone, and email come from Settings. Set Default Payment Terms Days, Default Tax Rate, and Invoice Prefix there. Blank terms default to 30 days, blank tax to zero. In the Airtable percent field, enter 8.25 to mean 8.25 percent. The API stores 0.0825, and the app converts that for forms and writes. Phone numbers are shown as 334-246-1179. Customer documents show the business name, phone, email, and website only. They do not include a business street address. The service address on a quote or invoice is the customer's service location.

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
2. Copy `.env.example` to `.env`, set mode 600 and fill in the environment. Create an Airtable personal access token with data.records:read and data.records:write scoped to the one base. Set APP_URL to the public HTTPS origin with no trailing path. Set ADMIN_EMAIL to the owner's email. Generate SESSION_SECRET and CRON_SECRET separately using `openssl rand -hex 32`. Do not rotate SESSION_SECRET while a cron run is active.
3. Generate ADMIN_PASSWORD_HASH using the command below from a checkout with Node 20 and `npm ci`. It prompts silently and passes the password through standard input. Paste the bcrypt result into the raw Compose env file unchanged, without quotes. Do not put credentials in source control.
4. Set HOST_PORT in the shell or in `.env` when launching. Start with `HOST_PORT=3011 docker compose -p cleaning-office up -d --build`. The container serves `GET /api/health` and Compose uses that for its health check. Inspect `docker compose -p cleaning-office logs --tail=50 web`. Configure your HTTPS reverse proxy to forward the tenant's domain to 127.0.0.1:3011 and preserve the public Host header for Next server actions. The published port is bound to loopback. Sign-in allows 10 failures per 10 minutes for the client IP and for the email address. The IP is the last X-Forwarded-For value, which is correct for one reverse proxy on the host. Disable request-path/query logging for /share and /api/document. Expose HTTPS externally. Production session cookies require HTTPS.
5. Sign in at /login. Complete real business contact details in Settings. Configure the scheduler below. Test a customer send in a separate development base before turning on live email.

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
- Console mode simulates a successful send, generates the PDF attachment, logs message metadata with the private link redacted, and records Sent At. No mail reaches a customer in console mode. The Outlook interface deliberately fails until the Microsoft Graph sendMail implementation and account consent are configured. A future real provider needs durable delivery deduplication to cover a crash after provider acceptance and before Sent At is persisted.
- The public link works after sending. A quote may be accepted through its Valid Until date. Decisions are final. An accepted quote converts to a paused agreement at the pre-tax recurring price. Each quote line becomes a checklist item with As Needed frequency. Review the service checklist, dates and days before activation. A single invoice records cumulative Amount Paid and the most recent payment date and method. The schema does not contain an individual payment ledger. A pay link opens the owner's chosen payment page. The owner records settlement manually.
- The dashboard counts sent, unexpired quotes as open. Upcoming counts scheduled occurrences from today through the following six calendar days. Unpaid total includes issued, unpaid balances. Drafts are excluded.

## Local development and checks

Use Node 20.19+ and install DejaVu Sans (or set PDF_FONT_PATH to a compatible Unicode TTF). Use a fresh test Airtable base. Configure .env.local for Next development; quote and escape dollar signs in bcrypt hashes for Next dotenv expansion (for example, replace each dollar sign with a backslash and dollar sign). The Compose runtime uses raw env-file parsing. For the first-client logo in local development, set BRAND_LOGO_PATH to an absolute path to deploy/first-client/logo.png. Other companies should use their own file or Settings.Logo.

```bash
npm ci
npm test
npm run typecheck
npm run build
npm run dev
```

The tests exercise recurrence, recovery, overlapping cron requests, reminder suppression and PDF creation using an in-memory Airtable REST fixture. No tests issue requests to the client base.

## Later phases

The admin office includes employees, shift schedules, days out, time entries, and a payroll CSV. Gross pay is hours times rate, calculated in the app. The Airtable Labor Cost formula is whole dollars, so payroll does not use it. Shifts link to a client, not a service agreement. Days out are saved as Cancelled with a note that starts with "Out:" because Shifts Status has no Out choice. Phone PIN sign-in is still later. Phase 3 will add monthly profit and loss, accountant reports beyond this payroll CSV, and the customer portal. Phase 1 public links open individual documents. Payroll tax calculations, QuickBooks integration, payment processing, and live Outlook delivery are outside this implementation.
