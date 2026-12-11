import "server-only";
import { readFile } from "node:fs/promises";
import sharp from "sharp";
import { list, str, num } from "./db";
import { formatPhone } from "./format";
export function safeUrl(value: string) {
  try {
    const u = new URL(value);
    return ["https:", "http:"].includes(u.protocol) ? u.href : "";
  } catch {
    return "";
  }
}
const neutral = "#2f6290";
export function brandColor(value = "") {
  const color = value || process.env.BRAND_COLOR || neutral;
  return /^#[a-f\d]{6}$/i.test(color) ? color : neutral;
}
export async function brand() {
  const [s] = await list("settings");
  if (!s) throw Error("Create the business Settings record first.");
  return {
    name:
      str(s, "Business Name") || process.env.BUSINESS_NAME || "Service office",
    color: brandColor(str(s, "Brand Color")),
    phone: formatPhone(str(s, "Phone")),
    email: str(s, "Email"),
    website: safeUrl(str(s, "Website")),
    terms:
      s.fields["Default Payment Terms Days"] == null
        ? 30
        : num(s, "Default Payment Terms Days"),
    // Airtable percent fields are decimals. 8.25% arrives as 0.0825.
    tax: num(s, "Default Tax Rate"),
    prefix: str(s, "Invoice Prefix").trim(),
    attachment: (s.fields.Logo as { url: string }[] | undefined)?.[0]?.url,
  };
}
export async function tryBrand(): Promise<Awaited<ReturnType<typeof brand>>> {
  try {
    return await brand();
  } catch {
    return {
      name: process.env.BUSINESS_NAME || "Service office",
      color: brandColor(),
      phone: "",
      email: "",
      website: "",
      terms: 30,
      tax: 0,
      prefix: "",
      attachment: undefined,
    };
  }
}
export async function logo(b: Awaited<ReturnType<typeof brand>>) {
  let data: Buffer | undefined;
  if (b.attachment) {
    const u = new URL(b.attachment);
    if (
      u.protocol === "https:" &&
      /(^|\.)(airtableusercontent\.com|airtable\.com)$/.test(u.hostname)
    ) {
      const r = await fetch(u, {
        redirect: "error",
        signal: AbortSignal.timeout(10000),
      });
      if (r.ok) data = Buffer.from(await r.arrayBuffer());
    }
  }
  if (!data && process.env.BRAND_LOGO_PATH)
    data = await readFile(process.env.BRAND_LOGO_PATH);
  return data
    ? await sharp(data, { limitInputPixels: 25e6 })
        .resize(400, 400, { fit: "inside", withoutEnlargement: true })
        .png()
        .toBuffer()
    : undefined;
}
export const money = (n: number) =>
  new Intl.NumberFormat("en-US", { style: "currency", currency: "USD" }).format(
    n,
  );
