import { z } from "zod";
import { defineFinanceTool, type FinanceTool } from "../tools/registry";
import { dataSnapshotTool } from "./data-snapshot";
import { dataParquetTool } from "./data-parquet";

function dataRoot(): string { return process.env.YORAITO_DATA_DIR?.trim() || "data"; }

export const dataRecordsTool = defineFinanceTool({
  name: "data.records",
  title: "Snapshot connector records",
  description: "Turn arrays of connector or analysis records into an immutable snapshot and Parquet tables without writing an intermediate file by hand. Name nested fields that differ from record to record (the data read from different documents) in json: they are kept as JSON text, to be read in SQL with the JSON functions (column->>'$.a.b').",
  category: "data",
  sideEffect: "artifact",
  inputSchema: z.object({
    snapshotId: z.string().regex(/^[a-zA-Z0-9_-]{1,80}$/).optional(),
    entity: z.string().max(200).optional(),
    period: z.string().max(40).optional(),
    tables: z.array(z.object({
      table: z.string().regex(/^[a-zA-Z_][a-zA-Z0-9_]{0,63}$/),
      records: z.array(z.record(z.string(), z.unknown())),
      /** Columns the table always has. A record without one gets null, and the table loads even when there are no records (a sheet nobody filled in). */
      columns: z.array(z.string().min(1)).min(1).optional(),
      /** Fields kept as JSON text instead of a typed nested column, whose shape and types would be guessed from the records at hand. */
      json: z.array(z.string().min(1)).optional(),
      filename: z.string().regex(/^[a-zA-Z0-9_.-]{1,120}$/).optional(),
    }).refine((entry) => entry.records.length > 0 || Boolean(entry.columns), { message: "There are no records, so name the table's columns.", path: ["records"] })).min(1),
  }),
  outputSchema: z.object({
    snapshotId: z.string(),
    manifestPath: z.string(),
    files: z.array(z.object({ name: z.string(), sourceHash: z.string(), bytes: z.number().int().nonnegative() })),
    parquet: z.array(z.object({
      table: z.string(), file: z.string(), parquetHash: z.string(), rows: z.number().int().nonnegative(),
      columns: z.array(z.object({ name: z.string(), type: z.string() })),
    })),
  }),
  async run(input) {
    const { mkdtemp, writeFile, rm } = await import("node:fs/promises");
    const { join } = await import("node:path");
    const { tmpdir } = await import("node:os");
    const dir = await mkdtemp(join(tmpdir(), "yoraito-records-"));
    try {
      const sources = await Promise.all(input.tables.map(async (entry, index) => {
        const empty = entry.records.length === 0;
        const filename = empty ? `${String(index + 1).padStart(2, "0")}-${entry.table}.csv` : entry.filename ?? `${String(index + 1).padStart(2, "0")}-${entry.table}.json`;
        const path = join(dir, filename);
        if (empty) {
          // No records say nothing about their columns, so the table is a CSV file with only its heading row.
          await writeFile(path, `${entry.columns!.map((column) => `"${column.replace(/"/g, '""')}"`).join(",")}\n`);
          return path;
        }
        const json = entry.json ?? [];
        const absent = Object.fromEntries((entry.columns ?? []).map((column) => [column, null]));
        const records = json.length || entry.columns
          ? entry.records.map((record) => ({ ...absent, ...record, ...Object.fromEntries(json.map((field) => [field, record[field] === undefined || record[field] === null ? null : JSON.stringify(record[field])])) }))
          : entry.records;
        await writeFile(path, JSON.stringify(records));
        return path;
      }));
      const snapshot = await dataSnapshotTool.run({
        ...(input.snapshotId ? { snapshotId: input.snapshotId } : {}),
        ...(input.entity ? { entity: input.entity } : {}),
        ...(input.period ? { period: input.period } : {}),
        sourceFiles: sources.map((path, index) => ({ path, label: input.tables[index]!.table })),
      }) as { snapshotId: string; manifestPath: string; files: Array<{ name: string; sourceHash: string; bytes: number }> };
      const parquet = [];
      for (const [index, entry] of input.tables.entries()) {
        const file = snapshot.files[index]?.name;
        if (!file) throw new Error(`Snapshot did not record table ${entry.table}.`);
        const result = await dataParquetTool.run({ snapshotId: snapshot.snapshotId, file, table: entry.table }) as {
          parquetHash: string; rows: number; columns: Array<{ name: string; type: string }>;
        };
        parquet.push({ table: entry.table, file, parquetHash: result.parquetHash, rows: result.rows, columns: result.columns });
      }
      return { snapshotId: snapshot.snapshotId, manifestPath: snapshot.manifestPath, files: snapshot.files, parquet };
    } finally { await rm(dir, { recursive: true, force: true }); }
  },
});

export const dataRecordsOperations: FinanceTool[] = [dataRecordsTool];
