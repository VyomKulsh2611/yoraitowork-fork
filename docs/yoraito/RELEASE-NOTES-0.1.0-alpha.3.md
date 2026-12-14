# YoraitoWork 0.1.0-alpha.3

Fixes the Work app issues found in the alpha.2 Windows test.

## What changed

- The first-run and AI settings screens no longer show "Sign in to OpenWork"; YoraitoWork is local-only.
- YoraitoWork no longer starts on the retired OpenCode Zen model. On first run it waits for a provider
  the user connects; if a Zen default was stored by an earlier build it is cleared.
- `yoraito-packs.json` is included in the installed app resources.
- The pack registry records Tax at `0.1.0-alpha.4`, Recon and Cap Table at `0.1.0-alpha.3`,
  Expenses at `0.1.0-alpha.4`, and Reporting at `0.1.0-alpha.2`.

## Platforms

- macOS Apple silicon
- Windows x64

## Known limits

See [ALPHA-LIMITS.md](ALPHA-LIMITS.md). The build is unsigned; the updater is not automatic; the
finance tools keep their own alpha limits.

## Install

Download the macOS or Windows artifact from the release page and check the SHA-256 beside it.
