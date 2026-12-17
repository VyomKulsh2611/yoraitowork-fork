# YoraitoWork 0.1.0-alpha.9

Accountants no longer need to create developer apps or collect OAuth client secrets for the browser sign-in connectors. YoraitoWork uses Yoraito's own app credentials through the stateless Yoraito auth service.

## What changed

- **Use Yoraito's app for QuickBooks Online, Gusto, Google and Microsoft:** choose **Connect with browser** and sign in. The client ID comes from `auth.yoraito.ai/config`; the code is exchanged and tokens are refreshed by the auth service. The client secret never reaches the computer.
- **Tokens stay local:** the auth service seals the token reply to a fresh P-256 key held only in memory by YoraitoWork. Only the refresh token is stored, in the operating system's secure storage. The service stores no tokens and never reads ledger or mail data.
- **Bring-your-own app remains available:** open **Use your own app keys (optional)** on a connector to use a firm's own Intuit, Gusto, Google or Entra app. Saved bring-your-own keys keep working.
- **Hosted token refresh:** QuickBooks, Gusto, Google and Microsoft clients refresh through the auth service when the connector was connected that way.
- **Setup copy:** the Connectors page explains that no developer keys are needed for the default sign-in, and keeps the own-app instructions in the optional section.
- **Tests:** new tests cover the sealed token handoff, hosted OAuth loopback flow, hosted env mapping and hosted token refresh.

## Hosted callback URLs

The Yoraito OAuth apps must have these callback URLs registered:

- QuickBooks: `https://auth.yoraito.ai/qbo/callback`
- Google: `https://auth.yoraito.ai/oauth/callback/google`
- Microsoft: `https://auth.yoraito.ai/oauth/callback/microsoft`
- Gusto: `https://auth.yoraito.ai/oauth/callback/gusto`

QuickBooks uses the existing Yoraito Intuit app callback. The other three take effect once their callback URLs are registered on Yoraito's provider apps.

## Platforms

- macOS Apple silicon
- Windows x64

## Known limits

See [ALPHA-LIMITS.md](ALPHA-LIMITS.md). The build is unsigned; the updater is not automatic; the finance tools keep their own alpha limits. Plaid, Avalara and Business Central still need firm-specific account credentials or tenant consent; Tally is local.
