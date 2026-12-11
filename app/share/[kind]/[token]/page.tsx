import { notFound } from "next/navigation";
import { byToken, str } from "@/lib/db";
import { DocumentView } from "@/components/document";
export const dynamic = "force-dynamic";
export default async function Shared({
  params,
}: {
  params: Promise<{ kind: string; token: string }>;
}) {
  const { kind, token } = await params;
  if (kind !== "quotes" && kind !== "invoices") notFound();
  const r = await byToken(kind, token);
  if (!r || ["Void", "Draft"].includes(str(r, "Status"))) notFound();
  return (
    <main className="public">
      <DocumentView kind={kind} r={r} />
    </main>
  );
}
