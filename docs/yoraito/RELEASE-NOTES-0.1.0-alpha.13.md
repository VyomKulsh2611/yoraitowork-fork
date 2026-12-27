# YoraitoWork 0.1.0-alpha.13

QuickBooks sign-in with your own Intuit app now returns to YoraitoWork, and a sign-in that gets stuck can be cancelled.

## What changed

- **Fixed return address for own-app QuickBooks and Gusto sign-in:** with your own Intuit app keys, the browser now returns to `http://localhost:8766/callback` (Gusto: `http://localhost:8767/callback`) instead of a random port. Intuit only returns to addresses registered in advance, so the old path could not finish. The Connectors page shows the exact redirect URI to register on your app.
- **Longer sign-in window:** you have 15 minutes to finish signing in (password reset, verification code, picking a company) instead of 5.
- **Cancel a sign-in:** a waiting sign-in shows a Cancel sign-in button. Cancelling stops the wait on the desktop and web, closes the loopback listener, and makes the page usable again.
- **Real failure reasons:** provider errors such as access denied, a missing QuickBooks company, or an auth-service outage now say what happened in both the browser and the app, instead of a generic "did not approve the sign-in".
- **Window returns to the front:** when a sign-in ends in the browser, the desktop app brings its window forward.
- **Desktop and web parity:** `finance-oauth.mjs` and `packages/finance-workbench/src/oauth.mjs` share the same implementation; the server web routes accept `financeConnectorOAuthCancel` for the owner scope.
- **Tests:** 36 tests across the changed OAuth/connector page/route files; app and server type checks clean.

## Platforms

- macOS Apple silicon
- Windows x64

## Known limits

See [ALPHA-LIMITS.md](ALPHA-LIMITS.md). The build is unsigned; the updater is not automatic; live QuickBooks companies need Yoraito's app (Intuit accepts a localhost return address only for an app's development keys).
