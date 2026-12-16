import { GlobalRegistrator } from "@happy-dom/global-registrator";
import { afterAll, beforeAll, describe, expect, test } from "bun:test";
import { act } from "react";
import type { UIMessage } from "ai";

import { flowIdFor, saveTaskAsFlow, type CaptureInput, type CaptureResult, type SaveTaskResult } from "../src/finance/flows/save-task";
import { lastTaskUsedFinanceTools, SaveTaskAsFlowOffer } from "../src/components/chat/save-task-as-flow";

// react-dom is loaded after the DOM exists, so its events reach React.
let createRoot: typeof import("react-dom/client")["createRoot"];
beforeAll(async () => {
  GlobalRegistrator.register({ url: "https://web.example/" });
  (globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
  createRoot = (await import("react-dom/client")).createRoot;
});
afterAll(async () => {
  await new Promise((resolve) => setTimeout(resolve, 50));
  GlobalRegistrator.unregister();
});

const suggestion = { slot: "bank_file", label: "Bank statement file", stepIndex: 0, path: "input.path", kind: "file", sample: "oct.csv" };
const flow = (steps = 2) => ({ id: "captured-bank-rec", name: "Bank rec", steps: Array.from({ length: steps }, (_, i) => ({ id: `step_${i + 1}` })) });

describe("saving a task as a flow", () => {
  test("captures, applies the suggested inputs, and freezes", async () => {
    const captures: CaptureInput[] = [];
    const frozen: unknown[] = [];
    const result = await saveTaskAsFlow({
      sessionId: "ses_1", name: "Bank rec",
      capture: async (input) => {
        captures.push(input);
        return input.inputSlots?.length ? { flow: { ...flow(), version: 1 } } : { flow: flow(), capture: { suggestions: [suggestion] } };
      },
      freeze: async (f) => { frozen.push(f); return { id: "captured-bank-rec", version: 3 }; },
    });
    expect(captures).toHaveLength(2);
    expect(captures[0]).toMatchObject({ sessionId: "ses_1", id: "captured-bank-rec", name: "Bank rec" });
    expect(captures[1]).toMatchObject({
      inputSlots: [{ name: "bank_file", label: "Bank statement file", required: true }],
      bindings: [{ slot: "bank_file", stepId: "step_1", path: "input.path" }],
    });
    expect(frozen).toHaveLength(1);
    expect(result).toEqual({ status: "saved", id: "captured-bank-rec", name: "Bank rec", version: 3, steps: 2, inputs: ["Bank statement file"] });
  });

  test("a step that cannot be repeated sends the person to review, and nothing is frozen", async () => {
    let froze = false;
    const result = await saveTaskAsFlow({
      sessionId: "ses_1", name: "Bank rec",
      capture: async () => ({ flow: flow(), capture: { unsupported: [{ tool: "browser_click", reason: "not replayable" }] } }),
      freeze: async () => { froze = true; return {}; },
    });
    expect(result.status).toBe("review");
    expect((result as { reason: string }).reason).toContain("browser_click");
    expect(froze).toBe(false);
  });

  test("a task with no repeatable steps is said so; capture errors are raised", async () => {
    const empty = await saveTaskAsFlow({ sessionId: "s", name: "x", capture: async () => ({ flow: flow(0) }), freeze: async () => ({}) });
    expect(empty.status).toBe("nothing");
    await expect(saveTaskAsFlow({ sessionId: "s", name: "x", capture: async () => ({ errors: ["No finance tool calls"] }) as CaptureResult, freeze: async () => ({}) }))
      .rejects.toThrow("No finance tool calls");
  });

  test("if the suggested inputs do not apply, the flow is saved as the task ran", async () => {
    const result = await saveTaskAsFlow({
      sessionId: "s", name: "Payroll",
      capture: async (input) => input.inputSlots?.length ? { errors: ["binding failed"] } : { flow: flow(1), capture: { suggestions: [suggestion] } },
      freeze: async () => ({ version: 1 }),
    });
    expect(result).toMatchObject({ status: "saved", inputs: [] });
  });

  test("the flow id comes from the name", () => {
    expect(flowIdFor("October bank rec!")).toBe("captured-october-bank-rec");
    expect(flowIdFor("  ")).toBe("captured-flow");
  });
});

const financeTask = (state: string): UIMessage[] => [
  { id: "u1", role: "user", parts: [{ type: "text", text: "Reconcile the bank" }] },
  { id: "a1", role: "assistant", parts: [{ type: "dynamic-tool", toolName: "yoraito_finance_flow_run_stored", toolCallId: "t1", state, input: {}, output: {} } as never] },
] as UIMessage[];

describe("the offer at the end of a chat task", () => {
  test("appears only after a finished finance step in the last task", () => {
    expect(lastTaskUsedFinanceTools(financeTask("output-available"))).toBe(true);
    expect(lastTaskUsedFinanceTools(financeTask("input-available"))).toBe(false);
    // A new question after the finance task starts a new task.
    expect(lastTaskUsedFinanceTools([...financeTask("output-available"), { id: "u2", role: "user", parts: [{ type: "text", text: "thanks" }] } as UIMessage])).toBe(false);
    expect(lastTaskUsedFinanceTools([{ id: "a", role: "assistant", parts: [{ type: "text", text: "hi" }] } as UIMessage])).toBe(false);
  });

  async function mount(props: Partial<Parameters<typeof SaveTaskAsFlowOffer>[0]> & { onSave: (name: string) => Promise<SaveTaskResult> }) {
    const container = document.createElement("div");
    document.body.append(container);
    const root = createRoot(container);
    await act(async () => { root.render(<SaveTaskAsFlowOffer messages={financeTask("output-available")} busy={false} sessionTitle="Bank rec October" {...props} />); });
    return { container, done: async () => { await act(async () => root.unmount()); container.remove(); } };
  }
  const button = (c: Element, label: string) => [...c.querySelectorAll("button")].find((b) => b.textContent?.trim() === label) as HTMLButtonElement | undefined;

  test("saves under the session's title and says what it will ask for next time", async () => {
    const names: string[] = [];
    let opened = 0;
    const { container, done } = await mount({
      onSave: async (name) => { names.push(name); return { status: "saved", id: "captured-bank-rec-october", name, steps: 3, inputs: ["Bank statement file"] }; },
      onOpenFlows: () => { opened += 1; },
    });
    expect(container.querySelector<HTMLInputElement>("#save-task-flow-name")?.value).toBe("Bank rec October");
    await act(async () => { button(container, "Save as flow")?.click(); await new Promise((resolve) => setTimeout(resolve, 10)); });
    expect(names).toEqual(["Bank rec October"]);
    const saved = container.querySelector("[data-save-task-result='saved']");
    expect(saved?.textContent).toContain("Saved as Bank rec October in Flows.");
    expect(saved?.textContent).toContain("Bank statement file");
    await act(async () => { button(container, "Open Flows")?.click(); });
    expect(opened).toBe(1);
    await done();
  });

  test("Not now hides it, and it is not shown while the assistant is working", async () => {
    const { container, done } = await mount({ onSave: async () => ({ status: "nothing", reason: "" }) });
    await act(async () => { button(container, "Not now")?.click(); });
    expect(container.querySelector("[data-save-task-as-flow]")).toBeNull();
    await done();
    const working = await mount({ busy: true, onSave: async () => ({ status: "nothing", reason: "" }) });
    expect(working.container.querySelector("[data-save-task-as-flow]")).toBeNull();
    await working.done();
  });
});
