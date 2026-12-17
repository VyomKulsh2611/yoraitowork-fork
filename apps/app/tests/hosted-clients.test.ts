import { describe, expect, test } from "bun:test";
import { quickBooksConfigFromEnv, createQuickBooksClient } from "../src/finance/connectors/quickbooks/client";
import { gustoConfigFromEnv, createGustoClient } from "../src/finance/connectors/gusto/client";
import { cloudConfigFromEnv } from "../src/finance/connectors/cloud/client";

describe("hosted connector clients", () => {
  test("QuickBooks refreshes through the Yoraito auth service with no client secret", async () => {
    const config = quickBooksConfigFromEnv({ realmId: "123" }, {
      YORAITO_QB_HOSTED: "true", YORAITO_QB_REFRESH_TOKEN: "r1", YORAITO_AUTH_SERVICE_URL: "https://auth.example",
    });
    expect(config).toMatchObject({ hosted: true, authServiceUrl: "https://auth.example", clientId: "", clientSecret: "" });
    const calls: Array<{ url: string; body: string }> = [];
    const client = createQuickBooksClient(config, async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), body: String(init?.body ?? "") });
      if (String(input).includes("/qbo/refresh")) return new Response(JSON.stringify({ access_token: "a1", refresh_token: "r2", expires_in: 3600 }), { status: 200 });
      return new Response(JSON.stringify({ QueryResponse: { CompanyInfo: { CompanyName: "Demo" } } }), { status: 200 });
    });
    await client.getCompany();
    expect(calls[0]).toEqual({ url: "https://auth.example/qbo/refresh", body: JSON.stringify({ refresh_token: "r1" }) });
  });

  test("Gusto refreshes through the Yoraito auth service with no client secret", async () => {
    const config = gustoConfigFromEnv({
      YORAITO_GUSTO_HOSTED: "true", YORAITO_GUSTO_REFRESH_TOKEN: "gr1", YORAITO_GUSTO_COMPANY_ID: "c1",
      YORAITO_AUTH_SERVICE_URL: "https://auth.example",
    });
    expect(config).toMatchObject({ hosted: true, authServiceUrl: "https://auth.example", clientId: "", clientSecret: "" });
    const calls: Array<{ url: string; body: string }> = [];
    const client = createGustoClient(config, async (input: RequestInfo | URL, init?: RequestInit) => {
      calls.push({ url: String(input), body: String(init?.body ?? "") });
      if (String(input).includes("/refresh/gusto")) return new Response(JSON.stringify({ access_token: "ga1", expires_in: 3600 }), { status: 200 });
      return new Response(JSON.stringify([{ id: "e1" }]), { status: 200 });
    });
    await client.listEmployees();
    expect(calls[0]).toEqual({ url: "https://auth.example/refresh/gusto", body: JSON.stringify({ refresh_token: "gr1" }) });
  });

  test("Google and Microsoft hosted configs need only the refresh token and auth service", () => {
    for (const provider of ["GOOGLE", "MICROSOFT"] as const) {
      const config = cloudConfigFromEnv({ provider: provider.toLowerCase() as "google" | "microsoft" }, {
        [`YORAITO_${provider}_HOSTED`]: "true",
        [`YORAITO_${provider}_REFRESH_TOKEN`]: "r1",
        YORAITO_AUTH_SERVICE_URL: "https://auth.example",
      });
      expect(config).toMatchObject({ hosted: true, authServiceUrl: "https://auth.example", clientId: "", clientSecret: "" });
    }
  });
});
