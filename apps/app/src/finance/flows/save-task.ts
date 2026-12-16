/**
 * Save a finished chat task as a flow that can be run again: the same capture the Flows page offers ("turn a
 * completed session into a flow"), with its suggested inputs applied, then frozen. When a step cannot be repeated
 * the flow is not frozen behind the person's back: they are sent to Flows to review it.
 */

export type CaptureSuggestion = { slot: string; label: string; stepIndex: number; path: string; kind: string; sample: string };

export type CaptureResult = {
  flow?: { id: string; name: string; version?: number; steps?: unknown[] };
  errors?: string[];
  capture?: { calls?: unknown[]; unsupported?: Array<{ tool: string; reason: string }>; suggestions?: CaptureSuggestion[] };
};

export type CaptureInput = { sessionId: string; id: string; name: string; inputSlots?: unknown[]; bindings?: unknown[] };

export type SaveTaskResult =
  | { status: "saved"; id: string; name: string; version?: number; steps: number; inputs: string[] }
  | { status: "review"; reason: string }
  | { status: "nothing"; reason: string };

export function flowIdFor(name: string): string {
  return `captured-${name.trim().toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-|-$/g, "") || "flow"}`;
}

/** The inputs a captured task asks for, as the Flows page's "Use suggested inputs" makes them. */
export function suggestedInputs(suggestions: CaptureSuggestion[]): { inputSlots: unknown[]; bindings: unknown[] } {
  return {
    inputSlots: suggestions.map((suggestion) => ({ name: suggestion.slot, label: suggestion.label, required: true })),
    bindings: suggestions.map((suggestion) => ({ slot: suggestion.slot, stepId: `step_${suggestion.stepIndex + 1}`, path: suggestion.path })),
  };
}

export async function saveTaskAsFlow(input: {
  sessionId: string;
  name: string;
  capture: (input: CaptureInput) => Promise<CaptureResult>;
  freeze: (flow: NonNullable<CaptureResult["flow"]>) => Promise<{ id?: string; version?: number } | unknown>;
}): Promise<SaveTaskResult> {
  const name = input.name.trim() || "Saved task";
  const id = flowIdFor(name);
  const first = await input.capture({ sessionId: input.sessionId, id, name, inputSlots: [], bindings: [] });
  if (first.errors?.length) throw new Error(first.errors.join("\n"));
  if (!first.flow || !(first.flow.steps?.length ?? 0)) {
    return { status: "nothing", reason: "This task has no steps a flow can repeat." };
  }
  const unsupported = first.capture?.unsupported ?? [];
  if (unsupported.length) {
    const tools = [...new Set(unsupported.map((entry) => entry.tool))].join(", ");
    return { status: "review", reason: `Some steps cannot be repeated on their own (${tools}). Review the flow in Flows before saving it.` };
  }
  let flow = first.flow;
  const suggestions = first.capture?.suggestions ?? [];
  if (suggestions.length) {
    const second = await input.capture({ sessionId: input.sessionId, id, name, ...suggestedInputs(suggestions) });
    // The inputs are a convenience: if they do not apply, the flow is saved as the task ran.
    if (!second.errors?.length && second.flow) flow = second.flow;
  }
  const frozen = await input.freeze(flow) as { id?: string; version?: number } | undefined;
  return {
    status: "saved",
    id: frozen?.id ?? flow.id,
    name,
    version: frozen?.version,
    steps: flow.steps?.length ?? 0,
    inputs: flow === first.flow ? [] : suggestions.map((suggestion) => suggestion.label),
  };
}
