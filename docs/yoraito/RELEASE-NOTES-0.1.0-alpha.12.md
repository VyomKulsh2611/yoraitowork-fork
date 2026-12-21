# YoraitoWork 0.1.0-alpha.12

Windows first-run follow-ups from a user test of 0.1.0-alpha.10. Includes the test/import cleanup from 0.1.0-alpha.11.

## What changed

- **Small-model profile covers app and browser tools too:** with `YORAITO_SMALL_MODEL_PROFILE=1`, the profile now also denies OpenWork's own app tools (`openwork_context`, `openwork_query`, `openwork_execute`, the capability/skill/connection tools) and the built-in browser tools (`browser_tabs`, `browser_open`, `browser_observe`, `browser_act`, `browser_extract`, `browser_navigate`, `browser_handoff`) through the same last-wins engine rules and inline config. On the installed alpha.10 build a 4B local model answered a working-capital question with browser tools and a chat search; now only the finance tools stay available. The profile is still **off by default** and Yoraito-only.
- **Clearer engine startup message:** the engine's own local health-check refusal (`health resp: Get "http://127.0.0.1:<port>/health": … connectex: … actively refused it`) on first run now reads as reconnecting to the model, with the raw error under technical details. A refused workspace server and a refused remote provider keep their own readings.
- **Tool failure wording:** steps named after a thing read **"Couldn't use bank accounts"** (matching "Using/Used bank accounts") instead of "Couldn't bank accounts". Steps that start with a verb ("Couldn't list files") are unchanged.
- **Test cleanup (alpha.11):** `JOURNAL_SUGGESTION_TITLE` moved to its own module so the journal card test no longer loads the chat editor; no app behavior change.

## Platforms

- macOS Apple silicon
- Windows x64

## Known limits

See [ALPHA-LIMITS.md](ALPHA-LIMITS.md). The build is unsigned; the updater is not automatic; the finance tools keep their own alpha limits.
