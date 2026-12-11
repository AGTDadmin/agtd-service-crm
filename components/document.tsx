import { documentData, type Kind } from "@/lib/documents";
import { str, num, type Row } from "@/lib/db";
import { money, safeUrl } from "@/lib/brand";
import {
  recordPayment,
  send,
  decide,
  convert,
  setPayLink,
} from "@/app/actions";
import { Input, Select } from "./forms";
import { methods } from "@/lib/schema";
import { today } from "@/lib/schedule";
import { publicUrl } from "@/lib/billing";
export function Badge({ s }: { s: string }) {
  return (
    <span className="badge" data-status={s}>
      {s}
    </span>
  );
}
export async function DocumentView({
  kind,
  r,
  admin = false,
}: {
  kind: Kind;
  r: Row;
  admin?: boolean;
}) {
  const d = await documentData(kind, r),
    q = kind === "quotes",
    status = str(r, "Status"),
    token = str(r, "Public Token"),
    expired = q && status === "Sent" && d.until < today(),
    pay = safeUrl(str(r, "Pay Link"));
  const hidden = (
    <>
      <input type="hidden" name="id" value={r.id} />
      <input type="hidden" name="kind" value={kind} />
    </>
  );
  return (
    <div
      className="stack"
      style={{ "--brand": d.b.color } as React.CSSProperties}
    >
      <article className="card stack paper">
        <div className="heading">
          <div className="row">
            {(d.b.attachment || process.env.BRAND_LOGO_PATH) && (
              <img className="brandlogo" src="/api/logo" alt="" />
            )}
            <div>
              <strong>{d.b.name}</strong>
              <small className="block">
                {[d.b.phone, d.b.email, d.b.website].filter(Boolean).join(" · ")}
              </small>
            </div>
          </div>
          <Badge s={expired ? "Expired" : status} />
        </div>
        <div>
          <p className="eyebrow">{d.label}</p>
          <h1>{d.title}</h1>
        </div>
        <div className="grid2">
          <div>
            <small>Prepared for</small>
            <h2>{str(d.client, "Name")}</h2>
            <p className="whitespace-pre-line">
              {str(d.client, "Service Address")}
            </p>
          </div>
          <div>
            <p>Issued {str(r, "Issue Date")}</p>
            <p>
              {q ? "Valid until" : "Due"} {d.until}
            </p>
            {q && <p>{str(r, "Proposed Billing Frequency")}</p>}
            {str(r, "Period Start") && (
              <p>
                {str(r, "Period Start")} to {str(r, "Period End")}
              </p>
            )}
          </div>
        </div>
        <div className="listing">
          {d.lines.map((l) => (
            <div key={l.id} className="listrow">
              <div>
                {str(l, "Description")}
                <small>
                  {num(l, "Quantity")} x {money(num(l, "Unit Price"))}
                </small>
              </div>
              <strong>{money(d.totals.lineTotal(l.id))}</strong>
            </div>
          ))}
        </div>
        <div className="summary">
          {(q
            ? (["Subtotal", "Tax", "Total"] as const)
            : (["Subtotal", "Tax", "Total", "Amount paid", "Balance"] as const)
          ).map((k) => (
            <div key={k}>
              <span>{k}</span>
              <span>
                {money(
                  k === "Subtotal"
                    ? d.totals.subtotal
                    : k === "Tax"
                      ? d.totals.tax
                      : k === "Total"
                        ? d.totals.total
                        : k === "Amount paid"
                          ? d.totals.paid
                          : d.totals.balance,
                )}
              </span>
            </div>
          ))}
        </div>
        {str(r, "Notes") && (
          <p className="whitespace-pre-line">{str(r, "Notes")}</p>
        )}
        <div className="row">
          <a
            className="btn secondary"
            href={
              "/api/document?kind=" +
              kind +
              "&" +
              (admin ? "id=" + r.id : "token=" + token)
            }
          >
            Download PDF
          </a>
          {!q && pay && d.totals.balance > 0 && status !== "Void" && (
            <a className="btn" href={pay} rel="noreferrer">
              Pay online
            </a>
          )}
        </div>
      </article>
      {!admin && q && status === "Sent" && !expired && (
        <form action={decide} className="row card">
          <input type="hidden" name="token" value={token} />
          <button name="decision" value="Accepted">
            Accept quote
          </button>
          <button className="secondary" name="decision" value="Declined">
            Decline quote
          </button>
        </form>
      )}
      {admin && (
        <section className="card stack">
          <h2>{q ? "Quote actions" : "Invoice actions"}</h2>
          <div className="row">
            {status === "Draft" ? (
              <form action={send}>
                {hidden}
                <button>Send {q ? "quote" : "invoice"}</button>
              </form>
            ) : (
              status !== "Void" && (
                <a href={publicUrl(kind, r)}>Open customer link</a>
              )
            )}
            {q && status === "Accepted" && (
              <form action={convert}>
                {hidden}
                <button>
                  {r.fields["Converted Agreement"]
                    ? "Open service agreement"
                    : "Convert to service agreement"}
                </button>
              </form>
            )}
          </div>
          {!q && (
            <form action={setPayLink} className="row">
              {hidden}
              <Input
                label="Online pay link"
                name="pay"
                type="url"
                value={pay}
              />
              <button className="secondary">Save pay link</button>
            </form>
          )}
          {!q &&
            ["Sent", "Overdue"].includes(status) &&
            d.totals.balance > 0 && (
            <form action={recordPayment} className="stack">
              {hidden}
              <input
                type="hidden"
                name="previous"
                value={num(r, "Amount Paid")}
              />
              <h3>Record payment</h3>
              <div className="grid2">
                <Input
                  name="amount"
                  label="Amount received ($)"
                  type="number"
                  step=".01"
                  min=".01"
                  max={String(d.totals.balance)}
                  required
                />
                <Input
                  name="date"
                  label="Payment date"
                  type="date"
                  value={today()}
                  required
                />
                <Select
                  name="method"
                  label="Payment method"
                  options={methods}
                />
              </div>
              <button>Record payment</button>
            </form>
          )}
        </section>
      )}
    </div>
  );
}
