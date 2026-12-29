import { describe, expect, test } from "bun:test";
import { mkdirSync, mkdtempSync, readdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

import { runFlow, type FlowDefinition } from "../src/finance/flows";
import { MemoryFlowReplayStore } from "../src/finance/flows/replay";

// A month's documents kept in one folder per shipment: a file added two levels down must be seen by the next run.

const flow: FlowDefinition = {
  schemaVersion: 1, id: "count-documents", name: "Count documents", version: 1, createdAt: "2026-12-01T00:00:00.000Z",
  inputSlots: [{ name: "folder", label: "Folder", required: true, kind: "folder" }],
  steps: [{ id: "count", op: "test.count", input: { path: "{{inputs.folder}}" } }],
  outputs: [{ name: "files", from: "steps.count.files" }],
};
const count = (dir: string): number => readdirSync(dir, { withFileTypes: true }).reduce((sum, entry) => sum + (entry.isDirectory() ? count(join(dir, entry.name)) : 1), 0);
const tools = {
  get: (name: string) => (name === "test.count" ? { sideEffect: "read" as const } : undefined),
  call: async (_name: string, input: unknown) => ({ files: count((input as { path: string }).path) }),
};

describe("flow replay cache and the folders a step names", () => {
  test("a file added or replaced in a folder under the named folder runs the step again", async () => {
    const dir = mkdtempSync(join(tmpdir(), "flow-replay-folders-"));
    try {
      mkdirSync(join(dir, "shipment 1", "invoices"), { recursive: true });
      writeFileSync(join(dir, "shipment 1", "invoices", "a.txt"), "a");
      const replay = new MemoryFlowReplayStore();
      const run = async (id: string) => {
        const result = await runFlow(flow, { folder: dir }, { tools, replay, randomId: () => id });
        return [result.manifest?.outputs.files, result.manifest?.steps[0]?.mode];
      };
      expect(await run("a")).toEqual([1, "executed"]);
      expect(await run("b")).toEqual([1, "cached"]);
      writeFileSync(join(dir, "shipment 1", "invoices", "b.txt"), "b");
      expect(await run("c")).toEqual([2, "executed"]);
      writeFileSync(join(dir, "shipment 1", "invoices", "b.txt"), "a corrected b");
      expect(await run("d")).toEqual([2, "executed"]);
      expect(await run("e")).toEqual([2, "cached"]);
    } finally {
      rmSync(dir, { recursive: true, force: true });
    }
  });
});
