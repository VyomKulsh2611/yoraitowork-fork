# YoraitoWork 0.1.0-alpha.5

Fixes found during the alpha.4 walkthrough and removes the remaining OpenWork Cloud
wording from the YoraitoWork build.

## What changed

- **Connections Check works for Tally and Business Central.** `finance.connector.health` now
  accepts every connector shown in Connections instead of a fixed list. Check reads the company
  list through the connector and reports `fake: true` when a Business Central demo ledger export
  stands in for a login.
- **Windows journal Send for review no longer fails with ENOTDIR.** The in-app workbench uses the
  client's own folder (`finance\clients\<id>\...`) instead of the `finance\active` junction when
  Windows cannot follow it (for example when AppData is redirected). A path a person set is kept.
- **No OpenWork Cloud wording in YoraitoWork.** The account-menu model promo, the Cloud settings
  group in the sidebar and command palette, the Cloud Library sign-in banner and empty-state
  button, the OpenWork Cloud MCP diagnostics, and OpenWork runtime/config-source labels are hidden
  or renamed for the local-only YoraitoWork build. Plain OpenWork builds are unchanged.
- **Dependencies refreshed:** Daytona SDK 0.240, `@electron/asar` 4.3.4, `react-router` 8.5.4,
  `undici` 8.14.1, `@paper-design/shaders` 0.0.84, and development tooling.

The read-only Dynamics 365 Business Central connector from alpha.4 is unchanged. Its MCP server
(`yoraito-businesscentral-mcp`) is still not bundled in this installer; install `yoraito-core`
with its `mcp` extra or set the connector command.

## Platforms

- macOS Apple silicon
- Windows x64

## Known limits

See [ALPHA-LIMITS.md](ALPHA-LIMITS.md). The build is unsigned; the updater is not automatic; the
finance tools keep their own alpha limits.
