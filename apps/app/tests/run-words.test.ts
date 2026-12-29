import { describe, expect, test } from "bun:test";
import { pastedPath, plainRunError, unsettledFailures } from "../src/react-app/domains/finance-flows/run-words";

describe("the words for a run", () => {
  test("a missing file names the file and what to do", () => {
    expect(plainRunError("costs: ENOENT: no such file or directory, open 'C:\\books\\Costs.xlsx'")).toBe("This file or folder was not found: C:\\books\\Costs.xlsx. Choose it again, then run.");
  });
  test("a file open in Excel says to close it, and names the file being replaced", () => {
    expect(plainRunError("costs: EBUSY: resource busy or locked, open 'C:\\books\\Costs.xlsx'")).toContain("could not be opened or saved: C:\\books\\Costs.xlsx. If it is open in Excel");
    expect(plainRunError("workbook: EPERM: operation not permitted, rename 'C:\\out\\Register.xlsx.tmp' -> 'C:\\out\\Register.xlsx'")).toContain("C:\\out\\Register.xlsx. If it is open");
  });
  test("a check that failed keeps its own words, without the step's name", () => {
    expect(plainRunError("check_total: Total of the register is 100.00 but the bills say 90.00")).toBe("Total of the register is 100.00 but the bills say 90.00");
    expect(plainRunError("Bill 123: no costs were given")).toBe("Bill 123: no costs were given");
  });
  test("only a path in double quotes is unquoted", () => {
    expect(pastedPath(' "C:\\books\\Costs Nov.xlsx" ')).toBe("C:\\books\\Costs Nov.xlsx");
    expect(pastedPath("C:\\books\\Costs.xlsx")).toBe("C:\\books\\Costs.xlsx");
    expect(pastedPath('"a" and "b"')).toBe('"a" and "b"');
  });
  test("the latest run of each flow decides whether a failure is still open", () => {
    const run = (flowId: string, finishedAt: string, status: string) => ({ flowId, finishedAt, status });
    expect(unsettledFailures([run("a", "2026-11-02", "failed"), run("a", "2026-11-01", "ok"), run("b", "2026-11-01", "failed"), run("b", "2026-11-03", "ok")])).toEqual([run("a", "2026-11-02", "failed")]);
  });
});
