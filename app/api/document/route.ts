import { authenticated } from "@/lib/auth";
import { byToken, get, str, idPattern } from "@/lib/db";
import { documentData, pdf } from "@/lib/documents";
export async function GET(req: Request) {
  const q = new URL(req.url).searchParams,
    kind = q.get("kind");
  if (kind !== "quotes" && kind !== "invoices")
    return new Response(null, { status: 404 });
  const id = q.get("id");
  const admin = id && idPattern.test(id) && (await authenticated());
  const record = admin
    ? await get(kind, id)
    : await byToken(kind, q.get("token") || "");
  if (!record || (!admin && ["Draft", "Void"].includes(str(record, "Status"))))
    return new Response(null, { status: 404 });
  const d = await documentData(kind, record);
  return new Response(new Uint8Array(await pdf(d)), {
    headers: {
      "Content-Type": "application/pdf",
      "Cache-Control": "private, no-store",
      "Content-Disposition":
        'attachment; filename="' +
        d.label.replace(/[^a-zA-Z0-9-]/g, "_") +
        '.pdf"',
    },
  });
}
