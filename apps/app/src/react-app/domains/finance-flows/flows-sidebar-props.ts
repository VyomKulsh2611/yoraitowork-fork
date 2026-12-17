import { isYoraitoDistribution } from "@/app/lib/distribution";

/** The sidebar's Flows entry exists only in the YoraitoWork build; plain OpenWork gets no Flows wiring at all. */
export function flowsSidebarProps(
  open: boolean,
  onOpen: () => void,
  yoraito: boolean = isYoraitoDistribution(),
): { flowsActive?: boolean; onOpenFlows?: () => void } {
  return yoraito ? { flowsActive: open, onOpenFlows: onOpen } : {};
}

/** The sidebar's Connectors entry: YoraitoWork only, like Flows. */
export function connectorsSidebarProps(
  open: boolean,
  onOpen: () => void,
  yoraito: boolean = isYoraitoDistribution(),
): { connectorsActive?: boolean; onOpenConnectors?: () => void } {
  return yoraito ? { connectorsActive: open, onOpenConnectors: onOpen } : {};
}
