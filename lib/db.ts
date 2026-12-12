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
export const flag = (r: Row, k: Field) =>
  r.fields[k] === true || r.fields[k] === "true" || r.fields[k] === 1;
export const idPattern = /^rec[a-zA-Z0-9]{14}$/;
const sleep = (ms: number) => new Promise((resolve) => setTimeout(resolve, ms));
const state = globalThis as typeof globalThis & {
  atQueue?: Promise<unknown>;
  atNext?: number;
  crmWrites?: Promise<unknown>;
  atMissing?: Set<Table>;
  atDropped?: Map<Table, Set<string>>;
};
function missingTables() {
  return (state.atMissing ??= new Set());
}
function droppedFields() {
  return (state.atDropped ??= new Map());
}
export class AirtableError extends Error {
  status: number;
  type: string;
  missingFields: string[];
  missingTable: boolean;
  invalidOption: string;
  constructor(
    message: string,
    init: {
      status: number;
      type: string;
      missingFields: string[];
      missingTable: boolean;
      invalidOption: string;
    },
  ) {
    super(message);
    this.name = "AirtableError";
    this.status = init.status;
    this.type = init.type;
    this.missingFields = init.missingFields;
    this.missingTable = init.missingTable;
    this.invalidOption = init.invalidOption;
  }
}
export function paymentsUnavailable() {
  return missingTables().has("payments");
}
function quoted(message: string) {
  return [...message.matchAll(/"([^"]+)"/g)].map((match) => match[1]);
}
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
      const text = await res.text().catch(() => "");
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
      let type = "";
      let detail = "";
      try {
        const parsed = JSON.parse(text) as {
          error?: { type?: string; message?: string };
        };
        type = parsed.error?.type || "";
        detail = parsed.error?.message || "";
      } catch {
        detail = "";
      }
      const computed = /cannot accept a value because the field is computed/i.test(
        detail,
      );
      const missingFields =
        type === "UNKNOWN_FIELD_NAME" || computed ? quoted(detail) : [];
      throw new AirtableError(
        "Airtable " +
          method +
          " " +
          tables[table] +
          " failed (" +
          res.status +
          ").",
        {
          status: res.status,
          type,
          missingFields,
          missingTable:
            res.status === 404 ||
            type === "TABLE_NOT_FOUND" ||
            /could not find table/i.test(detail),
          invalidOption:
            type === "INVALID_MULTIPLE_CHOICE_OPTIONS"
              ? (quoted(detail)[0] ?? "")
              : "",
        },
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
  if (missingTables().has(t)) return [];
  const rows: Row[] = [];
  let offset = "";
  try {
    do {
      const q = new URLSearchParams();
      if (filter) q.set("filterByFormula", filter);
      if (offset) q.set("offset", offset);
      const page = await request<{ records: Row[]; offset?: string }>(
        t,
        "?" + q,
      );
      rows.push(...page.records.map(decode));
      offset = page.offset ?? "";
    } while (offset);
  } catch (error) {
    if (
      t === "payments" &&
      error instanceof AirtableError &&
      error.missingTable
    ) {
      missingTables().add(t);
      return [];
    }
    throw error;
  }
  return rows;
}
export async function get(t: Table, id: string) {
  if (!idPattern.test(id)) throw Error("Invalid record.");
  return decode(await request<Row>(t, "/" + id));
}
export async function put(t: Table, fields: Fields, id?: string) {
  if (id && !idPattern.test(id)) throw Error("Invalid record.");
  const omitted: string[] = [];
  const current: Fields = { ...fields };
  const known = droppedFields().get(t);
  if (known) {
    for (const key of Object.keys(current) as Field[]) {
      if (known.has(F[key])) {
        delete current[key];
        omitted.push(key);
      }
    }
  }
  if (missingTables().has(t))
    return Object.assign(decode({ id: id || "", fields: {} }), { omitted });
  for (let attempt = 0; attempt < 6; attempt++) {
    try {
      if (!Object.keys(current).length) {
        if (!id) throw Error("Airtable write had no fields to save.");
        const row = await get(t, id);
        return Object.assign(row, { omitted });
      }
      const row = decode(
        await request<Row>(t, id ? "/" + id : "", id ? "PATCH" : "POST", {
          fields: encode(current),
        }),
      );
      return Object.assign(row, { omitted });
    } catch (error) {
      if (!(error instanceof AirtableError)) throw error;
      if (error.missingTable) {
        missingTables().add(t);
        if (t === "payments")
          return Object.assign(decode({ id: id || "", fields: {} }), {
            omitted,
          });
        throw error;
      }
      const keys = (Object.keys(current) as Field[]).filter((key) =>
        error.missingFields.includes(F[key]),
      );
      if (!keys.length) throw error;
      const set = droppedFields().get(t) ?? new Set<string>();
      for (const key of keys) {
        set.add(F[key]);
        delete current[key];
        omitted.push(key);
      }
      droppedFields().set(t, set);
    }
  }
  throw Error("Airtable write failed.");
}
export async function uploadAttachment(
  recordId: string,
  field: Field,
  file: { name: string; type: string; bytes: Buffer },
) {
  const { AIRTABLE_BASE_ID: base, AIRTABLE_TOKEN: token } = process.env;
  if (!base || !token) throw Error("Airtable is not configured.");
  if (!idPattern.test(recordId)) throw Error("Invalid record.");
  const url =
    "https://content.airtable.com/v0/" +
    encodeURIComponent(base) +
    "/" +
    recordId +
    "/" +
    encodeURIComponent(F[field]) +
    "/uploadAttachment";
  const res = await fetch(url, {
    method: "POST",
    headers: {
      Authorization: "Bearer " + token,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      contentType: file.type,
      filename: file.name.replace(/[^\w.\- ]+/g, ""),
      file: file.bytes.toString("base64"),
    }),
    signal: AbortSignal.timeout(20000),
  });
  if (res.ok) return;
  if (res.status === 404 || res.status === 422)
    throw Error("Photo upload is not available on this base yet.");
  throw Error("Photo upload failed.");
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
