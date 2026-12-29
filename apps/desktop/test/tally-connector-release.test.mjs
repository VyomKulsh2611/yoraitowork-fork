import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

// Releases were built without the Tally connector for a while: the packaging only warned, and nothing set the folder.
for (const workflow of ["yoraito-alpha-release.yml", "yoraito-windows.yml"]) {
  test(`${workflow} builds the Tally connector before the installer and refuses to go on without it`, () => {
    const text = readFileSync(new URL(`../../../.github/workflows/${workflow}`, import.meta.url), "utf8");
    const connector = text.indexOf("packaging/tally-connector/build.py");
    const installer = text.indexOf("package:yoraito:windows");
    assert.ok(connector > 0 && installer > connector);
    const before = text.slice(connector, installer);
    assert.match(before, /YORAITO_TALLY_CONNECTOR_DIR=/);
    assert.match(before, /YORAITO_REQUIRE_TALLY_CONNECTOR=1/);
  });
}
