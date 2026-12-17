# YoraitoWork 0.1.0-alpha.7

Adds the Connectors page and save-as-flow offer from the demo walkthrough, and fixes browser sign-in with
newly typed app keys.

## What changed

- **Connectors page:** a YoraitoWork-only sidebar entry lists the eight connectors with status, plain setup
  steps and their fields, plus the local data sources this computer can read. Flows links to it instead of
  repeating the connector forms.
- **Connect with browser works before saving:** the Client ID and secret typed on the Connectors page are
  passed directly to the sign-in flow; saved values or environment variables still apply when nothing is typed.
- **Save a finished chat task as a flow:** after a finance task completes, the composer offers to capture,
  bind suggested inputs and freeze it as a reusable flow. Unsupported steps go to Flows for review instead of
  being frozen; Not now hides the offer until the next task.
- **Test stability:** the PDF evidence-pack test has a 20-second bound for its first font load under parallel
  test runs.

## Platforms

- macOS Apple silicon
- Windows x64

## Known limits

See [ALPHA-LIMITS.md](ALPHA-LIMITS.md). The build is unsigned; the updater is not automatic; the
finance tools keep their own alpha limits.
