import { shell } from "electron";
import { oauthEnvironment, runConnectorOAuth } from "./finance-oauth.mjs";
import { financeConnectorEnv, financeConnectorSave, financeConnectorValues } from "./finance-connectors.mjs";

// `app`: the client ID and secret typed on the Connectors page. Save needs the refresh token that this sign-in
// produces, so the app's keys reach the sign-in directly instead of having to be saved first.
export async function financeConnectorOAuth(id, app) {
  const environment = oauthEnvironment(id, app, { ...process.env, ...(await financeConnectorEnv()) });
  const result = await runConnectorOAuth({ id, environment, openExternal: (url) => shell.openExternal(url) });
  const existing = await financeConnectorValues(id);
  if (id === "quickbooks") {
    const realmId = result.params.realmId;
    if (!realmId) throw new Error("QuickBooks did not return a realm ID.");
    existing.realmId = realmId;
  }
  const saved = await financeConnectorSave(id, {
    ...existing,
    clientId: result.config.clientId,
    clientSecret: result.config.clientSecret,
    refreshToken: result.tokens.refreshToken || existing.refreshToken,
    ...(result.tokens.scope || result.config.scope ? { scope: result.tokens.scope || result.config.scope } : {}),
  });
  return { ok: true, connector: saved.connector };
}
