# YoraitoWork 0.1.0-alpha.4

Adds the read-only Dynamics 365 Business Central connector.

## What changed

- Connections now offers **Dynamics 365 Business Central** (read-only): company, Entra tenant,
  environment, client ID and client secret, or a demo General Ledger Entries export.
- Tools: `connector.businesscentral.read` and `connector.businesscentral.health`. Nothing is posted
  back to Business Central.
- The connector starts `yoraito-businesscentral-mcp` from `yoraito-core`. This alpha does not bundle
  that program in the installer; install `yoraito-core` with its `mcp` extra or set the connector
  command. `YORAITO_BC_BUNDLED_COMMAND` is reserved for a future bundled build.
- The earlier Work fixes remain: no OpenWork sign-in copy, no stored OpenCode Zen default, and
  `yoraito-packs.json` in the app resources.

## Platforms

- macOS Apple silicon
- Windows x64

## Known limits

See [ALPHA-LIMITS.md](ALPHA-LIMITS.md). The build is unsigned; the updater is not automatic; the
finance tools keep their own alpha limits.
