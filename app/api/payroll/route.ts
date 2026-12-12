import { requireAdmin } from "@/lib/auth";
import { clientLabel, loadStaff, rowEmployee, rowEntry, rowShift } from "@/lib/payroll-data";
import { payrollCsv, payrollDetails, payrollSummary } from "@/lib/payroll";
import { payPeriod } from "@/lib/validation";

export const dynamic = "force-dynamic";

export async function GET(request: Request) {
  await requireAdmin();
  const url = new URL(request.url);
  const parsed = payPeriod.safeParse({
    from: url.searchParams.get("from") ?? "",
    to: url.searchParams.get("to") ?? "",
  });
  if (!parsed.success)
    return new Response("Choose a valid pay period.", { status: 400 });
  const range = { start: parsed.data.from, end: parsed.data.to };
  const { employees, entries, shifts, clients } = await loadStaff();
  const people = employees.map(rowEmployee);
  const logged = entries.map(rowEntry);
  const scheduled = shifts.map(rowShift);
  const summary = payrollSummary(people, logged, scheduled, range, {
    prorateSalary: url.searchParams.get("prorate") === "1",
  });
  const detail = url.searchParams.get("detail") === "1";
  const csv = payrollCsv(
    summary,
    detail
      ? payrollDetails({
          lines: summary,
          entries: logged,
          shifts: scheduled,
          employees: people,
          range,
          clientName: (id) => clientLabel(clients, id),
        })
      : undefined,
  );
  const filename = detail
    ? `payroll-${range.start}-to-${range.end}-detail.csv`
    : `payroll-${range.start}-to-${range.end}.csv`;
  return new Response(csv, {
    headers: {
      "content-type": "text/csv; charset=utf-8",
      "content-disposition": `attachment; filename="${filename}"`,
      "cache-control": "no-store",
      "x-content-type-options": "nosniff",
    },
  });
}
