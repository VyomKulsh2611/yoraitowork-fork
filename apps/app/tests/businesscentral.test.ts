import { afterEach, describe, expect, test } from "bun:test";
import { Client } from "@modelcontextprotocol/sdk/client/index.js";
import { InMemoryTransport } from "@modelcontextprotocol/sdk/inMemory.js";
import { Server } from "@modelcontextprotocol/sdk/server/index.js";
import { CallToolRequestSchema, ListToolsRequestSchema } from "@modelcontextprotocol/sdk/types.js";

import {
  businessCentralConfigFromEnv, businessCentralConnectorEnvironment, readBusinessCentral, resolveBusinessCentralCommand,
  setBusinessCentralConnection, BusinessCentralConnectError, BusinessCentralToolError,
} from "../src/finance/connectors/businesscentral/client";
import { connectorEnv, connectorStatus, validateConnectorConfig } from "../src/finance/connectors/credentials";
import { createFinanceToolRegistry } from "../src/finance/tools";

type Call = { name: string; args: Record<string, any> };

const FAKE_ENV = { YORAITO_BC_COMPANY: "Airport Demo Ltd.", YORAITO_BC_FAKE_LEDGER: "C:/exports/gl.csv" };

async function fakeConnector() {
  const calls: Call[] = [];
  const answer = (name: string, args: Record<string, any>): Record<string, unknown> => {
    switch (name) {
      case "bc_companies": return { fake: true, companies: [{ id: "c-1", name: "Airport Demo Ltd." }] };
      case "bc_accounts": return { fake: true, company: "Airport Demo Ltd.", accounts: [{ number: "10100", name: "Operating bank", category: "Assets" }] };
      case "bc_general_ledger":
        if (!/^\d{4}-\d{2}-\d{2}$/.test(args.start)) throw new Error("start: not a date; use YYYY-MM-DD");
        return { fake: true, company: "Airport Demo Ltd.", currency: "CAD", total_rows: 1, entries: [{ transaction_date: args.start, account_code: args.account_number ?? "71005", debit: 900, credit: 0 }] };
      case "bc_trial_balance": return { fake: true, company: "Airport Demo Ltd.", as_of: args.as_of, currency: "CAD", total_debit: 12400, total_credit: 12400, accounts: [{ number: "10100", debit: 12400, credit: 0 }] };
      default: throw new Error(`unknown tool ${name}`);
    }
  };
  setBusinessCentralConnection(async () => {
    const server = new Server({ name: "fake-bc", version: "1" }, { capabilities: { tools: {} } });
    server.setRequestHandler(ListToolsRequestSchema, async () => ({ tools: [] }));
    server.setRequestHandler(CallToolRequestSchema, async (request) => {
      const args = (request.params.arguments ?? {}) as Record<string, any>;
      calls.push({ name: request.params.name, args });
      try {
        return { content: [{ type: "text", text: JSON.stringify(answer(request.params.name, args)) }] };
      } catch (error) {
        return { isError: true, content: [{ type: "text", text: `Error executing tool ${request.params.name}: ${(error as Error).message}` }] };
      }
    });
    const [clientSide, serverSide] = InMemoryTransport.createLinkedPair();
    await server.connect(serverSide);
    const client = new Client({ name: "test", version: "1" });
    await client.connect(clientSide);
    return client;
  });
  return calls;
}

afterEach(() => setBusinessCentralConnection(undefined));

describe("Business Central connector", () => {
  test("config needs a company, and a login or a demo ledger", () => {
    expect(() => businessCentralConfigFromEnv({})).toThrow("company is not configured");
    expect(() => businessCentralConfigFromEnv({ YORAITO_BC_COMPANY: "X" })).toThrow("Entra tenant, client ID and client secret");
    const live = businessCentralConfigFromEnv({ YORAITO_BC_COMPANY: "X", YORAITO_BC_TENANT: "t", YORAITO_BC_CLIENT_ID: "id", YORAITO_BC_CLIENT_SECRET: "s" });
    expect(live.environment).toBe("production");
    expect(live.command).toBe("yoraito-businesscentral-mcp");
    expect(businessCentralConfigFromEnv(FAKE_ENV).fakeLedger).toBe("C:/exports/gl.csv");
  });

  test("the connector process gets only Business Central settings", () => {
    const config = businessCentralConfigFromEnv({ YORAITO_BC_COMPANY: "X", YORAITO_BC_TENANT: "t", YORAITO_BC_CLIENT_ID: "id", YORAITO_BC_CLIENT_SECRET: "s" });
    const env = businessCentralConnectorEnvironment({ PATH: "/bin", YORAITO_QB_CLIENT_SECRET: "qb", YORAITO_BC_EXTRA: "kept" }, config);
    expect(env.PATH).toBe("/bin");
    expect(env.YORAITO_QB_CLIENT_SECRET).toBeUndefined();
    expect(env.YORAITO_BC_EXTRA).toBe("kept");
    expect(env.YORAITO_BC_CLIENT_SECRET).toBe("s");
    expect(env.YORAITO_BC_FAKE_LEDGER).toBeUndefined();
  });

  test("only the bundled or an approved command is started", () => {
    expect(resolveBusinessCentralCommand(undefined, {})).toBe("yoraito-businesscentral-mcp");
    expect(resolveBusinessCentralCommand(undefined, { YORAITO_BC_BUNDLED_COMMAND: "/opt/y/bc" })).toBe("/opt/y/bc");
    expect(() => resolveBusinessCentralCommand("bc-mcp", {})).toThrow(BusinessCentralConnectError);
    expect(() => resolveBusinessCentralCommand("/usr/bin/other", {})).toThrow("not on the approved list");
    expect(resolveBusinessCentralCommand("/usr/bin/other", { YORAITO_BC_ALLOWED_COMMANDS: JSON.stringify(["/usr/bin/other"]) })).toBe("/usr/bin/other");
  });

  test("reads each resource through the bc_* tools", async () => {
    const calls = await fakeConnector();
    const config = businessCentralConfigFromEnv(FAKE_ENV);
    const companies = await readBusinessCentral({ resource: "companies" }, config);
    expect(companies.fake).toBe(true);
    expect(companies.records[0]?.name).toBe("Airport Demo Ltd.");
    const ledger = await readBusinessCentral({ resource: "general-ledger", from: "2026-10-01", to: "2026-10-31", accountNumber: "71005" }, config);
    expect(ledger.totals?.total_rows).toBe(1);
    expect(calls.at(-1)).toEqual({ name: "bc_general_ledger", args: { start: "2026-10-01", end: "2026-10-31", company: "Airport Demo Ltd.", account_number: "71005" } });
    const tb = await readBusinessCentral({ resource: "trial-balance", asOf: "2026-10-31" }, config);
    expect(tb.totals?.total_debit).toBe(tb.totals?.total_credit);
    await expect(readBusinessCentral({ resource: "trial-balance" }, config)).rejects.toThrow("asOf as YYYY-MM-DD");
    expect(calls.map((c) => c.name)).toEqual(["bc_companies", "bc_general_ledger", "bc_trial_balance"]);
  });

  test("a tool error comes back with the connector's message", async () => {
    await fakeConnector();
    const config = businessCentralConfigFromEnv(FAKE_ENV);
    const { callBusinessCentralTool } = await import("../src/finance/connectors/businesscentral/client");
    await expect(callBusinessCentralTool("bc_unknown", {}, config)).rejects.toBeInstanceOf(BusinessCentralToolError);
  });

  test("Connections saves it under YORAITO_BC_*, with the secret kept out of the status", () => {
    const saved = validateConnectorConfig("businesscentral", { company: "Airport Demo Ltd.", tenant: "t", clientId: "id", clientSecret: "s" });
    const env = connectorEnv({ businesscentral: saved }, {});
    expect(env.YORAITO_BC_COMPANY).toBe("Airport Demo Ltd.");
    expect(env.YORAITO_BC_CLIENT_SECRET).toBe("s");
    const status = connectorStatus({ businesscentral: saved }).find((item) => item.id === "businesscentral");
    expect(status?.configured).toBe(true);
    expect(status?.values.clientSecret).toBeUndefined();
    expect(status?.secrets.clientSecret).toBe(true);
  });

  test("Check in Connections works for Business Central and refuses an unknown connector", async () => {
    await fakeConnector();
    const saved = { ...process.env };
    Object.assign(process.env, FAKE_ENV);
    try {
      const health = createFinanceToolRegistry().get("finance.connector.health")!;
      const result = await health.run({ id: "businesscentral" } as never) as { ok: boolean; detail: { companies: number; fake: boolean } };
      expect(result.ok).toBe(true);
      expect(result.detail).toEqual({ companies: 1, fake: true });
      expect(health.inputSchema.safeParse({ id: "tally" }).success).toBe(true);
      expect(health.inputSchema.safeParse({ id: "not-a-connector" }).success).toBe(false);
    } finally {
      for (const key of Object.keys(FAKE_ENV)) if (!(key in saved)) delete process.env[key];
    }
  });

  test("the tools are registered and read-only", () => {
    const registry = createFinanceToolRegistry();
    const read = registry.get("connector.businesscentral.read");
    expect(read?.sideEffect).toBe("network");
    expect(registry.get("connector.businesscentral.health")).toBeDefined();
  });
});
