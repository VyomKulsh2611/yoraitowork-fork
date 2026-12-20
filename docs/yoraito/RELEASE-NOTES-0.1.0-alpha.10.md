# YoraitoWork 0.1.0-alpha.10

First-run fixes from a clean Windows 11 install of 0.1.0-alpha.9 with Ollama (`qwen2.5:3b`).

## What changed

- **Small-model profile works on the v2 engine:** with `YORAITO_SMALL_MODEL_PROFILE=1`, every built-in tool the profile lists (`bash`, `edit`, `read`, `websearch` and the rest) is now denied in the v2 engine's generated and inline permission rules, so a small local model uses the finance tools instead of web search. The finance MCP tools stay available. The profile stays **off by default**.
- **Declined steps read clearly:** pressing Deny now shows **"You declined this step"** and how to carry on, instead of "This action couldn't finish". The permission card says "The assistant is asking for permission to continue".
- **Flows journal loading:** the journal form no longer says "This account does not have the preparer role" while the page is loading the local user. Send waits until roles are known.
- **Tests:** new tests cover the v2 engine deny rules, the declined-step wording, and the journal form's loading state.

## Platforms

- macOS Apple silicon
- Windows x64

## Known limits

See [ALPHA-LIMITS.md](ALPHA-LIMITS.md). The build is unsigned; the updater is not automatic; the finance tools keep their own alpha limits.
