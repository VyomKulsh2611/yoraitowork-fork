import { z } from "zod";

import { BUSINESS_CENTRAL_RESOURCES, businessCentralConfigFromEnv, readBusinessCentral } from "../connectors/businesscentral/client";
import { defineFinanceTool } from "./registry";

const businessCentralRead = defineFinanceTool({
  name: "connector.businesscentral.read",
  title: "Read from Business Central",
  description: "Read Microsoft Dynamics 365 Business Central through yoraito-core's connector (yoraito-businesscentral-mcp). Read-only; nothing is posted. Resources: companies, accounts (chart with categories), general-ledger (give from and to, YYYY-MM-DD; optional accountNumber and limit), trial-balance (give asOf; computed from the ledger, debits equal credits). A result with fake true comes from a demo ledger export, not a live Business Central.",
  category: "statements",
  sideEffect: "network",
  exposure: "internal",
  inputSchema: z.object({
    resource: z.enum(BUSINESS_CENTRAL_RESOURCES),
    from: z.string().optional(),
    to: z.string().optional(),
    asOf: z.string().optional(),
    accountNumber: z.string().optional(),
    limit: z.number().int().positive().optional(),
  }),
  outputSchema: z.object({
    resource: z.string(),
    company: z.string(),
    fake: z.boolean(),
    records: z.array(z.record(z.string(), z.unknown())),
    totals: z.record(z.string(), z.unknown()).optional(),
  }),
  async run(input) {
    return readBusinessCentral(input);
  },
});

const businessCentralHealth = defineFinanceTool({
  name: "connector.businesscentral.health",
  title: "Check Business Central",
  description: "List the Business Central companies as a health check. Read-only.",
  category: "statements",
  sideEffect: "network",
  exposure: "internal",
  inputSchema: z.object({}),
  outputSchema: z.object({ ok: z.boolean(), company: z.string(), fake: z.boolean(), latencyMs: z.number(), records: z.number().int().nonnegative(), error: z.string().optional() }),
  async run() {
    const started = Date.now();
    try {
      const config = businessCentralConfigFromEnv();
      const result = await readBusinessCentral({ resource: "companies" }, config);
      return { ok: true, company: config.company, fake: result.fake, latencyMs: Date.now() - started, records: result.records.length };
    } catch (error) {
      return { ok: false, company: process.env.YORAITO_BC_COMPANY ?? "", fake: false, latencyMs: Date.now() - started, records: 0, error: error instanceof Error ? error.message : String(error) };
    }
  },
});

export const businessCentralTools = [businessCentralRead, businessCentralHealth];
