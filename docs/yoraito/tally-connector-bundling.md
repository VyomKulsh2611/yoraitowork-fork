# Shipping the Tally connector with the installer

TallyPrime is read and written through yoraito-core's `yoraito-tally-mcp` program. The installer ships it, so a
normal install connects with no environment variables and no `PATH` change.

## What the app does

- `package:yoraito:windows` stages the folder named by `YORAITO_TALLY_CONNECTOR_DIR` into
  `resources/tally-connector`. That folder must hold `yoraito-tally-mcp.exe` and everything it needs to run.
- When the packaged app starts it finds the program there and records its full path in
  `YORAITO_TALLY_BUNDLED_COMMAND`. The Tally client uses it when the connector command is empty or
  `yoraito-tally-mcp`, or is exactly that path. No approved-list entry is needed for it.
- Any other connector command still has to be a full path on `YORAITO_TALLY_ALLOWED_COMMANDS`.
- A development run, or a build made without the folder, has no bundled connector and falls back to
  `yoraito-tally-mcp` on the `PATH`.

## Building the installer with it

The release workflow (`yoraito-alpha-release.yml`) and the manual Windows build (`yoraito-windows.yml`) do all of this:
they check out yoraito-core at `YORAITO_CORE_REF`, build the connector, and stop when it is missing or does not answer.
The commit it was built from is in `resources/tally-connector/SOURCE-COMMIT.txt`. On your own computer:

1. In a yoraito-core checkout: `pip install -e ".[mcp]" pyinstaller`, then
   `python packaging/tally-connector/build.py <new folder>`. The result is a folder holding `yoraito-tally-mcp.exe` and
   what it needs, and the build has already started it once against a made-up TallyPrime.
2. Set `YORAITO_TALLY_CONNECTOR_DIR` to that folder.
3. Set `YORAITO_REQUIRE_TALLY_CONNECTOR=1` for a release build. Without it a missing connector only prints a
   warning and the installer is built without one.

An installer that was already built without the connector can be completed by copying the contents of that folder into
`resources/tally-connector` of the installed app. Installing a newer version replaces the folder.
