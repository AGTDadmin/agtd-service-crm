# Airtable fields for Phase 2

Copy an existing Service CRM base, then add the tables, fields, and select options below. The app keeps working when an optional field or the Payments table is missing. It skips that write and continues. Formula, rollup, and autonumber fields stay untouched.

Customer quotes and invoices never show Access Notes.

## Settings

No new fields. The office Settings page writes the existing record:

| Field | Type |
|---|---|
| Business Name | Single line text |
| Phone | Phone or single line text |
| Email | Email |
| Website | URL |
| Brand Color | Single line text, stored as a hex color such as `#2f6290` |
| Invoice Prefix | Single line text |
| Default Payment Terms Days | Number |
| Default Tax Rate | Percent. Enter 8.25 to mean 8.25 percent. |

## Clients

| Field | Type | Notes |
|---|---|---|
| Access Notes | Long text | Door codes, alarm codes, keys, and pets. Crew only. |

## Service Agreements

| Field | Type | Options |
|---|---|---|
| Pricing Mode | Single select | `Flat per period` (default when blank), `Per visit` |

`Price` is the flat charge for the billing period, or the rate for one visit. `Visits Per Period` can stay on the base. The app no longer asks for it.

## Quotes and Invoices

Add these single-select choices if they are not already present.

Quotes `Status`: `Draft`, `Sent`, `Accepted`, `Declined`, `Expired`, `Void`

Invoices `Status`: `Draft`, `Sent`, `Partially Paid`, `Paid`, `Overdue`, `Void`

| Field | Table | Type |
|---|---|---|
| Square Payment Link ID | Invoices | Single line text |
| Amount Paid | Invoices | Currency, writable. The app stores the running total. |
| Pay Link | Invoices | URL. Filled by Square, or pasted when Square is not configured. |

## Payments

Create this table when you want a line for each payment. Until it exists, the app still updates `Invoices.Amount Paid`.

| Field | Type | Notes |
|---|---|---|
| Payment | Single line text | A short label such as `Card 2026-12-12`. Skip this field if the primary field is an autonumber. |
| Invoice | Link to Invoices | |
| Date | Date | |
| Amount | Currency | |
| Method | Single select | `Cash`, `Check`, `Card`, `Bank Transfer`, `Other` |
| Reference | Single line text | Square payment id, check number, or other reference. |
| Notes | Long text | |

## Employees

| Field | Type | Options |
|---|---|---|
| Pay Type | Single select | `Hourly`, `Per Cleaning`, `Daily`, `Salary` |
| Login Enabled | Checkbox | |
| Login Role | Single select | `Admin`, `Manager`, `Crew` |
| Password Hash | Single line text | Written by the app. Do not edit it by hand. |
| PIN Hash | Single line text | Already on the base. Written when an admin sets a 4 to 6 digit PIN. |

`Pay Rate` is the hourly rate, the amount per completed cleaning, the amount per worked day, or the salary for one pay period.

`Role` stays the job title. `Login Role` is the office permission.

## Shifts

| Field | Type | Options |
|---|---|---|
| Status | Single select | `Draft`, `Published`, `Completed`, `Cancelled`, `Out` |
| Agreement | Link to Service Agreements | Required before Generate week from agreements. |
| Out Reason | Single select | `Sick`, `No-Show`, `Personal`, `Other` |
| Original Employee | Link to Employees | The cleaner who was scheduled before a cover. |
| Cover Note | Long text | `Covered by Blair.` or `Covering for Ada` |
| Photos | Attachment | Crew job photos. |
| Completed Items | Long text | Checklist record ids, one per line. |

If `Status` has no `Out` choice yet, the app saves the shift as `Cancelled` and starts the note with `Out:`. Those shifts stay unpaid.

## Time Entries

| Field | Type | Notes |
|---|---|---|
| Shift | Link to Shifts | Leave this alone when it is already a formula. The app retries without it. |
| Approved | Checkbox | Approve all hours sets this for the pay period. |

## Crew checklist

Checklist rows are Agreement Items. The crew page checks them off for that shift and stores the ids in `Completed Items`.

## Environment

Optional delivery and payments. Leave `EMAIL_PROVIDER=console` until a provider is ready. In console mode, recurring invoices stay in Draft and the send button reads `Email not connected: Mark as sent`.

```
EMAIL_PROVIDER=console
SMTP_HOST=
SMTP_PORT=587
SMTP_SECURE=false
SMTP_USER=
SMTP_PASS=
EMAIL_FROM=
RESEND_API_KEY=
SQUARE_ACCESS_TOKEN=
SQUARE_LOCATION_ID=
SQUARE_ENVIRONMENT=production
SQUARE_WEBHOOK_SIGNATURE_KEY=
```

Point the Square webhook notification URL at `APP_URL/api/webhooks/square`. Subscribe to `payment.updated`. The app reads `payment.note` for `invoice:` plus the invoice record id.
