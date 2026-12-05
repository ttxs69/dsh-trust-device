# Sliding renewal

Each day the device uses DSH the panel silently re-issues the session cookie (`renewAfterElapsedDays`, default 1; the host validates it with a schemastery Config — 0.25–365 in steps of 0.25, an invalid value fails plugin load, `src/index.ts:81-89,155`); the user can also press 立即续期. 更多 shows how many days remain (only when the device holds a session cookie).

## Sub-features

- `renew-silent` the panel renews on use once the elapsed threshold passes.
- `renew-manual` 立即续期 in 更多 calls `GET /api/__trust/renew`, then refetches status (`src/client.ts:201-211`).
- `renew-302` the route answers 302 to the authenticated URL. The plugin sets no cookie itself; DSH's index exchange on the redirect target re-issues it (`src/index.ts:199-204`; `src/client.ts:109-116` follows the redirect).
- `renew-days` 更多 shows remaining days from `status.session`.

## How to get to it (user POV)

- Nothing to do for silent renewal. Manual: panel → 更多 → 立即续期 / Renew now.

## Driving it with Playwright

Preconditions:

- Doctor exit 0; a context with the jar cookie.

- **Whole journey.** `node .agents/skills/verify-dsh-trust-device/scripts/renew.mjs` runs the steps below and prints R0–R3 and S1–S2; exit 0 is the pass.
- **Route behavior.** `ctx.request.get(HOST + '/api/__trust/renew', { maxRedirects: 0 })` → 302; `location` host is the DSH host. No `set-cookie` on this response.
- **Exchange.** Follow the redirect → 200; a second `GET /api/__trust/status` shows `session.expiresAt` later than before. Playwright's `headersArray()` did not surface the exchange's `Set-Cookie` in the proven run — prove renewal by the extended `expiresAt`, not by the header.
- **Session read.** `GET /api/__trust/status` → `session.remainingDays` (fractional days), `renewAfterElapsedDays`.
- **Panel display.** Open the panel (panel.md) at ≥1024 px, click 更多: text matches `/剩余 \d+ 天|\d+ more days/` (days are floored).
- **Manual button (R3).** With 更多 open: read `session.expiresAt`, then `getByRole('button', { name: /^(立即续期|Renew now)$/ }).click()` and wait for the panel's next `/api/__trust/status?build=` response (the refetch `renew()` does after `renewNow()` resolves — the mount fetch is long done). The refetched `session.expiresAt` must be strictly later; the button returns from `续期中…` / `Renewing…` to its idle label.
- **Proof.** `/tmp/pw-renew.log` (R0–R3, cookie values redacted).

## Gotchas

- Silent renewal is observable without waiting: the trigger is `elapsedDays(session) >= renewAfterElapsedDays` computed on the client from `status.session` (`src/client.ts:117-132`). `renew.mjs` section S rewrites `session.issuedAt` in the `/api/__trust/status` response (page-side only) so the page computes a chosen age, and counts `/api/__trust/renew` requests: 0 at 0 days (S1), exactly 1 at `renewAfterElapsedDays + 1` days (S2), whatever the configured threshold is. This proves the trigger, not the server honoring it — R1c proves that, and requires a strictly later `expiresAt`.
- 剩余天数 and 立即续期 only render when `status.session` is non-null (`src/client.ts:337-345`); with no session the 更多 assertion must be reported as unreachable, not weakened.
- Not part of `npm run test:e2e`; the helper above is the harness.
