# Sliding renewal

Each day the device uses DSH the panel silently re-issues the session cookie (`renewAfterElapsedDays`, default 1); the user can also press 立即续期. The panel shows how many days remain.

## Sub-features

- `renew-silent` the panel renews on use once the elapsed threshold passes.
- `renew-manual` 立即续期 in 更多 calls `GET /api/__trust/renew`.
- `renew-302` the route answers 302 to the authenticated URL with a fresh `Set-Cookie`.
- `renew-days` 更多 shows remaining days from `status.session`.

## How to get to it (user POV)

- Nothing to do for silent renewal. Manual: panel → 更多 → 立即续期.

## Driving it with Playwright

Preconditions:

- Doctor exit 0; a context with the jar cookie.

- **Route behavior.** `ctx.request.get(HOST + '/api/__trust/renew', { maxRedirects: 0 })` → 302, `location` is an authenticated URL, headers include `set-cookie` for `dsh-auth-`.
- **Session read.** `GET /api/__trust/status` → `session` carries remaining days; `renewAfterElapsedDays` is present.
- **Panel display.** Open the panel (panel.md), click 更多: text matches `/剩余 \d+ 天|\d+ more days/`.
- **Proof.** Save the 302 headers with cookie values redacted and the 更多 text, under label R1.

## Gotchas

- Silent renewal needs a day of elapsed use and cannot be observed in one run; the route is verified here, the trigger wiring in `test/apply.test.ts`.
- Redact `set-cookie` values before pasting anywhere.
- Not yet in `test/e2e.mjs`; drive ad hoc or extend the e2e with an R section.
