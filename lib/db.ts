import "server-only";
import { decodeValue, encodeFields } from "./fields";
import { F, tables, type Field, type Table } from "./schema";
export type Fields = Partial<Record<Field, unknown>>;
export type Row = { id: string; fields: Fields };
export const str = (r: Row, k: Field) => {
  const value = r.fields[k];
  if (typeof value === "string") return value;
  if (typeof value === "number" || typeof value === "boolean") return String(value);
  if (value && typeof value === "object" && "name" in value)
    return String((value as { name: unknown }).name ?? "");
  return "";
};
export const num = (r: Row, k: Field) => {
  const value = r.fields[k];
  const n = typeof value === "number" ? value : Number(value ?? 0);
  return Number.isFinite(n) ? n : 0;
};
export const arr = (r: Row, k: Field) => {
  const value = r.fields[k];
  return Array.isArray(value)
    ? value.filter((item): item is string => typeof item === "string")
    : [];
};
export const linked = (r: Row, k: Field, id: string) => arr(r, k).includes(id);
export const idPattern = /^rec[a-zA-Z0-9]{14}$/;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const state = globalThis as typeof globalThis & {
  atQueue?: Promise<unknown>;
  atNext?: number;
  crmWrites?: Promise<unknown>;
};
// All mutations including cron and public decisions share one queue in this single-process deployment.
export function exclusive<T>(fn: () => Promise<T>): Promise<T> {
  const job = (state.crmWrites ?? Promise.resolve()).then(fn, fn);
  state.crmWrites = job.catch(() => {});
  return job;
}
function request<T>(
  table: Table,
  suffix = "",
  method = "GET",
  body?: unknown,
): Promise<T> {
  const run = async () => {
    const { AIRTABLE_BASE_ID: base, AIRTABLE_TOKEN: token } = process.env;
    if (!base || !token) throw Error("Airtable is not configured.");
    const url =
      "https://api.airtable.com/v0/" +
      encodeURIComponent(base) +
      "/" +
      encodeURIComponent(tables[table]) +
      suffix;
    for (let attempt = 0; ; attempt++) {
      await sleep(Math.max(0, (state.atNext ?? 0) - Date.now()));
      state.atNext = Date.now() + 215;
      const res = await fetch(url, {
        method,
        headers: {
          Authorization: "Bearer " + token,
          "Content-Type": "application/json",
        },
        body: body === undefined ? undefined : JSON.stringify(body),
        cache: "no-store",
        signal: AbortSignal.timeout(20000),
      });
      if (res.ok) return (await res.json()) as T;
      if (
        attempt < 3 &&
        (res.status === 429 || (method === "GET" && res.status >= 500))
      ) {
        await sleep(
          res.status === 429
            ? Math.max(
                30000,
                Number(res.headers.get("Retry-After") || 0) * 1000,
              )
            : 500 * 2 ** attempt,
        );
        continue;
      }
      throw Error(
        "Airtable " +
          method +
          " " +
          tables[table] +
          " failed (" +
          res.status +
          ").",
      );
    }
  };
  const p = (state.atQueue ?? Promise.resolve()).then(run, run);
  state.atQueue = p.catch(() => {});
  return p;
}
function decode(r: { id: string; fields?: Record<string, unknown> }): Row {
  const raw = r.fields ?? {};
  return {
    id: r.id,
    fields: Object.fromEntries(
      Object.entries(F)
        .filter(([, name]) => name in raw)
        .map(([key, name]) => [key, decodeValue(key as Field, raw[name])]),
    ),
  };
}
const encode = (fields: Fields) => encodeFields(fields);
export async function list(t: Table, filter = "") {
  const rows: Row[] = [];
  let offset = "";
  do {
    const q = new URLSearchParams();
    if (filter) q.set("filterByFormula", filter);
    if (offset) q.set("offset", offset);
    const page = await request<{ records: Row[]; offset?: string }>(t, "?" + q);
    rows.push(...page.records.map(decode));
    offset = page.offset ?? "";
  } while (offset);
  return rows;
}
export async function get(t: Table, id: string) {
  if (!idPattern.test(id)) throw Error("Invalid record.");
  return decode(await request<Row>(t, "/" + id));
}
export async function put(t: Table, fields: Fields, id?: string) {
  if (id && !idPattern.test(id)) throw Error("Invalid record.");
  return decode(
    await request<Row>(t, id ? "/" + id : "", id ? "PATCH" : "POST", {
      fields: encode(fields),
    }),
  );
}
export async function upsert(t: Table, key: Field, fields: Fields) {
  const res = await request<{ records: Row[] }>(t, "", "PATCH", {
    performUpsert: { fieldsToMergeOn: [F[key]] },
    records: [{ fields: encode(fields) }],
  });
  return decode(res.records[0]);
}
export async function remove(t: Table, id: string) {
  if (!idPattern.test(id)) throw Error("Invalid record.");
  await request(t, "/" + id, "DELETE");
}
export async function byToken(t: "quotes" | "invoices", token: string) {
  if (!/^[a-f0-9]{64}$/.test(token)) return undefined;
  return (await list(t, "{" + F["Public Token"] + '}="' + token + '"'))[0];
}
