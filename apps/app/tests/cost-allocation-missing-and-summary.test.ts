import { describe, expect, test } from "bun:test";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { openXlsxWorkbook } from "@openwork/workbook";

import { allocateCostsTool } from "../src/finance/operations/allocation";

// Three made-up orders share the cost of two containers. The second container's freight bill has not come, and nobody
// has said what the third order's inspection cost.

const heads = [
  { id: "freight", label: "Freight", from: "pool" },
  { id: "handling", label: "Handling", from: "pool" },
];
const order = (name: string, container: string, kg: number, fee: number | null, city: string) => ({
  name,
  fields: { city, container },
  shares: [{ source: container, of: "Weight", amount: kg }],
  pools: [
    { head: "freight", parts: [{ label: "Freight", source: container, head: "freight" }] },
    { head: "handling", parts: [{ label: "Handling", source: container, head: "handling" }, { label: "Inspection fee", amount: fee }] },
  ],
  lines: [{ quantity: 2, unitPrice: 100 }, { quantity: 1, unitPrice: 200 }],
});
const request = {
  title: "Containers of the month",
  heads,
  sources: [
    { id: "C1", label: "Container C1", amounts: { Weight: 1000, freight: 500, handling: 100 } },
    { id: "C2", label: "Container C2", amounts: { Weight: 400, freight: null, handling: 80 } },
  ],
  documents: [order("O-1", "C1", 600, 10, "Pune"), order("O-2", "C2", 100, 10, "Delhi"), order("O-3", "C1", 100, null, "Pune")],
};

async function run(input: Record<string, unknown>) {
  const dir = mkdtempSync(join(tmpdir(), "yoraito-allocate-missing-"));
  try {
    const path = join(dir, "allocation.xlsx");
    const out = await allocateCostsTool.run({ path, ...input }) as any;
    const workbook = await openXlsxWorkbook(new Uint8Array(readFileSync(path)));
    const sheets: Record<string, Array<{ reference: string; value?: string; formula?: string }>> = {};
    for (const sheet of workbook.sheets) sheets[sheet.name] = (await workbook.readSheet(sheet)).cells.map((cell) => ({ reference: cell.reference, value: cell.displayedValue ?? cell.rawValue, formula: cell.formula }));
    return { out, names: workbook.sheets.map((sheet) => sheet.name), sheets };
  } finally {
    rmSync(dir, { recursive: true, force: true });
  }
}
const values = (cells: Array<{ reference: string; value?: string }>, row: number) => cells.filter((cell) => cell.reference.replace(/[A-Z]+/, "") === String(row)).map((cell) => cell.value);

describe("a cost that was not given", () => {
  test("is said to be missing on the sheet, in the issues and in the status; it is never a silent zero", async () => {
    const { out, sheets } = await run(request);
    expect(out.issues.map((issue: any) => [issue.document, issue.message])).toEqual([
      ["O-2", "Freight for Container C2 was not given, so it is missing from the total cost."],
      ["O-3", "Inspection fee was not given, so it is missing from the total cost."],
    ]);
    expect(out.documents.map((doc: any) => doc.missing)).toEqual([undefined, ["Container C2: Freight"], ["Inspection fee"]]);
    expect(out.costBuildUp.map((entry: any) => entry.status)).toEqual(["OK", "INCOMPLETE", "INCOMPLETE"]);
    // The rest of the document is still worked out: handling 80 x 100/400 + the fee of 10.
    expect(out.documents[1].totals).toMatchObject({ purchaseValue: 400, amounts: { freight: 0, handling: 30 }, totalCost: 430 });
    expect(out.sources[1]).toEqual({ id: "C2", heads: { Weight: { total: 400, allocatedBefore: 0, thisWorkbook: 100, remaining: 300 }, handling: { total: 80, allocatedBefore: 0, thisWorkbook: 20, remaining: 60 } }, missing: ["freight"] });
    // On the sheet the figure can be typed over MISSING: the formulas read it with N() and the note goes away.
    const sheet = sheets["O-2"]!;
    const missing = sheet.find((cell) => cell.value === "MISSING")!;
    const at = missing.reference.slice(1);
    expect(sheet.find((cell) => cell.reference === `E${at}`)?.formula).toBe(`N(C${at})*D${at}`);
    expect(sheet.find((cell) => cell.reference === "A3")).toMatchObject({ value: "NOT COMPLETE: 1 of the costs below not given, so the total cost is too low" });
    expect(sheet.find((cell) => cell.reference === "A3")?.formula).toStartWith("IF(COUNTIF(");
    expect(sheets["O-1"]!.some((cell) => cell.value === "MISSING" || cell.value?.startsWith("NOT COMPLETE"))).toBe(false);
  });

  test("without the figure to share by, none of the source's costs can be taken, and that is one issue", async () => {
    const { out } = await run({ ...request, sources: [{ id: "C1", label: "Container C1", amounts: { Weight: null, freight: 500, handling: null } }, request.sources[1]], documents: [request.documents[0]] });
    expect(out.issues.map((issue: any) => issue.message)).toEqual(["Container C1: its weight was not given, so the share of its costs cannot be worked out. None of them is in the total cost."]);
    expect(out.documents[0].missing).toEqual(["Container C1: Weight", "Container C1: Handling"]);
    expect(out.documents[0].totals.totalCost).toBe(410);
  });

  test("a cost of 0 is a cost that was given", async () => {
    const { out } = await run({ ...request, sources: [{ ...request.sources[0], amounts: { Weight: 1000, freight: 0, handling: 0 } }], documents: [request.documents[0]] });
    expect(out.issues).toEqual([]);
    expect(out.costBuildUp[0]).toMatchObject({ totalCost: 410, status: "OK" });
  });
});

describe("the Summary sheet, findings and labels", () => {
  test("one row per document linked to its sheet, and the issues at the top of Checks", async () => {
    const { names, sheets, out } = await run({
      ...request,
      labels: { document: "Order", source: "Container" },
      findings: [{ document: "O-1", message: "The packing list is not in the folder." }, { document: null, source: "C9", message: "No order draws on this container." }],
      issuesFirst: true,
      summary: { fields: [{ field: "city", label: "City" }] },
    });
    expect(names).toEqual(["Summary", "Checks", "O-1", "O-2", "O-3"]);
    const summary = sheets.Summary!;
    expect(values(summary, 2)).toEqual(["3 sheets: 0 in order, 1 to check, 2 with a cost missing. The Checks sheet lists 4 issues."]);
    expect(values(summary, 4)).toEqual(["Order", "City", "Quantity", "Purchase value", "Freight", "Handling", "Total cost", "Issues", "Status"]);
    expect(values(summary, 5)).toEqual(["O-1", "Pune", "3", "400", "300", "70", "770", "1", "CHECK"]);
    expect(values(summary, 6)).toEqual(["O-2", "Delhi", "3", "400", "0", "30", "430", "1", "INCOMPLETE"]);
    expect(values(summary, 8)).toEqual(["Total", "9", "1200", "350", "110", "1660"]);
    expect(summary.find((cell) => cell.reference === "G5")?.formula).toStartWith("'O-1'!$");
    const checks = sheets.Checks!;
    expect(values(checks, 4)).toEqual(["Issues"]);
    expect(values(checks, 5)).toEqual(["Order", "Container", "Issue"]);
    expect(values(checks, 6)).toEqual(["O-1", "The packing list is not in the folder."]);
    expect(values(checks, 7)).toEqual(["C9", "No order draws on this container."]);
    expect(checks.filter((cell) => cell.value === "Issues")).toHaveLength(1);
    expect(checks.some((cell) => cell.value === "Total cost by order")).toBe(true);
    expect(out.issues).toHaveLength(4);
    // The tables below the issues point at their own rows: carried forward + taken = at the start, for each head.
    const formula = checks.find((cell) => cell.formula && /^C\d+-D\d+-E\d+$/.test(cell.formula))!;
    expect(formula.formula).toBe(`C${formula.reference.slice(1)}-D${formula.reference.slice(1)}-E${formula.reference.slice(1)}`);
  });

  test("a month of 40 documents is written, and Summary is a reserved name only when it is asked for", async () => {
    const documents = Array.from({ length: 40 }, (_, index) => order(`O-${index + 1}`, "C1", 10, 1, "Pune"));
    const { names } = await run({ ...request, documents, summary: {} });
    expect(names).toHaveLength(42);
    const named = [order("Summary", "C1", 10, 1, "Pune")];
    expect((await run({ ...request, documents: named })).names).toEqual(["Checks", "Summary"]);
    await expect(run({ ...request, documents: named, summary: {} })).rejects.toThrow("reserves");
  });
});
