import { createDecipheriv, createECDH, createHash, hkdfSync, randomBytes } from "node:crypto";
import { createServer } from "node:http";

const PROVIDERS = {
  quickbooks: { authorizeUrl: "https://appcenter.intuit.com/connect/oauth2", tokenUrl: "https://oauth.platform.intuit.com/oauth2/v1/tokens/bearer", scope: "com.intuit.quickbooks.accounting", pkce: false, basic: true },
  gusto: { authorizeUrl: "https://api.gusto.com/oauth/authorize", tokenUrl: "https://api.gusto.com/oauth/token", scope: "read:employees read:payroll read:time_off read:employers", pkce: false, basic: false },
  google: { authorizeUrl: "https://accounts.google.com/o/oauth2/v2/auth", tokenUrl: "https://oauth2.googleapis.com/token", scope: "https://www.googleapis.com/auth/gmail.readonly https://www.googleapis.com/auth/drive.readonly", pkce: true, basic: false, extra: { access_type: "offline", prompt: "consent", include_granted_scopes: "true" } },
  microsoft: { authorizeUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/authorize", tokenUrl: "https://login.microsoftonline.com/common/oauth2/v2.0/token", scope: "offline_access Mail.Read Files.Read", pkce: true, basic: false, extra: { response_mode: "query" } },
};

export const DEFAULT_AUTH_SERVICE_URL = "https://auth.yoraito.ai";

function prefix(id) {
  return id === "quickbooks" ? "QB" : id.toUpperCase();
}

/** The environment for a sign-in, with the app's client ID and secret typed on the Connectors page put in. Without
 * them the saved connector values and the process environment are used, as before. */
export function oauthEnvironment(id, app, environment = process.env) {
  const next = { ...environment };
  const clientId = typeof app?.clientId === "string" ? app.clientId.trim() : "";
  const clientSecret = typeof app?.clientSecret === "string" ? app.clientSecret.trim() : "";
  if (clientId) next[`YORAITO_${prefix(id)}_CLIENT_ID`] = clientId;
  if (clientSecret) next[`YORAITO_${prefix(id)}_CLIENT_SECRET`] = clientSecret;
  return next;
}

export function oauthConfigFromEnv(id, environment = process.env) {
  const provider = PROVIDERS[id];
  if (!provider) throw new Error(`OAuth is not supported for ${id}.`);
  const clientId = environment[`YORAITO_${prefix(id)}_CLIENT_ID`]?.trim();
  const clientSecret = environment[`YORAITO_${prefix(id)}_CLIENT_SECRET`]?.trim();
  if (!clientId || !clientSecret) throw new Error(`${id} OAuth needs a client ID and client secret.`);
  const tenant = environment.YORAITO_MICROSOFT_TENANT_ID?.trim() || "common";
  return {
    id, clientId, clientSecret,
    authorizeUrl: environment[`YORAITO_${prefix(id)}_AUTHORIZE_URL`]?.trim() || (id === "microsoft" ? `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize` : provider.authorizeUrl),
    tokenUrl: environment[`YORAITO_${prefix(id)}_TOKEN_URL`]?.trim() || (id === "microsoft" ? `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/token` : provider.tokenUrl),
    scope: environment[`YORAITO_${prefix(id)}_SCOPE`]?.trim() || provider.scope,
    pkce: provider.pkce, basic: provider.basic, extra: provider.extra ?? {},
  };
}

function base64url(bytes) {
  return Buffer.from(bytes).toString("base64url");
}

export async function createPkce() {
  const verifier = base64url(randomBytes(48));
  return { verifier, challenge: base64url(createHash("sha256").update(verifier).digest()) };
}

export function authorizationUrl(config, { redirectUri, state, challenge }) {
  const url = new URL(config.authorizeUrl);
  url.searchParams.set("client_id", config.clientId);
  url.searchParams.set("response_type", "code");
  url.searchParams.set("redirect_uri", redirectUri);
  url.searchParams.set("state", state);
  if (config.scope) url.searchParams.set("scope", config.scope);
  for (const [key, value] of Object.entries(config.extra)) url.searchParams.set(key, value);
  if (config.pkce && challenge) {
    url.searchParams.set("code_challenge", challenge);
    url.searchParams.set("code_challenge_method", "S256");
  }
  return url.toString();
}

async function tokenRequest(config, body, fetchImpl) {
  const headers = { "Content-Type": "application/x-www-form-urlencoded", Accept: "application/json" };
  if (config.basic) headers.Authorization = `Basic ${btoa(`${config.clientId}:${config.clientSecret}`)}`;
  else { body.set("client_id", config.clientId); body.set("client_secret", config.clientSecret); }
  if (config.scope && !body.has("scope")) body.set("scope", config.scope);
  const response = await fetchImpl(config.tokenUrl, { method: "POST", headers, body });
  const parsed = await response.json().catch(() => null);
  if (!response.ok) throw new Error(`OAuth token exchange failed with HTTP ${response.status}.`);
  if (!parsed?.access_token) throw new Error("OAuth token response had no access token.");
  return { accessToken: parsed.access_token, refreshToken: parsed.refresh_token ?? "", expiresIn: parsed.expires_in ?? 3600, scope: parsed.scope, tokenType: parsed.token_type, raw: parsed };
}

export function exchangeAuthorizationCode(config, input, fetchImpl = fetch) {
  const body = new URLSearchParams({ grant_type: "authorization_code", code: input.code, redirect_uri: input.redirectUri });
  if (config.pkce && input.verifier) body.set("code_verifier", input.verifier);
  return tokenRequest(config, body, fetchImpl);
}

export function refreshOAuthToken(config, refreshToken, fetchImpl = fetch) {
  return tokenRequest(config, new URLSearchParams({ grant_type: "refresh_token", refresh_token: refreshToken }), fetchImpl);
}

/** Generate the ephemeral P-256 key pair for a hosted sign-in handoff. */
export function handoffKeypair() {
  const ecdh = createECDH("prime256v1");
  ecdh.generateKeys();
  return { privateKey: ecdh, publicKey: base64url(ecdh.getPublicKey(null, "uncompressed")) };
}

export function makeHandoffState(nonce, port, publicKey) {
  return `v1.${nonce}.${port}.${publicKey}`;
}

/** Open a token payload sealed by the Yoraito auth service (the same "s1" format as yoraito-core). */
export function openSealed(blob, privateKey, aad) {
  const parts = String(blob || "").split(".");
  if (parts.length !== 4 || parts[0] !== "s1") throw new Error("Malformed sealed payload.");
  const ephemeral = Buffer.from(parts[1], "base64url");
  const nonce = Buffer.from(parts[2], "base64url");
  const ciphertext = Buffer.from(parts[3], "base64url");
  if (ciphertext.length < 16) throw new Error("Malformed sealed payload.");
  const shared = privateKey.computeSecret(ephemeral);
  const key = Buffer.from(hkdfSync("sha256", shared, Buffer.alloc(0), Buffer.from("yoraito-token-handoff-v1"), 32));
  const tag = ciphertext.subarray(ciphertext.length - 16);
  const data = ciphertext.subarray(0, ciphertext.length - 16);
  const decipher = createDecipheriv("aes-256-gcm", key, nonce);
  decipher.setAAD(Buffer.from(aad));
  decipher.setAuthTag(tag);
  const plaintext = Buffer.concat([decipher.update(data), decipher.final()]);
  return JSON.parse(plaintext.toString("utf8"));
}

async function authServiceConfig(authServiceUrl, fetchImpl) {
  const base = String(authServiceUrl || DEFAULT_AUTH_SERVICE_URL).trim().replace(/\/$/, "");
  const response = await fetchImpl(`${base}/config`, { headers: { Accept: "application/json" } });
  const body = await response.json().catch(() => null);
  if (!response.ok || !body || typeof body !== "object") throw new Error("The Yoraito sign-in service is not reachable.");
  return { base, providers: body.providers && typeof body.providers === "object" ? body.providers : {} };
}

/** Sign in with Yoraito's own OAuth app through the stateless auth service.
 *
 * The service holds the client secret, exchanges the code and seals the token response to a fresh
 * P-256 key that only this process holds. Tokens travel encrypted through the loopback redirect. */
export async function runHostedConnectorOAuth({ id, authServiceUrl = process.env.YORAITO_AUTH_SERVICE_URL || DEFAULT_AUTH_SERVICE_URL, environment = process.env, openExternal, fetchImpl = fetch, timeoutMs = 5 * 60_000 }) {
  const provider = PROVIDERS[id];
  if (!provider) throw new Error(`OAuth is not supported for ${id}.`);
  if (typeof openExternal !== "function") throw new Error("Opening the sign-in page is not available here.");
  const { base, providers } = await authServiceConfig(authServiceUrl, fetchImpl);
  const entry = providers[id];
  if (!entry?.client_id) throw new Error(`Yoraito's ${id} app is not configured on the sign-in service.`);
  const tenant = id === "microsoft" ? (entry.tenant || environment.YORAITO_MICROSOFT_TENANT_ID?.trim() || "common") : "common";
  const redirectUri = id === "quickbooks" ? `${base}/qbo/callback` : `${base}/oauth/callback/${id}`;
  const config = {
    id,
    clientId: entry.client_id,
    clientSecret: "",
    hosted: true,
    authServiceUrl: base,
    authorizeUrl: environment[`YORAITO_${prefix(id)}_AUTHORIZE_URL`]?.trim() || (id === "microsoft" ? `https://login.microsoftonline.com/${tenant}/oauth2/v2.0/authorize` : provider.authorizeUrl),
    tokenUrl: "",
    scope: environment[`YORAITO_${prefix(id)}_SCOPE`]?.trim() || provider.scope,
    pkce: false,
    basic: false,
    extra: provider.extra ?? {},
  };
  const nonce = base64url(randomBytes(24)).replace(/\./g, "_");
  const { privateKey, publicKey } = handoffKeypair();
  const callback = { resolve: null, reject: null };
  const result = new Promise((resolve, reject) => { callback.resolve = resolve; callback.reject = reject; });
  let settled = false;
  let state = "";
  const server = createServer((request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== "/oauth/hosted" && url.pathname !== "/oauth/qbo/hosted") { response.writeHead(404); response.end("Not found"); return; }
    const fail = (message) => {
      if (settled) return;
      settled = true;
      response.writeHead(400, { "content-type": "text/html; charset=utf-8" });
      response.end(`<!doctype html><title>Yoraito connection</title><h1>Connection failed</h1><p>${message.replace(/[<&]/g, "")}</p>`);
      clearTimeout(timer); server.close(); callback.reject(new Error(message));
    };
    if (url.searchParams.get("state") !== state) return fail("OAuth state did not match.");
    if (url.searchParams.get("error")) return fail("The provider did not approve the sign-in.");
    const sealed = url.searchParams.get("sealed");
    if (!sealed) return fail("The sign-in reply was incomplete.");
    try {
      const payload = openSealed(sealed, privateKey, nonce);
      if (settled) return;
      settled = true;
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end("<!doctype html><title>Yoraito connection</title><h1>Connected</h1><p>You can close this window and return to YoraitoWork.</p>");
      clearTimeout(timer); server.close();
      callback.resolve({
        config,
        tokens: {
          accessToken: payload.access_token,
          refreshToken: payload.refresh_token ?? "",
          expiresIn: payload.expires_in ?? 3600,
          scope: payload.scope,
          tokenType: payload.token_type,
          raw: payload,
        },
        params: id === "quickbooks" ? { realmId: String(payload.realmId ?? "") } : {},
      });
    } catch {
      fail("The sign-in reply could not be read.");
    }
  });
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen({ port: 0, host: "127.0.0.1" }, () => resolve()); });
  const address = server.address();
  if (!address || typeof address === "string") { settled = true; server.close(); throw new Error("OAuth callback server has no port."); }
  state = makeHandoffState(nonce, address.port, publicKey);
  const timer = setTimeout(() => { if (settled) return; settled = true; server.close(); callback.reject(new Error("OAuth sign-in timed out.")); }, timeoutMs);
  try {
    await openExternal(authorizationUrl(config, { redirectUri, state }));
  } catch (error) {
    if (!settled) { settled = true; clearTimeout(timer); server.close(); callback.reject(error); }
  }
  return result;
}

export async function runConnectorOAuth({ id, environment = process.env, openExternal, fetchImpl = fetch, timeoutMs = 5 * 60_000 }) {
  const config = oauthConfigFromEnv(id, environment);
  const state = randomBytes(24).toString("base64url");
  const pkce = config.pkce ? await createPkce() : undefined;
  const callback = { resolve: null, reject: null };
  const result = new Promise((resolve, reject) => { callback.resolve = resolve; callback.reject = reject; });
  let settled = false;
  const server = createServer(async (request, response) => {
    const url = new URL(request.url ?? "/", "http://127.0.0.1");
    if (url.pathname !== "/callback") { response.writeHead(404); response.end("Not found"); return; }
    const fail = (message) => {
      if (settled) return;
      settled = true;
      response.writeHead(400, { "content-type": "text/html; charset=utf-8" });
      response.end(`<!doctype html><title>Yoraito connection</title><h1>Connection failed</h1><p>${message.replace(/[<&]/g, "")}</p>`);
      clearTimeout(timer); server.close(); callback.reject(new Error(message));
    };
    if (url.searchParams.get("error")) return fail(url.searchParams.get("error_description") ?? url.searchParams.get("error"));
    if (url.searchParams.get("state") !== state) return fail("OAuth state did not match.");
    const code = url.searchParams.get("code");
    if (!code) return fail("OAuth callback had no authorization code.");
    const address = server.address();
    if (!address || typeof address === "string") return fail("OAuth callback server has no port.");
    const redirectUri = `http://127.0.0.1:${address.port}/callback`;
    try {
      const tokens = await exchangeAuthorizationCode(config, { code, redirectUri, verifier: pkce?.verifier }, fetchImpl);
      if (settled) return;
      settled = true;
      response.writeHead(200, { "content-type": "text/html; charset=utf-8" });
      response.end("<!doctype html><title>Yoraito connection</title><h1>Connected</h1><p>You can close this window and return to YoraitoWork.</p>");
      clearTimeout(timer); server.close();
      callback.resolve({ config, tokens, params: Object.fromEntries(url.searchParams.entries()) });
    } catch (error) { fail("OAuth token exchange failed."); }
  });
  await new Promise((resolve, reject) => { server.once("error", reject); server.listen({ port: 0, host: "127.0.0.1" }, () => resolve()); });
  const address = server.address();
  if (!address || typeof address === "string") { settled = true; server.close(); throw new Error("OAuth callback server has no port."); }
  const timer = setTimeout(() => { if (settled) return; settled = true; server.close(); callback.reject(new Error("OAuth sign-in timed out.")); }, timeoutMs);
  try {
    await openExternal(authorizationUrl(config, { redirectUri: `http://127.0.0.1:${address.port}/callback`, state, challenge: pkce?.challenge }));
  } catch (error) {
    if (!settled) { settled = true; clearTimeout(timer); server.close(); callback.reject(error); }
  }
  return result;
}
