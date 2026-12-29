import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";

import { documentReadLayoutTool, layoutSpecSchema } from "../src/finance/operations/layout-form";

// A made-up paint supplier's invoice: no numbered headings, a decimal comma, items with several batches, a best-before
// date under some batches, and an item whose batches are printed on the next page.

const SPEC = layoutSpecSchema.parse({
  name: "Paint supplier invoice (test form)",
  identify: { lines: ["^PAINTWORKS INVOICE$"], message: "Not a paint supplier invoice." },
  numbers: { decimal: "," },
  header: [{ kind: "after", label: ["Invoice", "no."], fields: [{ field: "invoiceNo", index: 0 }] }],
  distinct: { field: "invoiceNo", message: "Several invoices in one file: {values}." },
  defaults: { items: [] },
  pages: [{
    title: "^Item Quantity Price Amount$",
    readers: [
      {
        kind: "records", list: "items", after: "^Item Quantity Price Amount$", stop: "^Thank you",
        start: "^(?<code>\\S+) (?<name>.+) (?<quantity>[\\d.]+) (?<unit>TIN|BOX) (?<price>[\\d.,]+) (?<amount>[\\d.,]+)$",
        then: [
          { line: "^Batch (?<batch>\\S+): (?<quantity>\\S+) ", list: "batches" },
          { line: "^Best before (?<bestBefore>\\S+)$", last: "batches" },
          { line: "^Customs code (?<customsCode>\\S+)$" },
        ],
        types: { quantity: "number", price: "number", amount: "number" },
      },
      { kind: "after", label: ["Invoice", "total"], fields: [{ field: "total", index: 0, type: "number" }] },
    ],
  }],
  checks: [
    { each: "items", near: ["sum(batches[].quantity)", "quantity"], message: "Item {code}: the batches add up to {a}, the item to {b}." },
    { near: ["sum(items[].amount)", "total"], tolerance: 0.01, message: "The items add up to {a}, the invoice total is {b}." },
  ],
});

const PAGE_1 = [
  "PAINTWORKS INVOICE", "Invoice no. PW-77", "Item Quantity Price Amount",
  "R-10/A Red lacquer 1 l 1.200 TIN 2,50 3.000,00", "Customs code 3208", "Batch 0045: 1.000 TIN", "Best before 2027-01-31", "Batch 0046: 200 TIN",
  "Glossy, for metal", "B-20 Blue lacquer 30 BOX 10,05 301,50",
];
const PAGE_2 = ["PAINTWORKS INVOICE", "Invoice no. PW-77", "Item Quantity Price Amount", "Batch 0099: 30 BOX", "Best before 2028-06-30", "Invoice total 3.301,50", "Thank you", "Batch 1: 5 of the sample tins is a gift"];

async function read(pages: string[][]) {
  const pdf = await PDFDocument.create();
  const font = await pdf.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = pdf.addPage([595, 842]);
    lines.forEach((text, index) => page.drawText(text, { x: 50, y: 780 - index * 14, size: 9, font }));
  }
  const dir = mkdtempSync(join(tmpdir(), "yoraito-line-records-"));
  try {
    const path = join(dir, "invoice.pdf");
    writeFileSync(path, await pdf.save());
    return await documentReadLayoutTool.run({ path, spec: SPEC }) as { data: any; warnings: string[] };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}

describe("records recognised line by line", () => {
  test("items with their batches and dates, over a page break, with a decimal comma", async () => {
    const { data, warnings } = await read([PAGE_1, PAGE_2]);
    expect(warnings).toEqual([]);
    expect(data).toEqual({
      invoiceNo: "PW-77",
      total: 3301.5,
      items: [
        {
          code: "R-10/A", name: "Red lacquer 1 l", quantity: 1200, unit: "TIN", price: 2.5, amount: 3000, customsCode: "3208",
          batches: [{ batch: "0045", quantity: 1000, bestBefore: "2027-01-31" }, { batch: "0046", quantity: 200 }],
        },
        { code: "B-20", name: "Blue lacquer", quantity: 30, unit: "BOX", price: 10.05, amount: 301.5, batches: [{ batch: "0099", quantity: 30, bestBefore: "2028-06-30" }] },
      ],
    });
  });

  test("a missing batch, a number that cannot be read and a line without its record are said, not dropped", async () => {
    const { data, warnings } = await read([["PAINTWORKS INVOICE", "Invoice no. PW-78", "Item Quantity Price Amount", "Batch 0001: 5 TIN", "R-10 Red 12 TIN 1,00 12,00", "Batch 0045: 1O TIN", "Batch 0046: 2 TIN", "Invoice total 12,00"]]);
    expect(data.items[0].batches).toEqual([{ batch: "0045" }, { batch: "0046", quantity: 2 }]);
    expect(warnings).toEqual([
      'Page 1: "Batch 0001: 5 TIN" comes before the first line of any of the items, so it was not used.',
      'Page 1: "1O" in "Batch 0045: 1O TIN" is not a number, so quantity was not read.',
      "Item R-10: the batches add up to 2, the item to 12.",
    ]);
  });

  test("a rule names a new entry or the last one, not both", () => {
    const reader = { kind: "records", list: "items", start: "^A", then: [{ line: "^B", list: "b", last: "b" }] };
    expect(() => layoutSpecSchema.parse({ name: "x", identify: { lines: ["A"], message: "" }, pages: [{ title: "A", readers: [reader] }] })).toThrow();
  });
});
