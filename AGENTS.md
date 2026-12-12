# Service CRM

Single-owner Next.js App Router app. Run `npm ci`, `npm test`, `npm run typecheck`, then `npm run build` on Node 20. Use a test base or mock adapter during development. Never seed the client's base.

- Keep table and field mappings in lib/schema.ts. lib/db.ts resolves field aliases on the server. Read Airtable through this adapter. Serialize writes through exclusive(), including public quote decisions.
- Store tenant settings in the Settings record and deployment environment. The generic image contains no tenant logo. Do not put tokens, session secrets or passwords in NEXT_PUBLIC variables. Keep public document tokens out of application and proxy logs.
- Customer-facing totals are computed from lines, tax rate, and amount paid. Never write formula, rollup, or autonumber fields.
- GET /api/health is the process health check. It does not call Airtable.
- Preserve stable field names. Keep billing recurrence in lib/schedule.ts and test recovery before changing lib/billing.ts. Use decimal dollars at the Airtable boundary and integer cents for comparisons.
- Use plain English, responsive layouts and hyphenated US phone numbers. Keep business street addresses off documents. Public pages expose a single document and accept only its own random bearer token.
- Phase 2 covers pricing, schedules, payroll, payments, email, and crew access. Phase 3 remains outside this implementation. Deploy one Node process per base.
