import { z } from "zod";
import { avalaraConfigFromEnv, createAvalaraClient } from "../connectors/avalara/client";
import { readBusinessCentral } from "../connectors/businesscentral/client";
import { connectorIds } from "../connectors/credentials";
import { checkTally } from "../connectors/tally/client";
import { createCloudClient } from "../connectors/cloud/client";
import { createGustoClient, gustoConfigFromEnv } from "../connectors/gusto/client";
import { createPlaidClient, plaidConfigFromEnv } from "../connectors/plaid/client";
import { createQuickBooksClient, quickBooksConfigFromEnv, quickBooksConnectionFromEnv } from "../connectors/quickbooks";
import { defineFinanceTool } from "./registry";

const connectorHealth = defineFinanceTool({
  name: "finance.connector.health",
  title: "Check connector health",
  description: "Make one read-only provider request to verify credentials, scope, and reachability. Never writes.",
  category: "statements",
  sideEffect: "network",
  // Every connector in Connections can be checked; the list comes from there so a new connector is never left out.
  inputSchema: z.object({ id: z.enum(connectorIds) }),
  outputSchema: z.object({ id: z.string(), ok: z.boolean(), latencyMs: z.number(), detail: z.unknown().optional(), code: z.string().optional(), error: z.string().optional() }),
  async run(input) {
    const started = Date.now();
    try {
      let detail: unknown;
      if (input.id === "quickbooks") detail = await createQuickBooksClient(quickBooksConfigFromEnv(quickBooksConnectionFromEnv())).getCompany();
      else if (input.id === "gusto") detail = await createGustoClient(gustoConfigFromEnv()).listEmployees();
      else if (input.id === "plaid") detail = await createPlaidClient(plaidConfigFromEnv()).accounts();
      else if (input.id === "avalara") detail = await createAvalaraClient(avalaraConfigFromEnv()).ping();
      else if (input.id === "tally") detail = await checkTally();
      else if (input.id === "businesscentral") {
        const result = await readBusinessCentral({ resource: "companies" });
        detail = { companies: result.records.length, fake: result.fake };
      }
      else detail = await createCloudClient({ provider: input.id }).searchEmail("invoice", 1);
      return { id: input.id, ok: true, latencyMs: Date.now() - started, detail };
    } catch (error) {
      return {
        id: input.id, ok: false, latencyMs: Date.now() - started,
        // A provider's code is text; an MCP error's (a timeout, a closed connection) is a number.
        code: String((error as { code?: string | number }).code ?? "unavailable"),
        error: error instanceof Error ? error.message : "Connector check failed.",
      };
    }
  },
});

export const connectorHealthTools = [connectorHealth];
