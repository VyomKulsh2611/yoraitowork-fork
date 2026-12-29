import { z } from "zod";

import { defineFinanceTool, type FinanceTool } from "../tools/registry";
import { fitsLayout, layoutSpecSchema, readLayoutForm } from "./layout-form";
import { readPdfLines, type PdfPageLines } from "./pdf-words";

/**
 * Reads every PDF in a folder (and the folders in it) with the layout that fits it: `document.read_folder`.
 *
 * A flow names its files one by one, so a month with a different number of documents would need a different flow. Here
 * the person points at the folder and the flow gets one entry per file, however many there are. Every file is accounted
 * for: what was read and with which layout, and for the rest why not (a scan, a document in no known layout, a damaged
 * file, not a PDF). One bad file never stops the others from being read.
 */

const MAX_FILE_BYTES = 10 * 1024 * 1024;
const SKIPPED = /^\.|^~\$|^Thumbs\.db$|^desktop\.ini$|\.(?:tmp|part|crdownload|download)$/i;

const fileSchema = z.object({
  /** Path inside the folder, with forward slashes. */
  file: z.string(),
  /** The folder the file is in, relative to the folder given; "" for the folder itself. */
  folder: z.string(),
  name: z.string(),
  bytes: z.number().int().nonnegative(),
  sha256: z.string().optional(),
  pages: z.number().int().nonnegative().optional(),
  /** Characters of text in the file. A scan with a stamp or a page number on it has a few; a document has hundreds. */
  characters: z.number().int().nonnegative().optional(),
  /**
   * read: a layout fits and the data is here. no_layout: it has text, but none of the layouts fits. no_text: every
   * page is a picture (a scan or photo). failed: it could not be opened or read. not_pdf: another kind of file.
   */
  status: z.enum(["read", "no_layout", "no_text", "failed", "not_pdf"]),
  /** The name of the layout that fits. */
  layout: z.string().optional(),
  data: z.record(z.string(), z.unknown()).optional(),
  warnings: z.array(z.string()),
  /** Why the file was not read. */
  reason: z.string().optional(),
});
type FolderFile = z.infer<typeof fileSchema>;

const NOT_READ = {
  no_layout: "It has text, but it is not one of the documents this step knows.",
  no_text: "It is a scan or photo, so there is no text to read.",
  not_pdf: "It is not a PDF.",
} as const;

async function listFiles(root: string, recursive: boolean, limit: number): Promise<Array<{ path: string; folder: string; name: string }>> {
  const { readdir, stat } = await import("node:fs/promises");
  const { join } = await import("node:path");
  const info = await stat(root).catch(() => null);
  if (!info) throw new Error(`There is no folder at ${root}.`);
  if (!info.isDirectory()) throw new Error(`${root} is a file. Choose the folder that holds the documents.`);
  const found: Array<{ path: string; folder: string; name: string }> = [];
  const visit = async (dir: string, folder: string): Promise<void> => {
    const entries = (await readdir(dir, { withFileTypes: true })).sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
    for (const entry of entries) {
      if (SKIPPED.test(entry.name)) continue;
      if (entry.isDirectory()) {
        if (recursive) await visit(join(dir, entry.name), folder ? `${folder}/${entry.name}` : entry.name);
      } else if (entry.isFile()) {
        if (found.length >= limit) throw new Error(`The folder ${root} holds more than ${limit} files. Choose the folder of one period, or raise maxFiles.`);
        found.push({ path: join(dir, entry.name), folder, name: entry.name });
      }
    }
  };
  await visit(root, "");
  return found;
}

export const documentReadFolderTool = defineFinanceTool({
  name: "document.read_folder",
  title: "Read every form in a folder",
  description: "Read all the text PDFs in a folder, and the folders in it, each with the layout spec that fits it (see document.read_layout for specs). Use it when the number of documents changes from period to period: a month of customs entries, supplier invoices or statements. Returns one entry per file: the layout used, its data and warnings, or why it was not read (a scan, no layout fits, damaged, not a PDF). One bad file does not stop the rest. Load the entries with data.records to match them up in SQL.",
  category: "data",
  sideEffect: "read",
  inputSchema: z.object({
    path: z.string().min(1),
    /** The documents to expect, in order; the first layout that fits a file reads it. */
    layouts: z.array(z.object({ name: z.string().min(1), spec: layoutSpecSchema })).min(1),
    /** Look in the folders inside the folder too (default true). */
    recursive: z.boolean().optional(),
    maxFiles: z.number().int().positive().max(20_000).optional(),
  }),
  outputSchema: z.object({
    path: z.string(),
    files: z.array(fileSchema),
    counts: z.object({ files: z.number().int(), read: z.number().int(), noLayout: z.number().int(), noText: z.number().int(), failed: z.number().int(), notPdf: z.number().int() }),
  }),
  async run(input) {
    const names = new Set<string>();
    for (const layout of input.layouts) {
      if (names.has(layout.name)) throw new Error(`Layout ${layout.name} is listed twice.`);
      names.add(layout.name);
    }
    const { readFile, stat } = await import("node:fs/promises");
    const { createHash } = await import("node:crypto");
    const listed = await listFiles(input.path, input.recursive !== false, input.maxFiles ?? 2_000);
    if (!listed.some((entry) => /\.pdf$/i.test(entry.name))) throw new Error(`There are no PDF files in ${input.path}. Choose the folder that holds the documents.`);
    const files: FolderFile[] = [];
    for (const entry of listed) {
      const base = { file: entry.folder ? `${entry.folder}/${entry.name}` : entry.name, folder: entry.folder, name: entry.name, bytes: 0, warnings: [] as string[] };
      if (!/\.pdf$/i.test(entry.name)) {
        files.push({ ...base, bytes: (await stat(entry.path)).size, status: "not_pdf", reason: NOT_READ.not_pdf });
        continue;
      }
      let bytes: Buffer;
      let pages: PdfPageLines[];
      try {
        base.bytes = (await stat(entry.path)).size;
        if (base.bytes === 0) throw new Error("The file is empty.");
        if (base.bytes > MAX_FILE_BYTES) throw new Error(`The file is ${Math.ceil(base.bytes / 1024 / 1024)} MB; the limit is ${MAX_FILE_BYTES / 1024 / 1024} MB.`);
        bytes = await readFile(entry.path);
        pages = await readPdfLines(new Uint8Array(bytes.buffer, bytes.byteOffset, bytes.byteLength));
      } catch (error) {
        files.push({ ...base, status: "failed", reason: `It could not be opened: ${error instanceof Error ? error.message : String(error)}` });
        continue;
      }
      const seen = { ...base, sha256: createHash("sha256").update(bytes).digest("hex"), pages: pages.length, characters: pages.reduce((sum, page) => sum + page.lines.reduce((count, line) => count + line.words.reduce((chars, word) => chars + word.text.length, 0), 0), 0) };
      const layout = input.layouts.find((candidate) => fitsLayout(pages, candidate.spec));
      if (!layout) {
        const status = pages.some((page) => page.lines.length > 0) ? "no_layout" as const : "no_text" as const;
        files.push({ ...seen, status, reason: NOT_READ[status] });
        continue;
      }
      try {
        const { data, warnings } = readLayoutForm(pages, layout.spec);
        files.push({ ...seen, status: "read", layout: layout.name, data, warnings });
      } catch (error) {
        files.push({ ...seen, status: "failed", layout: layout.name, reason: error instanceof Error ? error.message : String(error) });
      }
    }
    const count = (status: FolderFile["status"]) => files.filter((file) => file.status === status).length;
    return {
      path: input.path,
      files,
      counts: { files: files.length, read: count("read"), noLayout: count("no_layout"), noText: count("no_text"), failed: count("failed"), notPdf: count("not_pdf") },
    };
  },
});

export const layoutFolderOperations: FinanceTool[] = [documentReadFolderTool];
