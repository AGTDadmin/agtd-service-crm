import { session } from "@/lib/auth";
import { tryBrand } from "@/lib/brand";
import { arr, get, linked, list, str, type Row } from "@/lib/db";
import { formatPhone } from "@/lib/format";
import { today } from "@/lib/schedule";
import { coverLabel, originalNameFromNote } from "@/lib/coverage";
import {
  clock,
  crewSignIn,
  crewSignOut,
  saveChecklist,
  uploadJobPhoto,
} from "@/app/crew-actions";
import { crewHelp } from "@/lib/help-guide";

export const dynamic = "force-dynamic";

export default async function CrewPage({
  searchParams,
}: {
  searchParams: Promise<{ failed?: string }>;
}) {
  const current = await session();
  const b = await tryBrand();
  if (!current || current.kind !== "crew") {
    return (
      <main className="crew" style={{ "--brand": b.color } as React.CSSProperties}>
        <form className="card stack" action={crewSignIn}>
          <strong className="eyebrow">{b.name}</strong>
          <h1>Crew sign in</h1>
          <label>
            Phone (000-000-0000)
            <input name="phone" type="tel" inputMode="tel" autoComplete="username" required />
          </label>
          <label>
            PIN
            <input
              name="pin"
              type="password"
              inputMode="numeric"
              autoComplete="current-password"
              pattern="[0-9]{4,6}"
              required
            />
          </label>
          {(await searchParams).failed && (
            <p role="alert">Sign-in failed. Check your phone and PIN, or try again later.</p>
          )}
          <button>Sign in</button>
          <a href="/login">Office sign in</a>
        </form>
        <CrewHelp />
      </main>
    );
  }
  const employee = await get("employees", current.employeeId);
  const day = today();
  const [shifts, clients, items, entries] = await Promise.all([
    list("shifts"),
    list("clients"),
    list("items"),
    list("entries"),
  ]);
  const jobs = shifts.filter(
    (row) =>
      str(row, "Date") === day &&
      linked(row, "Employee", current.employeeId) &&
      str(row, "Status") !== "Cancelled" &&
      str(row, "Status") !== "Out",
  );
  return (
    <main className="crew" style={{ "--brand": b.color } as React.CSSProperties}>
      <div className="row">
        <div>
          <strong className="eyebrow">{b.name}</strong>
          <h1>{str(employee, "Name")}</h1>
          <p>{formatPhone(str(employee, "Phone"))}</p>
        </div>
        <form action={crewSignOut}>
          <button className="secondary">Sign out</button>
        </form>
      </div>
      {jobs.length ? (
        jobs.map((job) => (
          <JobCard
            key={job.id}
            job={job}
            clients={clients}
            items={items}
            entries={entries.filter((entry) => linked(entry, "Employee", current.employeeId))}
          />
        ))
      ) : (
        <section className="card">
          <p className="empty">No jobs on your schedule today.</p>
        </section>
      )}
      <CrewHelp />
    </main>
  );
}

function CrewHelp() {
  return (
    <section className="card stack">
      <h2>Help</h2>
      {crewHelp.map((text) => (
        <p key={text}>{text}</p>
      ))}
    </section>
  );
}

function JobCard({
  job,
  clients,
  items,
  entries,
}: {
  job: Row;
  clients: Row[];
  items: Row[];
  entries: Row[];
}) {
  const client = clients.find((row) => row.id === arr(job, "Client")[0]);
  const checklist = items
    .filter((item) => linked(item, "Agreement", arr(job, "Agreement")[0] || "none"))
    .sort((a, b) => Number(a.fields["Sort Order"] || 0) - Number(b.fields["Sort Order"] || 0));
  const done = new Set(
    str(job, "Completed Items")
      .split("\n")
      .map((item) => item.trim())
      .filter(Boolean),
  );
  const open = entries.find(
    (entry) => str(entry, "Date") === str(job, "Date") && !str(entry, "Clock Out"),
  );
  const original = arr(job, "Original Employee")[0];
  const covering = originalNameFromNote(str(job, "Cover Note"));
  return (
    <section className="card stack">
      <h2>{client ? str(client, "Name") : "Job"}</h2>
      {covering && <span className="badge">{coverLabel(covering)}</span>}
      {original && !covering && <span className="badge">Covering</span>}
      <p className="whitespace-pre-line">{client ? str(client, "Service Address") : ""}</p>
      {client && str(client, "Access Notes") && (
        <div>
          <h3>Access notes</h3>
          <p className="whitespace-pre-line">{str(client, "Access Notes")}</p>
        </div>
      )}
      <form action={clock}>
        <input type="hidden" name="shift" value={job.id} />
        <button className="big">{open ? "Clock out" : "Clock in"}</button>
      </form>
      {checklist.length > 0 && (
        <form action={saveChecklist} className="stack">
          <input type="hidden" name="shift" value={job.id} />
          <h3>Checklist</h3>
          {checklist.map((item) => (
            <label key={item.id} className="check">
              <input
                type="checkbox"
                name="done"
                value={item.id}
                defaultChecked={done.has(item.id)}
              />
              {str(item, "Description")}
              <small>{str(item, "Frequency")}</small>
            </label>
          ))}
          <button className="secondary">Save checklist</button>
        </form>
      )}
      <form action={uploadJobPhoto} className="stack">
        <input type="hidden" name="shift" value={job.id} />
        <label>
          Photo
          <input name="photo" type="file" accept="image/jpeg,image/png,image/webp" capture="environment" />
        </label>
        <button className="secondary">Upload photo</button>
      </form>
    </section>
  );
}
