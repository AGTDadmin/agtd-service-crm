import { notFound } from "next/navigation";
import { requireAdmin } from "@/lib/auth";
import { signOut } from "@/app/actions";
import {
  list,
  get,
  linked,
  str,
  num,
  arr,
  idPattern,
  type Row,
} from "@/lib/db";
import { brand, money } from "@/lib/brand";
import { formatPhone } from "@/lib/format";
import { rowFigures } from "@/lib/documents";
import {
  addDays,
  today,
  periods,
  frequencies,
  type Frequency,
} from "@/lib/schedule";
import { clientStates } from "@/lib/schema";
import { AgreementForm, ClientForm, DocForm } from "@/components/forms";
import { DocumentView, Badge } from "@/components/document";
import { StaffView, isStaffSection, staffSections } from "@/components/office";
export const dynamic = "force-dynamic";
const names = {
  clients: "Clients",
  agreements: "Service agreements",
  quotes: "Quotes",
  invoices: "Invoices",
} as const;
type Section = keyof typeof names;
const singular = {
  clients: "client",
  agreements: "agreement",
  quotes: "quote",
  invoices: "invoice",
};
const path = (section: Section, id = "") =>
  "/admin/" + section + (id ? "/" + id : "");
function isOffice(value: string): value is Section {
  return Object.hasOwn(names, value);
}
function NavIcon({ name }: { name: string }) {
  const common = {
    viewBox: "0 0 24 24",
    className: "nav-icon",
    "aria-hidden": true as const,
  };
  if (name === "dashboard")
    return (
      <svg {...common}>
        <rect x="3" y="3" width="7" height="7" rx="1.5" />
        <rect x="14" y="3" width="7" height="7" rx="1.5" />
        <rect x="3" y="14" width="7" height="7" rx="1.5" />
        <rect x="14" y="14" width="7" height="7" rx="1.5" />
      </svg>
    );
  if (name === "clients" || name === "employees")
    return (
      <svg {...common}>
        <circle cx="9" cy="8" r="3" />
        <path d="M3.5 19c.6-3 2.7-4.5 5.5-4.5S14 16 14.5 19" />
        <circle cx="17" cy="9" r="2.2" />
        <path d="M16 14.6c2.2.3 3.8 1.6 4.5 4.4" />
      </svg>
    );
  if (name === "agreements")
    return (
      <svg {...common}>
        <rect x="6" y="3" width="12" height="18" rx="2" />
        <path d="M9 8h6M9 12h6M9 16h4" />
      </svg>
    );
  if (name === "quotes")
    return (
      <svg {...common}>
        <path d="M7 3h7l5 5v13a1 1 0 0 1-1 1H7a1 1 0 0 1-1-1V4a1 1 0 0 1 1-1z" />
        <path d="M14 3v5h5M9 13h6M9 17h4" />
      </svg>
    );
  if (name === "invoices" || name === "payroll")
    return (
      <svg {...common}>
        <rect x="4" y="3" width="16" height="18" rx="2" />
        <path d="M8 8h8M8 12h8M8 16h5" />
      </svg>
    );
  if (name === "schedules" || name === "days-out")
    return (
      <svg {...common}>
        <rect x="4" y="5" width="16" height="15" rx="2" />
        <path d="M8 3v4M16 3v4M4 10h16" />
        {name === "days-out" && <path d="M9 14l6 4M15 14l-6 4" />}
      </svg>
    );
  return (
    <svg {...common}>
      <circle cx="12" cy="12" r="8" />
      <path d="M12 8v5l3 2" />
    </svg>
  );
}
function heading(title: string, action?: React.ReactNode) {
  return (
    <div className="heading">
      <h1>{title}</h1>
      {action}
    </div>
  );
}
function LinkButton({
  href,
  children,
}: {
  href: string;
  children: React.ReactNode;
}) {
  return (
    <a className="btn" href={href}>
      {children}
    </a>
  );
}
function Listing({
  section,
  rows,
  clients = [],
  amount,
}: {
  section: Section;
  rows: Row[];
  clients?: Row[];
  amount?: (r: Row) => number;
}) {
  return (
    <div className="listing">
      {rows.length ? (
        rows.map((r) => (
          <div className="listrow" key={r.id}>
            <div>
              <a href={path(section, r.id)}>
                {str(r, "Name") || str(r, "Title") || str(r, "Label")}
              </a>
              <small>
                {section === "clients"
                  ? str(r, "Contact Name")
                  : [
                      clients.find((c) => linked(r, "Client", c.id))?.fields
                        .Name,
                      section === "agreements"
                        ? money(num(r, "Price")) +
                          " · " +
                          str(r, "Billing Frequency")
                        : money(amount ? amount(r) : num(r, "Total")),
                    ]
                      .filter(Boolean)
                      .join(" · ")}
              </small>
            </div>
            <Badge s={str(r, "Status")} />
          </div>
        ))
      ) : (
        <p className="empty">No {names[section].toLowerCase()} to show.</p>
      )}
    </div>
  );
}
async function Dashboard() {
  const [clients, agreements, invoices, quotes, invoiceLines, quoteLines] =
    await Promise.all([
      list("clients"),
      list("agreements"),
      list("invoices"),
      list("quotes"),
      list("il"),
      list("ql"),
    ]);
  const invoiceTotal = (r: Row) => rowFigures("invoices", r, invoiceLines);
  const quoteTotal = (r: Row) => rowFigures("quotes", r, quoteLines).total;
  const day = today(),
    end = addDays(day, 6);
  const unpaid = invoices.filter(
    (r) =>
      ["Sent", "Overdue"].includes(str(r, "Status")) &&
      invoiceTotal(r).balance > 0,
  );
  const overdue = unpaid.filter(
    (r) =>
      str(r, "Status") === "Overdue" ||
      (str(r, "Due Date") && str(r, "Due Date") < day),
  );
  const open = quotes.filter(
    (r) => str(r, "Status") === "Sent" && str(r, "Valid Until") >= day,
  );
  const due = agreements
    .filter(
      (r) =>
        str(r, "Status") === "Active" &&
        frequencies.includes(str(r, "Billing Frequency") as Frequency),
    )
    .flatMap((r) =>
      periods(
        str(r, "Next Invoice Date"),
        str(r, "Billing Frequency") as Frequency,
        end,
        Number(str(r, "Start Date").slice(-2)) || 1,
        str(r, "End Date"),
      )
        .filter((p) => p.day >= day)
        .map((p) => ({ r, day: p.day })),
    )
    .sort((a, b) => a.day.localeCompare(b.day));
  const metrics = [
    [
      "Active clients",
      clients.filter((r) => str(r, "Status") === "Active").length,
    ],
    [
      "Unpaid balance",
      money(unpaid.reduce((n, r) => n + invoiceTotal(r).balance, 0)),
    ],
    ["Overdue invoices", overdue.length],
    ["Next 7 days", due.length],
    ["Open quotes", open.length],
  ];
  return (
    <>
      {heading("Dashboard")}
      <div className="metrics">
        {metrics.map(([k, v]) => (
          <div className="metric" key={k}>
            <span>{k}</span>
            <strong>{v}</strong>
          </div>
        ))}
      </div>
      <section className="card">
        <h2>Invoices going out in the next 7 days</h2>
        {due.length ? (
          due.map(({ r, day }) => (
            <div key={r.id + day} className="listrow">
              <div>
                <a href={path("agreements", r.id)}>{str(r, "Name")}</a>
                <small>{day}</small>
              </div>
              {money(num(r, "Price"))}
            </div>
          ))
        ) : (
          <p className="empty">No invoices scheduled this week.</p>
        )}
      </section>
      <section className="card">
        <h2>Overdue invoices</h2>
        <Listing
          section="invoices"
          rows={overdue}
          clients={clients}
          amount={(r) => invoiceTotal(r).total}
        />
      </section>
      <section className="card">
        <h2>Open quotes</h2>
        <Listing
          section="quotes"
          rows={open}
          clients={clients}
          amount={quoteTotal}
        />
      </section>
    </>
  );
}
async function ClientDetail({ r }: { r: Row }) {
  const [agreements, items, quotes, invoices, quoteLines, invoiceLines] =
    await Promise.all([
      list("agreements"),
      list("items"),
      list("quotes"),
      list("invoices"),
      list("ql"),
      list("il"),
    ]);
  return (
    <>
      {heading(
        str(r, "Name"),
        <LinkButton href={path("clients", r.id + "/edit")}>
          Edit client
        </LinkButton>,
      )}
      <section className="card">
        <Badge s={str(r, "Status")} />
        <p className="mt-3">
          {[
            str(r, "Contact Name"),
            formatPhone(str(r, "Phone")),
            str(r, "Email"),
          ]
            .filter(Boolean)
            .join(" · ")}
        </p>
        <p className="whitespace-pre-line">{str(r, "Service Address")}</p>
        <p className="muted whitespace-pre-line">{str(r, "Notes")}</p>
      </section>
      <section className="card stack">
        <div className="row">
          <h2>Service agreements</h2>
          <a href={path("agreements", "new?client=" + r.id)}>Add agreement</a>
        </div>
        {!agreements.some((a) => linked(a, "Client", r.id)) && (
          <p className="muted">No service agreements yet.</p>
        )}
        {agreements
          .filter((a) => linked(a, "Client", r.id))
          .map((a) => (
            <article key={a.id} className="editor">
              <div className="row">
                <a href={path("agreements", a.id)}>{str(a, "Name")}</a>
                <Badge s={str(a, "Status")} />
              </div>
              <strong>
                {money(num(a, "Price"))} · {str(a, "Billing Frequency")}
              </strong>
              <p>
                Service days:{" "}
                {arr(a, "Service Days").join(", ") || "Unscheduled"}
              </p>
              {items
                .filter((i) => linked(i, "Agreement", a.id))
                .sort((a, b) => num(a, "Sort Order") - num(b, "Sort Order"))
                .map((i) => (
                  <div className="listrow" key={i.id}>
                    <span>
                      {[str(i, "Area"), str(i, "Description")]
                        .filter(Boolean)
                        .join(" · ")}
                    </span>
                    <small>{str(i, "Frequency")}</small>
                  </div>
                ))}
            </article>
          ))}
      </section>
      {(["quotes", "invoices"] as const).map((s, i) => (
        <section className="card" key={s}>
          <div className="row">
            <h2>{names[s]}</h2>
            <a href={path(s, "new?client=" + r.id)}>Add {singular[s]}</a>
          </div>
          <Listing
            section={s}
            rows={[quotes, invoices][i].filter((q) =>
              linked(q, "Client", r.id),
            )}
            amount={(row) =>
              rowFigures(s, row, s === "quotes" ? quoteLines : invoiceLines)
                .total
            }
          />
        </section>
      ))}
    </>
  );
}
export default async function Admin({
  params,
  searchParams,
}: {
  params: Promise<{ path?: string[] }>;
  searchParams: Promise<{
    q?: string;
    status?: string;
    client?: string;
    employee?: string;
    from?: string;
    to?: string;
  }>;
}) {
  await requireAdmin();
  const parts = (await params).path || [];
  const section = parts[0] ?? "";
  const id = parts[1] ?? "";
  const edit = parts[2] ?? "";
  const query = await searchParams,
    b = await brand();
  if (
    parts.length > 3 ||
    (section && !isStaffSection(section) && !isOffice(section)) ||
    (edit && edit !== "edit") ||
    (edit &&
      !["clients", "employees", "schedules", "hours"].includes(section)) ||
    ((section === "payroll" || section === "days-out") && id) ||
    (id && id !== "new" && !idPattern.test(id))
  )
    notFound();
  async function content() {
    if (!section) return <Dashboard />;
    if (isStaffSection(section))
      return StaffView({ section, id, editing: edit === "edit", query });
    if (!isOffice(section)) return null;
    if (!id) {
      let rows = await list(section);
      const lines =
        section === "quotes" || section === "invoices"
          ? await list(section === "quotes" ? "ql" : "il")
          : [];
      if (section === "clients")
        rows = rows.filter(
          (r) =>
            (!query.status || str(r, "Status") === query.status) &&
            [str(r, "Name"), str(r, "Contact Name"), str(r, "Email")]
              .join(" ")
              .toLowerCase()
              .includes((query.q || "").toLowerCase()),
        );
      return (
        <>
          {heading(
            names[section],
            <LinkButton href={path(section, "new")}>
              Add {singular[section]}
            </LinkButton>,
          )}
          <section className="card">
            {section === "clients" && (
              <form className="row">
                <label>
                  Search clients
                  <input name="q" defaultValue={query.q} />
                </label>
                <label>
                  Status
                  <select name="status" defaultValue={query.status}>
                    <option value="">All statuses</option>
                    {clientStates.map((s) => (
                      <option key={s}>{s}</option>
                    ))}
                  </select>
                </label>
                <button>Filter</button>
              </form>
            )}
            <Listing
              section={section}
              rows={rows}
              clients={section === "clients" ? [] : await list("clients")}
              amount={
                section === "quotes" || section === "invoices"
                  ? (row) => rowFigures(section, row, lines).total
                  : undefined
              }
            />
          </section>
        </>
      );
    }
    const r = id === "new" ? undefined : await get(section, id);
    if (section === "clients" && r && !edit) return <ClientDetail r={r} />;
    if ((section === "quotes" || section === "invoices") && r)
      return <DocumentView kind={section} r={r} admin />;
    return (
      <>
        {heading((r ? "Edit " : "New ") + singular[section])}
        {section === "clients" ? (
          <ClientForm r={r} />
        ) : section === "agreements" ? (
          <AgreementForm
            r={r}
            clients={await list("clients")}
            items={
              r
                ? (await list("items")).filter((i) =>
                    linked(i, "Agreement", r.id),
                  )
                : []
            }
            client={query.client}
          />
        ) : (
          <DocForm
            kind={section}
            clients={await list("clients")}
            client={query.client}
            tax={b.tax}
            terms={b.terms}
          />
        )}
      </>
    );
  }
  return (
    <div
      className="shell"
      style={{ "--brand": b.color } as React.CSSProperties}
    >
      <aside className="rail">
        <div className="identity">
          {(b.attachment || process.env.BRAND_LOGO_PATH) && (
            <span className="logo-mark rounded-full overflow-hidden">
              <img className="rounded-full object-cover" src="/api/logo" alt="" />
            </span>
          )}
          <strong>{b.name}</strong>
        </div>
        <nav>
          <a href="/admin" aria-current={!section ? "page" : undefined}>
            <NavIcon name="dashboard" />
            <span>Dashboard</span>
          </a>
          {(Object.keys(names) as Section[]).map((s) => (
            <a
              key={s}
              aria-current={section === s ? "page" : undefined}
              href={path(s)}
            >
              <NavIcon name={s} />
              <span>{names[s]}</span>
            </a>
          ))}
          {(Object.keys(staffSections) as (keyof typeof staffSections)[]).map(
            (s) => (
              <a
                key={s}
                aria-current={section === s ? "page" : undefined}
                href={"/admin/" + s}
              >
                <NavIcon name={s} />
                <span>{staffSections[s]}</span>
              </a>
            ),
          )}
        </nav>
        <footer>
          <small>
            Phone PIN sign-in, accountant reports, and the client portal come
            later.
          </small>
          <form action={signOut}>
            <button>Sign out</button>
          </form>
        </footer>
      </aside>
      <main className="workspace">{await content()}</main>
    </div>
  );
}
