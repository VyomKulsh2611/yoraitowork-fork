# YoraitoWork 0.1.0-alpha.6

Fixes a finance-flows display issue found during the demo walkthrough.

## What changed

- **A flow run opens in the right-hand panel with no chat open.** YoraitoWork starts on the
  new-task screen with no chat session selected; opening Flows from there and starting or
  choosing a run now opens it as a Run tab in the right-hand panel using the no-session panel
  tabs, instead of drawing the run inline at the bottom of the Flows page.
- **The inline run card stays as the fallback** if the panel cannot take the run, and a run
  that finishes after the person has left the page is still not opened for them.

## Platforms

- macOS Apple silicon
- Windows x64

## Known limits

See [ALPHA-LIMITS.md](ALPHA-LIMITS.md). The build is unsigned; the updater is not automatic; the
finance tools keep their own alpha limits.
