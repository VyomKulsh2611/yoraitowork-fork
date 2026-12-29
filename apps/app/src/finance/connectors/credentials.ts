export const connectorIds = ["quickbooks", "gusto", "plaid", "avalara", "google", "microsoft", "tally", "businesscentral"] as const;
export type ConnectorId = typeof connectorIds[number];

export type ConnectorField = {
  key: string;
  label: string;
  kind: "text" | "secret" | "url" | "select" | "boolean";
  required?: boolean;
  /** Kept for the bring-your-own-app fallback; hidden under "Use your own app keys" in the form. */
  advanced?: boolean;
  options?: string[];
  /** What the form shows for an option, when the stored word means little to a person. */
  optionLabels?: Record<string, string>;
  placeholder?: string;
  /** Shown only while another field has this value, for settings that belong to one way of connecting. */
  showWhen?: { key: string; is: string };
};

export type ConnectorDefinition = {
  id: ConnectorId;
  label: string;
  description: string;
  fields: ConnectorField[];
};

export const connectorDefinitions: ConnectorDefinition[] = [
  {
    id: "quickbooks", label: "QuickBooks Online", description: "Read company data and post approved journals with read-back.",
    fields: [
      { key: "realmId", label: "Realm ID", kind: "text", required: true },
      { key: "clientId", label: "Client ID", kind: "text", advanced: true },
      { key: "clientSecret", label: "Client secret", kind: "secret", advanced: true },
      { key: "refreshToken", label: "Refresh token", kind: "secret", required: true, advanced: true },
      { key: "sandbox", label: "Sandbox", kind: "boolean" },
    ],
  },
  {
    id: "gusto", label: "Gusto", description: "Read employees, payrolls, and payroll detail.",
    fields: [
      { key: "companyId", label: "Company ID", kind: "text", required: true },
      { key: "clientId", label: "Client ID", kind: "text", advanced: true },
      { key: "clientSecret", label: "Client secret", kind: "secret", advanced: true },
      { key: "refreshToken", label: "Refresh token", kind: "secret", required: true, advanced: true },
      { key: "apiBaseUrl", label: "API base URL", kind: "url", advanced: true, placeholder: "https://api.gusto.com" },
      { key: "tokenUrl", label: "Token URL", kind: "url", advanced: true, placeholder: "https://api.gusto.com/oauth/token" },
    ],
  },
  {
    id: "plaid", label: "Bank feed (Plaid)", description: "Read linked bank accounts and transactions.",
    fields: [
      { key: "clientId", label: "Client ID", kind: "text", required: true },
      { key: "secret", label: "Secret", kind: "secret", required: true },
      { key: "accessToken", label: "Access token", kind: "secret", required: true },
      { key: "environment", label: "Environment", kind: "select", options: ["sandbox", "production"], required: true },
      { key: "apiBaseUrl", label: "API base URL", kind: "url", placeholder: "https://sandbox.plaid.com" },
    ],
  },
  {
    id: "avalara", label: "Avalara", description: "Calculate sales tax for a proposed invoice.",
    fields: [
      { key: "accountId", label: "Account ID", kind: "text", required: true },
      { key: "licenseKey", label: "License key", kind: "secret", required: true },
      { key: "companyCode", label: "Company code", kind: "text", required: true },
      { key: "environment", label: "Environment", kind: "select", options: ["sandbox", "production"], required: true },
      { key: "apiBaseUrl", label: "API base URL", kind: "url", placeholder: "https://sandbox-rest.avatax.com" },
    ],
  },
  {
    id: "tally", label: "Tally", description: "Read Tally masters, inventory and vouchers, and import approved optional vouchers: through yoraito-core's Tally connector, or offline from exported XML files.",
    fields: [
      { key: "mode", label: "How to read Tally", kind: "select", options: ["http", "file"], optionLabels: { http: "TallyPrime, open on this computer", file: "XML files exported from Tally" }, required: true },
      { key: "url", label: "TallyPrime address", kind: "url", placeholder: "http://127.0.0.1:9000", showWhen: { key: "mode", is: "http" } },
      { key: "company", label: "Company name, exactly as TallyPrime shows it", kind: "text", required: true },
      { key: "xmlDir", label: "Exported XML folder", kind: "text", showWhen: { key: "mode", is: "file" } },
      { key: "outboxDir", label: "Voucher outbox folder", kind: "text", showWhen: { key: "mode", is: "file" } },
      { key: "command", label: "Another connector program, only if you were given one", kind: "text", placeholder: "yoraito-tally-mcp", showWhen: { key: "mode", is: "http" } },
    ],
  },
  {
    id: "businesscentral", label: "Dynamics 365 Business Central", description: "Read companies, the chart of accounts, the general ledger and the trial balance through yoraito-core's Business Central connector. Read-only. A ledger export can stand in for a live login in a demo.",
    fields: [
      { key: "company", label: "Company", kind: "text", required: true },
      { key: "tenant", label: "Entra tenant (ID or domain)", kind: "text", placeholder: "contoso.onmicrosoft.com" },
      { key: "environment", label: "Environment", kind: "text", placeholder: "production" },
      { key: "clientId", label: "Client ID", kind: "text" },
      { key: "clientSecret", label: "Client secret", kind: "secret" },
      { key: "fakeLedger", label: "Demo ledger export (instead of a login)", kind: "text" },
      { key: "command", label: "Connector command", kind: "text", placeholder: "yoraito-businesscentral-mcp" },
    ],
  },
  {
    id: "google", label: "Google", description: "Read Gmail and Drive for the connected member.",
    fields: [
      { key: "clientId", label: "Client ID", kind: "text", advanced: true },
      { key: "clientSecret", label: "Client secret", kind: "secret", advanced: true },
      { key: "refreshToken", label: "Refresh token", kind: "secret", required: true, advanced: true },
      { key: "scope", label: "Scopes", kind: "text", advanced: true, placeholder: "gmail.readonly drive.readonly" },
    ],
  },
  {
    id: "microsoft", label: "Microsoft", description: "Read Outlook and OneDrive/SharePoint for the connected member.",
    fields: [
      { key: "tenantId", label: "Tenant ID", kind: "text", advanced: true, placeholder: "common" },
      { key: "clientId", label: "Client ID", kind: "text", advanced: true },
      { key: "clientSecret", label: "Client secret", kind: "secret", advanced: true },
      { key: "refreshToken", label: "Refresh token", kind: "secret", required: true, advanced: true },
      { key: "scope", label: "Scopes", kind: "text", advanced: true, placeholder: "offline_access Mail.Read Files.Read" },
    ],
  },
];

export type ConnectorStore = Partial<Record<ConnectorId, Record<string, string | boolean>>>;

export const HOSTED_CONNECTOR_IDS = ["quickbooks", "gusto", "google", "microsoft"] as const;
export const HOSTED_AUTH_URL = "https://auth.yoraito.ai";
const hostedId = (id: ConnectorId) => (HOSTED_CONNECTOR_IDS as readonly string[]).includes(id);
const isHosted = (id: ConnectorId, saved: Record<string, unknown>) => hostedId(id) && saved.hosted === true;
const requiredFieldKeys = (id: ConnectorId, hosted: boolean) => {
  const keys = new Set(connectorDefinition(id).fields.filter((field) => field.required).map((field) => field.key));
  if (hostedId(id) && !hosted) { keys.add("clientId"); keys.add("clientSecret"); keys.add("refreshToken"); }
  return keys;
};
const missingRequired = (id: ConnectorId, saved: Record<string, unknown>) => {
  const keys = requiredFieldKeys(id, isHosted(id, saved));
  return connectorDefinition(id).fields.find((field) => keys.has(field.key) && (saved[field.key] === undefined || saved[field.key] === ""));
};

const definitionById = new Map(connectorDefinitions.map((definition) => [definition.id, definition]));

export function connectorDefinition(id: string): ConnectorDefinition {
  const definition = definitionById.get(id as ConnectorId);
  if (!definition) throw new Error(`Unknown connector: ${id}`);
  return definition;
}

export function validateConnectorConfig(id: string, value: Record<string, unknown>): Record<string, string | boolean> {
  const definition = connectorDefinition(id);
  const result: Record<string, string | boolean> = {};
  if (hostedId(definition.id) && value.hosted === true) result.hosted = true;
  for (const field of definition.fields) {
    const raw = value[field.key];
    if (field.kind === "boolean") {
      if (raw === true || raw === "true") result[field.key] = true;
      else if (raw === false || raw === "false" || raw === undefined || raw === "") result[field.key] = false;
      else throw new Error(`${field.label} must be true or false.`);
      continue;
    }
    const text = typeof raw === "string" ? raw.trim() : "";
    if (!text) continue;
    if (field.kind === "url") {
      try { new URL(text); } catch { throw new Error(`${field.label} must be a URL.`); }
    }
    if (field.kind === "select" && field.options && !field.options.includes(text)) throw new Error(`${field.label} is not supported.`);
    result[field.key] = text;
  }
  const missing = missingRequired(definition.id, result);
  if (missing) throw new Error(`${missing.label} is required for ${definition.label}.`);
  return result;
}

export function connectorStatus(store: ConnectorStore) {
  return connectorDefinitions.map((definition) => {
    const saved = store[definition.id] ?? {};
    return {
      id: definition.id,
      label: definition.label,
      description: definition.description,
      fields: definition.fields,
      configured: !missingRequired(definition.id, saved),
      values: Object.fromEntries(definition.fields.filter((field) => field.kind !== "secret" && saved[field.key] !== undefined).map((field) => [field.key, saved[field.key]])),
      secrets: Object.fromEntries(definition.fields.filter((field) => field.kind === "secret").map((field) => [field.key, saved[field.key] !== undefined && saved[field.key] !== ""])),
    };
  });
}

const envMap: Record<ConnectorId, Record<string, string>> = {
  quickbooks: { clientId: "CLIENT_ID", clientSecret: "CLIENT_SECRET", refreshToken: "REFRESH_TOKEN", realmId: "REALM_ID", sandbox: "SANDBOX", hosted: "HOSTED" },
  gusto: { clientId: "CLIENT_ID", clientSecret: "CLIENT_SECRET", refreshToken: "REFRESH_TOKEN", companyId: "COMPANY_ID", apiBaseUrl: "API_BASE_URL", tokenUrl: "TOKEN_URL", hosted: "HOSTED" },
  plaid: { clientId: "CLIENT_ID", secret: "SECRET", accessToken: "ACCESS_TOKEN", environment: "ENVIRONMENT", apiBaseUrl: "API_BASE_URL" },
  avalara: { accountId: "ACCOUNT_ID", licenseKey: "LICENSE_KEY", companyCode: "COMPANY_CODE", environment: "ENVIRONMENT", apiBaseUrl: "API_BASE_URL" },
  google: { clientId: "CLIENT_ID", clientSecret: "CLIENT_SECRET", refreshToken: "REFRESH_TOKEN", scope: "SCOPE", hosted: "HOSTED" },
  microsoft: { tenantId: "TENANT_ID", clientId: "CLIENT_ID", clientSecret: "CLIENT_SECRET", refreshToken: "REFRESH_TOKEN", scope: "SCOPE", hosted: "HOSTED" },
  tally: { mode: "MODE", url: "URL", company: "COMPANY", xmlDir: "XML_DIR", outboxDir: "OUTBOX_DIR", command: "MCP_COMMAND" },
  businesscentral: { company: "COMPANY", tenant: "TENANT", environment: "ENVIRONMENT", clientId: "CLIENT_ID", clientSecret: "CLIENT_SECRET", fakeLedger: "FAKE_LEDGER", command: "MCP_COMMAND" },
};

/** The environment prefix a connector's settings use: QuickBooks reads YORAITO_QB_*, Business Central (core's name) YORAITO_BC_*. */
export function connectorEnvPrefix(id: ConnectorId): string {
  return id === "quickbooks" ? "QB" : id === "businesscentral" ? "BC" : id.toUpperCase();
}

export function connectorConfiguredFromEnv(id: ConnectorId, environment: Record<string, string | undefined> = process.env): boolean {
  const definition = connectorDefinition(id);
  const prefix = connectorEnvPrefix(id);
  const hosted = hostedId(id) && environment[`YORAITO_${prefix}_HOSTED`] === "true";
  const keys = requiredFieldKeys(id, hosted);
  return definition.fields
    .filter((field) => keys.has(field.key))
    .every((field) => Boolean(environment[`YORAITO_${prefix}_${envMap[id][field.key] ?? field.key.toUpperCase()}`]?.trim()));
}

export function connectorEnv(store: ConnectorStore, base: Record<string, string | undefined> = process.env): Record<string, string> {
  const env: Record<string, string> = {};
  let hosted = false;
  for (const id of connectorIds) {
    const saved = store[id];
    if (!saved) continue;
    for (const [field, suffix] of Object.entries(envMap[id])) {
      const value = saved[field];
      if (value === undefined || value === "" || typeof value === "boolean" && !value) continue;
      env[`YORAITO_${connectorEnvPrefix(id)}_${suffix}`] = String(value);
      if (field === "hosted" && value === true) hosted = true;
    }
  }
  if (hosted && !env.YORAITO_AUTH_SERVICE_URL) env.YORAITO_AUTH_SERVICE_URL = base.YORAITO_AUTH_SERVICE_URL || HOSTED_AUTH_URL;
  return { ...base, ...env } as Record<string, string>;
}
