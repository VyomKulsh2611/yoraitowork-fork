/**
 * Microsoft Dynamics 365 Business Central from YoraitoWork, read-only, through yoraito-core's Business Central
 * connector. YoraitoWork starts its `yoraito-businesscentral-mcp` server (or the command in YORAITO_BC_MCP_COMMAND) and
 * calls the bc_* tools, so Business Central's login (Microsoft Entra client credentials), paging and limits are handled
 * once, in core. Nothing is ever posted to Business Central.
 *
 * Before a client grants a Business Central login, YORAITO_BC_FAKE_LEDGER can name a ledger export (CSV or .xlsx, the
 * "General Ledger Entries" export): core serves it in Business Central's API shape and every result says `fake: true`.
 */
import type { Client } from "@modelcontextprotocol/sdk/client/index.js";

export type BusinessCentralConfig = {
  tenant?: string;
  environment: string;
  clientId?: string;
  clientSecret?: string;
  company: string;
  fakeLedger?: string;
  currency?: string;
  timeoutMs: number;
  command: string;
};

/** The connector could not be started, so nothing was read. */
export class BusinessCentralConnectError extends Error {}
/** The connector answered with an error of its own (a refused login, a missing permission, a bad date). */
export class BusinessCentralToolError extends Error {}

export const BUSINESS_CENTRAL_RESOURCES = ["companies", "accounts", "general-ledger", "trial-balance"] as const;
export type BusinessCentralResource = (typeof BUSINESS_CENTRAL_RESOURCES)[number];

export function businessCentralConfigFromEnv(environment: Record<string, string | undefined> = process.env): BusinessCentralConfig {
  const value = (name: string) => environment[`YORAITO_BC_${name}`]?.trim() || undefined;
  const company = value("COMPANY") ?? "";
  if (!company) throw new Error("Business Central company is not configured. Add it in Connections.");
  const fakeLedger = value("FAKE_LEDGER");
  const tenant = value("TENANT");
  const clientId = value("CLIENT_ID");
  const clientSecret = value("CLIENT_SECRET");
  if (!fakeLedger && !(tenant && clientId && clientSecret)) {
    throw new Error("Business Central needs the Entra tenant, client ID and client secret (or a demo ledger export). Add them in Connections.");
  }
  return {
    ...(tenant ? { tenant } : {}),
    environment: value("ENVIRONMENT") ?? "production",
    ...(clientId ? { clientId } : {}),
    ...(clientSecret ? { clientSecret } : {}),
    company,
    ...(fakeLedger ? { fakeLedger } : {}),
    ...(value("CURRENCY") ? { currency: value("CURRENCY") } : {}),
    timeoutMs: Number(environment.YORAITO_BC_TIMEOUT_MS ?? 120_000),
    command: value("MCP_COMMAND") ?? BUNDLED_CONNECTOR,
  };
}

/**
 * The environment the connector process starts with: this process's, minus every YoraitoWork setting that is not
 * Business Central's (other connectors' credentials live in YORAITO_* variables too), plus this connection's settings.
 */
export function businessCentralConnectorEnvironment(source: Record<string, string | undefined>, config: BusinessCentralConfig): Record<string, string> {
  const kept = Object.entries(source).filter((entry): entry is [string, string] =>
    typeof entry[1] === "string" && (!/^YORAITO_/i.test(entry[0]) || /^YORAITO_BC_/i.test(entry[0])));
  const set: Record<string, string | undefined> = {
    YORAITO_BC_TENANT: config.tenant,
    YORAITO_BC_ENVIRONMENT: config.environment,
    YORAITO_BC_CLIENT_ID: config.clientId,
    YORAITO_BC_CLIENT_SECRET: config.clientSecret,
    YORAITO_BC_COMPANY: config.company,
    YORAITO_BC_FAKE_LEDGER: config.fakeLedger,
    YORAITO_BC_CURRENCY: config.currency,
  };
  return { ...Object.fromEntries(kept), ...Object.fromEntries(Object.entries(set).filter((entry): entry is [string, string] => Boolean(entry[1]))) };
}

const BUNDLED_CONNECTOR = "yoraito-businesscentral-mcp";

/**
 * The program the connector starts: the bundled one (YORAITO_BC_BUNDLED_COMMAND when an installer records it, else the
 * PATH), or a custom program named by its full path and listed in YORAITO_BC_ALLOWED_COMMANDS (a JSON array written by
 * whoever administers the install). Anything else is refused and never started, as for Tally.
 */
export function resolveBusinessCentralCommand(command: string | undefined, environment: Record<string, string | undefined> = process.env): string {
  const wanted = command?.trim() || BUNDLED_CONNECTOR;
  const bundled = environment.YORAITO_BC_BUNDLED_COMMAND?.trim();
  if (wanted === BUNDLED_CONNECTOR) return bundled || wanted;
  const same = (a: string, b: string) => process.platform === "win32" ? a.toLowerCase() === b.toLowerCase() : a === b;
  const normal = (value: string) => value.replace(/\\/g, "/").replace(/\/+$/, "");
  if (bundled && same(normal(bundled), normal(wanted))) return wanted;
  if (!/^(?:[a-zA-Z]:[\\/]|\/)/.test(wanted)) {
    throw new BusinessCentralConnectError(`The Business Central connector command "${wanted}" is not a full path. A custom connector must be given by its full path and listed in YORAITO_BC_ALLOWED_COMMANDS; leave the command empty to use ${BUNDLED_CONNECTOR}.`);
  }
  let allowed: unknown = [];
  const raw = environment.YORAITO_BC_ALLOWED_COMMANDS?.trim();
  if (raw) {
    try { allowed = JSON.parse(raw); } catch { throw new BusinessCentralConnectError("YORAITO_BC_ALLOWED_COMMANDS must be a JSON array of full paths."); }
  }
  if (!Array.isArray(allowed) || !allowed.every((entry) => typeof entry === "string")) throw new BusinessCentralConnectError("YORAITO_BC_ALLOWED_COMMANDS must be a JSON array of full paths.");
  if (!(allowed as string[]).some((entry) => same(normal(entry), normal(wanted)))) {
    throw new BusinessCentralConnectError(`The Business Central connector command "${wanted}" is not on the approved list, so it was not started. Add its full path to YORAITO_BC_ALLOWED_COMMANDS, or leave the command empty to use ${BUNDLED_CONNECTOR}.`);
  }
  return wanted;
}

type Connect = (config: BusinessCentralConfig) => Promise<Client>;
let connectOverride: Connect | undefined;

/** Tests and embedders: use this connection instead of starting the server command. Pass undefined to reset. */
export function setBusinessCentralConnection(connect: Connect | undefined): void {
  connectOverride = connect;
}

async function startServer(config: BusinessCentralConfig): Promise<Client> {
  const { Client } = await import("@modelcontextprotocol/sdk/client/index.js");
  const { StdioClientTransport } = await import("@modelcontextprotocol/sdk/client/stdio.js");
  const command = resolveBusinessCentralCommand(config.command);
  const transport = new StdioClientTransport({ command, args: [], env: businessCentralConnectorEnvironment(process.env, config), stderr: "ignore" });
  const client = new Client({ name: "yoraitowork", version: "1" });
  try {
    await client.connect(transport);
  } catch (error) {
    throw new BusinessCentralConnectError(`Could not start the Business Central connector (${command}). Install yoraito-core with its mcp extra so that ${BUNDLED_CONNECTOR} is on the PATH, or set YORAITO_BC_MCP_COMMAND. ${error instanceof Error ? error.message : String(error)}`);
  }
  return client;
}

/** Call one bc_* tool and return its JSON result; a tool error becomes an Error with the connector's message. */
export async function callBusinessCentralTool(name: string, args: Record<string, unknown>, config: BusinessCentralConfig = businessCentralConfigFromEnv()): Promise<Record<string, unknown>> {
  const client = await (connectOverride ?? startServer)(config);
  try {
    const result = await client.callTool({ name, arguments: args }, undefined, { timeout: config.timeoutMs });
    const content = Array.isArray(result.content) ? result.content : [];
    const text = content.map((part) => (part && typeof part === "object" && "text" in part ? String(part.text) : "")).join("");
    if (result.isError) throw new BusinessCentralToolError(text.replace(/^Error executing tool \S+: /, "") || `${name} failed.`);
    const structured = (result as { structuredContent?: Record<string, unknown> }).structuredContent;
    if (structured && typeof structured === "object") return (structured.result as Record<string, unknown> | undefined) ?? structured;
    return JSON.parse(text) as Record<string, unknown>;
  } finally {
    if (!connectOverride) await client.close().catch(() => undefined);
  }
}

export type BusinessCentralReadInput = {
  resource: BusinessCentralResource;
  from?: string;
  to?: string;
  asOf?: string;
  accountNumber?: string;
  limit?: number;
};

export type BusinessCentralReadResult = {
  resource: BusinessCentralResource;
  company: string;
  fake: boolean;
  records: Record<string, unknown>[];
  totals?: Record<string, unknown>;
};

const dateText = /^\d{4}-\d{2}-\d{2}$/;

/** Read one resource. The general ledger needs from and to; the trial balance needs asOf (all YYYY-MM-DD). */
export async function readBusinessCentral(input: BusinessCentralReadInput, config: BusinessCentralConfig = businessCentralConfigFromEnv()): Promise<BusinessCentralReadResult> {
  const company = config.company;
  const need = (value: string | undefined, label: string) => {
    if (!value || !dateText.test(value)) throw new Error(`Reading ${input.resource} needs ${label} as YYYY-MM-DD.`);
    return value;
  };
  const records = (value: unknown) => (Array.isArray(value) ? value : []) as Record<string, unknown>[];
  switch (input.resource) {
    case "companies": {
      const result = await callBusinessCentralTool("bc_companies", {}, config);
      return { resource: input.resource, company, fake: result.fake === true, records: records(result.companies) };
    }
    case "accounts": {
      const result = await callBusinessCentralTool("bc_accounts", { company }, config);
      return { resource: input.resource, company: String(result.company ?? company), fake: result.fake === true, records: records(result.accounts) };
    }
    case "general-ledger": {
      const args: Record<string, unknown> = { start: need(input.from, "from"), end: need(input.to, "to"), company };
      if (input.accountNumber?.trim()) args.account_number = input.accountNumber.trim();
      if (input.limit !== undefined) args.limit = input.limit;
      const result = await callBusinessCentralTool("bc_general_ledger", args, config);
      return { resource: input.resource, company: String(result.company ?? company), fake: result.fake === true, records: records(result.entries),
        totals: { total_rows: result.total_rows, currency: result.currency } };
    }
    case "trial-balance": {
      const result = await callBusinessCentralTool("bc_trial_balance", { as_of: need(input.asOf, "asOf"), company }, config);
      return { resource: input.resource, company: String(result.company ?? company), fake: result.fake === true, records: records(result.accounts),
        totals: { as_of: result.as_of, currency: result.currency, total_debit: result.total_debit, total_credit: result.total_credit } };
    }
  }
}
