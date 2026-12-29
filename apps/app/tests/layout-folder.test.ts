import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { PDFDocument, StandardFonts } from "pdf-lib";

import { documentReadFolderTool } from "../src/finance/operations/layout-folder";

// Two made-up forms, a delivery note and a weighbridge slip, in folders per delivery, with the files people leave
// among them: a scan, a letter, a damaged PDF, a spreadsheet and an Office lock file.

const layouts = [
  { name: "note", spec: { name: "Delivery note", identify: { lines: ["^DELIVERY NOTE$"], message: "Not a delivery note." }, header: [{ kind: "after", label: ["Note"], fields: [{ field: "no", index: 0 }] }], distinct: { field: "no", message: "The file holds several notes: {values}." }, pages: [{ title: "DELIVERY NOTE", readers: [] }] } },
  { name: "slip", spec: { name: "Weighbridge slip", identify: { lines: ["^WEIGHBRIDGE$"], message: "Not a slip." }, pages: [{ title: "WEIGHBRIDGE", readers: [{ kind: "after", label: ["Net"], fields: [{ field: "net", index: 0, type: "number" }] }] }] } },
];

async function pdf(...pages: string[][]): Promise<Uint8Array> {
  const doc = await PDFDocument.create();
  const font = await doc.embedFont(StandardFonts.Helvetica);
  for (const lines of pages) {
    const page = doc.addPage([400, 400]);
    lines.forEach((text, index) => page.drawText(text, { x: 40, y: 360 - index * 16, size: 10, font }));
  }
  return doc.save();
}

async function inFolder<T>(run: (dir: string) => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "yoraito-folder-"));
  try { return await run(dir); } finally { rmSync(dir, { recursive: true, force: true }); }
}

describe("document.read_folder", () => {
  test("reads each file with the layout that fits it and says why the others were not read", async () => {
    await inFolder(async (dir) => {
      mkdirSync(join(dir, "D-1", "papers"), { recursive: true });
      mkdirSync(join(dir, "D-2"));
      writeFileSync(join(dir, "D-1", "note.pdf"), await pdf(["DELIVERY NOTE", "Note N-1"]));
      writeFileSync(join(dir, "D-1", "papers", "slip.PDF"), await pdf(["WEIGHBRIDGE", "Net 1,250.5 kg"]));
      writeFileSync(join(dir, "D-1", "photo.pdf"), await pdf([]));
      writeFileSync(join(dir, "D-2", "two notes.pdf"), await pdf(["DELIVERY NOTE", "Note N-2"], ["DELIVERY NOTE", "Note N-3"]));
      writeFileSync(join(dir, "D-2", "letter.pdf"), await pdf(["Dear customer"]));
      writeFileSync(join(dir, "damaged.pdf"), "%PDF-1.6 cut short");
      writeFileSync(join(dir, "empty.pdf"), "");
      writeFileSync(join(dir, "register.xlsx"), "x");
      writeFileSync(join(dir, "~$register.xlsx"), "x");
      const out = await documentReadFolderTool.run({ path: dir, layouts }) as any;
      expect(out.counts).toEqual({ files: 8, read: 2, noLayout: 1, noText: 1, failed: 3, notPdf: 1 });
      const by = Object.fromEntries(out.files.map((file: any) => [file.file, file]));
      expect(by["D-1/note.pdf"]).toMatchObject({ folder: "D-1", name: "note.pdf", status: "read", layout: "note", data: { no: "N-1" }, pages: 1, warnings: [] });
      expect(by["D-1/papers/slip.PDF"]).toMatchObject({ folder: "D-1/papers", status: "read", layout: "slip", data: { net: 1250.5 } });
      expect(by["D-1/photo.pdf"]).toMatchObject({ status: "no_text", reason: "It is a scan or photo, so there is no text to read." });
      expect(by["D-2/letter.pdf"]).toMatchObject({ status: "no_layout", characters: "Dearcustomer".length });
      expect(by["D-2/two notes.pdf"]).toMatchObject({ status: "failed", layout: "note", reason: "The file holds several notes: N-2, N-3." });
      expect(by["damaged.pdf"].reason).toStartWith("It could not be opened: ");
      expect(by["empty.pdf"].reason).toBe("It could not be opened: The file is empty.");
      expect(by["register.xlsx"].status).toBe("not_pdf");
      const top = await documentReadFolderTool.run({ path: dir, layouts, recursive: false }) as any;
      expect(top.files.map((file: any) => file.file)).toEqual(["damaged.pdf", "empty.pdf", "register.xlsx"]);
    });
  });

  test("a wrong folder is refused in plain words", async () => {
    await inFolder(async (dir) => {
      await expect(documentReadFolderTool.run({ path: join(dir, "nothing"), layouts })).rejects.toThrow("There is no folder at");
      writeFileSync(join(dir, "notes.txt"), "x");
      await expect(documentReadFolderTool.run({ path: join(dir, "notes.txt"), layouts })).rejects.toThrow("is a file. Choose the folder");
      await expect(documentReadFolderTool.run({ path: dir, layouts })).rejects.toThrow("There are no PDF files in");
      writeFileSync(join(dir, "a.pdf"), "x");
      await expect(documentReadFolderTool.run({ path: dir, layouts, maxFiles: 1 })).rejects.toThrow("holds more than 1 files");
    });
  });
});
