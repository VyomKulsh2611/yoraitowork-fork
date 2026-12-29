import { describe, expect, test } from "bun:test";
import { mkdtempSync, rmSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { dataRecordsTool } from "../src/finance/operations/data-records";
import { queryDuckdbTool } from "../src/finance/operations/duckdb-query";

async function inLake<T>(run: () => Promise<T>): Promise<T> {
  const dir = mkdtempSync(join(tmpdir(), "yoraito-json-"));
  const before = process.env.YORAITO_DATA_DIR;
  process.env.YORAITO_DATA_DIR = join(dir, "data");
  try { return await run(); } finally {
    if (before === undefined) delete process.env.YORAITO_DATA_DIR; else process.env.YORAITO_DATA_DIR = before;
    rmSync(dir, { recursive: true, force: true });
  }
}
type Loaded = { snapshotId: string; parquet: Array<{ columns: Array<{ name: string; type: string }> }> };

// Two made-up documents whose fields differ: only one has a surcharge, and both hold a date a type guess could turn round.
const documents = [
  { file: "a.pdf", data: { no: "0012", date: "03/09/2026", lines: [{ item: "X", qty: 2 }, { item: "Y", qty: 5 }] } },
  { file: "b.pdf", data: { no: "0013", date: "04/09/2026", surcharge: 12.5, lines: [{ item: "Z", qty: 1 }] } },
  { file: "scan.pdf" },
];

describe("nested data in and out of SQL", () => {
  test("a field kept as JSON text is read with JSON functions, whatever each record holds", async () => {
    await inLake(async () => {
      const loaded = await dataRecordsTool.run({ tables: [{ table: "docs", records: documents, json: ["data"] }] }) as Loaded;
      expect(loaded.parquet[0]!.columns).toEqual([{ name: "file", type: "VARCHAR" }, { name: "data", type: "VARCHAR" }]);
      const { rows } = await queryDuckdbTool.run({
        snapshotId: loaded.snapshotId,
        sql: "select data->>'$.no' as no, data->>'$.date' as date, cast(data->>'$.surcharge' as double) as surcharge, data->>'$.never' as never from docs order by file",
      }) as { rows: unknown[] };
      expect(rows).toEqual([
        { no: "0012", date: "03/09/2026", surcharge: null, never: null },
        { no: "0013", date: "04/09/2026", surcharge: 12.5, never: null },
        { no: null, date: null, surcharge: null, never: null },
      ]);
    });
  });

  test("a table with named columns loads without records, and a record without a column has null there", async () => {
    await inLake(async () => {
      const loaded = await dataRecordsTool.run({ tables: [
        { table: "extras", records: [], columns: ["code", "batch no"] },
        { table: "single", records: [], columns: ["note"] },
        { table: "docs", records: [{ no: "0012" }], columns: ["no", "amount"] },
      ] }) as Loaded;
      const { rows } = await queryDuckdbTool.run({ snapshotId: loaded.snapshotId, sql: `select no, amount, (select count(*) from extras where code is not null or "batch no" is not null) as extras, (select count(note) from single) as single from docs` }) as { rows: unknown[] };
      expect(rows).toEqual([{ no: "0012", amount: null, extras: 0, single: 0 }]);
      expect(dataRecordsTool.inputSchema.safeParse({ tables: [{ table: "extras", records: [] }] }).success).toBe(false);
    });
  });

  test("a query returns nested input for a later step", async () => {
    await inLake(async () => {
      const loaded = await dataRecordsTool.run({ tables: [{ table: "docs", records: documents, json: ["data"] }] }) as Loaded;
      const sql = `with lines as (select data->>'$.no' as no, unnest(cast(data->'$.lines' as json[])) as line from docs where data is not null)
        select no as name, json_group_array(json_object('item', line->>'$.item', 'quantity', cast(line->>'$.qty' as integer))) as lines, null as nothing from lines group by no order by no`;
      const plain = await queryDuckdbTool.run({ snapshotId: loaded.snapshotId, sql }) as { rows: Array<Record<string, unknown>> };
      expect(typeof plain.rows[0]!.lines).toBe("string"); // unchanged without json
      const nested = await queryDuckdbTool.run({ snapshotId: loaded.snapshotId, sql, json: ["lines", "nothing"] }) as { rows: unknown[] };
      expect(nested.rows).toEqual([
        { name: "0012", lines: [{ item: "X", quantity: 2 }, { item: "Y", quantity: 5 }], nothing: null },
        { name: "0013", lines: [{ item: "Z", quantity: 1 }], nothing: null },
      ]);
      await expect(queryDuckdbTool.run({ snapshotId: loaded.snapshotId, sql, json: ["other"] })).rejects.toThrow('json names column "other", which the query does not return.');
      await expect(queryDuckdbTool.run({ snapshotId: loaded.snapshotId, sql: "select 'half {' as x from docs", json: ["x"] })).rejects.toThrow("is not JSON text");
    });
  });
});
