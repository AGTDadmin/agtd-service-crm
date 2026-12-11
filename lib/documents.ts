import "server-only";
import { PDFDocument, rgb } from "pdf-lib";
import fontkit from "@pdf-lib/fontkit";
import { readFile } from "node:fs/promises";
import { brand, logo, money } from "./brand";
import { get, list, arr, linked, str, num, type Row } from "./db";
import {
  breakdown,
  businessContactLine,
  invoiceLabel,
  quoteLabel,
  type Breakdown,
} from "./format";
export type Kind = "quotes" | "invoices";
export function rowFigures(kind: Kind, record: Row, lines: Row[]): Breakdown {
  const quote = kind === "quotes";
  const mine = lines.filter((line) =>
    linked(line, quote ? "Quote" : "Invoice", record.id),
  );
  return breakdown({
    lines: mine.map((line) => ({
      id: line.id,
      quantity: num(line, "Quantity"),
      unitPrice: num(line, "Unit Price"),
    })),
    taxRate: num(record, "Tax Rate"),
    amountPaid: quote ? 0 : num(record, "Amount Paid"),
    fallback: mine.length
      ? undefined
      : {
          subtotal: num(record, "Subtotal"),
          tax: num(record, "Tax"),
          total: num(record, "Total"),
          balance: quote ? num(record, "Total") : num(record, "Balance"),
        },
  });
}
export async function documentData(kind: Kind, record: Row) {
  const quote = kind === "quotes";
  const clientId = arr(record, "Client")[0];
  if (!clientId) throw Error("Link a client before continuing.");
  const [client, lines, b] = await Promise.all([
    get("clients", clientId),
    list(quote ? "ql" : "il"),
    brand(),
  ]);
  return {
    kind,
    record,
    client,
    b,
    lines: lines.filter((line) =>
      linked(line, quote ? "Quote" : "Invoice", record.id),
    ),
    totals: rowFigures(kind, record, lines),
    label: quote
      ? quoteLabel(str(record, "Quote Number"))
      : invoiceLabel(
          b.prefix,
          str(record, "Invoice Number"),
          str(record, "Label"),
        ),
    title: quote ? str(record, "Title") : "Invoice",
    until: str(record, quote ? "Valid Until" : "Due Date"),
  };
}
export async function pdf(d: Awaited<ReturnType<typeof documentData>>) {
  const doc = await PDFDocument.create();
  doc.registerFontkit(fontkit);
  const font = await doc.embedFont(
    await readFile(
      process.env.PDF_FONT_PATH ||
        "/usr/share/fonts/truetype/dejavu/DejaVuSans.ttf",
    ),
    { subset: true },
  );
  const c = d.b.color.slice(1),
    accent = rgb(
      ...([0, 2, 4].map((i) => parseInt(c.slice(i, i + 2), 16) / 255) as [
        number,
        number,
        number,
      ]),
    );
  let page = doc.addPage([612, 792]),
    y = 740;
  const fresh = () => {
    page = doc.addPage([612, 792]);
    y = 740;
  };
  function line(s: string, size = 11, color = rgb(0.12, 0.16, 0.2)) {
    for (const para of s.replace(/[\r\t]/g, " ").split("\n")) {
      for (const part of wrap(para, size)) draw(part);
    }
    function wrap(para: string, size: number) {
      if (!para) return [""];
      const out: string[] = [];
      let buf = "";
      const push = (value: string) => {
        if (value) out.push(value);
      };
      for (const word of para.split(" ")) {
        if (!word) continue;
        if (font.widthOfTextAtSize(word, size) > 500) {
          push(buf);
          buf = "";
          let chunk = "";
          for (const ch of word) {
            if (font.widthOfTextAtSize(chunk + ch, size) > 500) {
              push(chunk);
              chunk = ch;
            } else chunk += ch;
          }
          buf = chunk;
          continue;
        }
        const next = buf ? buf + " " + word : word;
        if (buf && font.widthOfTextAtSize(next, size) > 500) {
          push(buf);
          buf = word;
        } else buf = next;
      }
      push(buf);
      return out.length ? out : [""];
    }
    function draw(v: string) {
      if (y < 55) fresh();
      page.drawText(v, { x: 48, y, font, size, color });
      y -= size + 6;
    }
  }
  const bytes = await logo(d.b);
  if (bytes) {
    const img = await doc.embedPng(bytes);
    const k = 58 / Math.max(img.width, img.height);
    page.drawImage(img, {
      x: 48,
      y: y - 44,
      width: img.width * k,
      height: img.height * k,
    });
    y -= 65;
  }
  line(d.b.name, 20, accent);
  const contact = businessContactLine(d.b);
  if (contact) line(contact, 9);
  y -= 10;
  line(d.label, 23, accent);
  if (d.kind === "quotes") {
    line(d.title, 15);
    line("Billing frequency: " + str(d.record, "Proposed Billing Frequency"));
  }
  line(
    "Issued " +
      str(d.record, "Issue Date") +
      "     " +
      (d.kind === "quotes" ? "Valid until " : "Due ") +
      d.until,
  );
  line(str(d.client, "Name"), 14);
  if (str(d.client, "Service Address"))
    line("Service address: " + str(d.client, "Service Address"));
  if (str(d.record, "Period Start"))
    line(
      "Service period: " +
        str(d.record, "Period Start") +
        " to " +
        str(d.record, "Period End"),
    );
  y -= 15;
  for (const l of d.lines) {
    line(str(l, "Description"), 12);
    line(
      num(l, "Quantity") +
        " x " +
        money(num(l, "Unit Price")) +
        " = " +
        money(d.totals.lineTotal(l.id)),
      10,
    );
    y -= 7;
  }
  line("Subtotal   " + money(d.totals.subtotal));
  line("Tax   " + money(d.totals.tax));
  line("Total   " + money(d.totals.total), 16);
  if (d.kind === "invoices") {
    line("Amount paid   " + money(d.totals.paid));
    line("Balance   " + money(d.totals.balance), 15, accent);
  }
  if (str(d.record, "Notes")) line(str(d.record, "Notes"));
  return Buffer.from(await doc.save());
}
