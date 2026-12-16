import { test } from "node:test";
import assert from "node:assert/strict";
import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createClientRegistry, mergeClientEnv } from "./finance-clients.mjs";

test("isolates client storage and preserves legacy data in the default client", async () => {
  const root = mkdtempSync(join(tmpdir(), "yoraito-clients-"));
  try {
    mkdirSync(join(root, "flows"), { recursive: true });
    writeFileSync(join(root, "flows", "legacy.json"), "{}");
    const registry = createClientRegistry(root);
    const initial = await registry.list();
    assert.equal(initial.activeId, "default");
    assert.equal((await registry.env()).YORAITO_FLOW_DIR, join(root, "clients", "default", "flows"));
    assert.ok((await import("node:fs")).existsSync(join(root, "clients", "default", "flows", "legacy.json")));
    await registry.create({ id: "acme", name: "Acme", baseCurrency: "usd" });
    await registry.setActive("acme");
    const { lstatSync } = await import("node:fs");
    assert.ok(lstatSync(join(root, "active")).isSymbolicLink());
    const acme = await registry.env();
    assert.equal(acme.YORAITO_FLOW_DIR, join(root, "clients", "acme", "flows"));
    // The client's name, for the folder a flow saves its results in when the person does not choose one.
    assert.equal(acme.YORAITO_CLIENT_NAME, "Acme");
    assert.notEqual(acme.YORAITO_FLOW_DIR, (await registry.env("default")).YORAITO_FLOW_DIR);
    await assert.rejects(() => registry.create({ id: "acme", name: "Acme" }), /already exists/);
    await assert.rejects(() => registry.setActive("missing"), /Unknown client/);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("a new profile's first company has a neutral name, not the computer account's name", async () => {
  const root = mkdtempSync(join(tmpdir(), "yoraito-clients-name-"));
  try {
    const registry = createClientRegistry(root);
    const { clients } = await registry.list();
    assert.equal(clients.length, 1);
    assert.equal(clients[0].id, "default");
    assert.equal(clients[0].name, "My company");
    assert.notEqual(clients[0].name, (await import("node:os")).userInfo().username);
  } finally { rmSync(root, { recursive: true, force: true }); }
});

test("the workbench uses the client's folder, not the active link, unless the person set a path", () => {
  const root = join(tmpdir(), "yoraito-finance");
  const scoped = {
    YORAITO_JOURNAL_APPROVAL_DIR: join(root, "clients", "acme", "journal-approvals"),
    YORAITO_FLOW_DIR: join(root, "clients", "acme", "flows"),
    YORAITO_RUN_DIR: join(root, "clients", "acme", "runs"),
    YORAITO_CLIENT_ID: "acme",
  };
  const env = mergeClientEnv(scoped, {
    // Startup defaults through the link: replaced by the client's own folder.
    YORAITO_JOURNAL_APPROVAL_DIR: join(root, "active", "journal-approvals"),
    YORAITO_RUN_DIR: join(root, "active"),
    // A path the person chose: kept.
    YORAITO_FLOW_DIR: join(tmpdir(), "my-flows"),
    YORAITO_CLIENT_ID: "  ",
  }, root);
  assert.equal(env.YORAITO_JOURNAL_APPROVAL_DIR, scoped.YORAITO_JOURNAL_APPROVAL_DIR);
  assert.equal(env.YORAITO_RUN_DIR, scoped.YORAITO_RUN_DIR);
  assert.equal(env.YORAITO_FLOW_DIR, join(tmpdir(), "my-flows"));
  assert.equal(env.YORAITO_CLIENT_ID, "acme");
  // A sibling folder whose name only starts with "active" is not the link.
  assert.equal(mergeClientEnv({ YORAITO_RUN_DIR: "x" }, { YORAITO_RUN_DIR: join(root, "active-old", "runs") }, root).YORAITO_RUN_DIR, join(root, "active-old", "runs"));
});
