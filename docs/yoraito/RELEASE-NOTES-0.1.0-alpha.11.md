# YoraitoWork 0.1.0-alpha.11

Test and import cleanup following 0.1.0-alpha.10. No user-facing behavior change.

## What changed

- **Journal card test no longer loads the chat editor:** `JOURNAL_SUGGESTION_TITLE` moved to `session/chat/journal-suggestion.ts`; `session-empty-hero` re-exports it so existing imports keep working. The home-screen journal card test now imports the small module, so it no longer loads the Lexical chat editor just to read the string. This removes the Bun load-order failure (`HISTORY_MERGE_TAG` before initialization) and the cold-start 5 s timeout.
- **No app behavior change:** the constant value ("Prepare a journal") and the card behavior are unchanged.

## Platforms

- macOS Apple silicon
- Windows x64

## Known limits

See [ALPHA-LIMITS.md](ALPHA-LIMITS.md). The build is unsigned; the updater is not automatic; the finance tools keep their own alpha limits.
