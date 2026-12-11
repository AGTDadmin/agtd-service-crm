import { equal } from "@/lib/auth";
import { exclusive } from "@/lib/db";
import { cron } from "@/lib/billing";
export async function POST(req: Request) {
  const key = process.env.CRON_SECRET;
  if (
    !key ||
    key.length < 32 ||
    !equal(
      key,
      req.headers.get("CRON_SECRET") ?? req.headers.get("x-cron-secret") ?? "",
    )
  )
    return Response.json({ error: "Unauthorized" }, { status: 401 });
  const result = await exclusive(cron);
  return Response.json(result, { status: result.failures.length ? 503 : 200 });
}
