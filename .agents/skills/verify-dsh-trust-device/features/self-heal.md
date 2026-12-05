# Stale-bundle self-heal

The host advertises its `clientBuild` on `/api/__trust/status`; a page running an older bundle compares and reloads, so the user does not stay on a stale panel after an upgrade.

## Sub-features

- `heal-advertise` the status route returns the `clientBuild` baked into `lib/client.js`.
- `heal-check` the page calls `/api/__trust/status?build=<its build>` on load.
- `heal-reload` on mismatch `fetchStatus()` reloads once per tab, guarded by the `sessionStorage` key `trust-device-build` (`getItem`/`setItem`, `src/client.ts:93-105`); the next call carries the host build only if the host serves the new `lib/client.js`.

## How to get to it (user POV)

- Invisible; happens on page load.

## Driving it with Playwright

Preconditions:

- Doctor exit 0; a context with the jar cookie.

- **Observe the check.** `page.on('request', r => /\/api\/__trust\/status\?build=/.test(r.url()) && builds.push(new URL(r.url()).searchParams.get('build')))` (the URL also carries `&ua=`; the public install page calls the route without `?build=` and must be filtered out), then `goto(HOST + '/')` and `waitForSelector('button[title="远程访问"], button[title="Remote access"]', { state: 'attached' })`.
- **Host-side proof.** Each status call appends a `status {"build":…}` line to `~/.dsh/logs/trust-device.log` (`src/index.ts:18-27,169-181`); grep it for the build the page sent.
- **Assert.** `builds` is non-empty and every value equals the build in `lib/client.js` (the page always serves the linked bundle). Whether the host agrees is the doctor's finding, not this journey's: after a host-side change without a restart the page is ahead of the host (seen: page `2026-12-04.6`, host `.5`) and `test/e2e.mjs` reports it as B2 `page is current: false` without failing.
- **Proof.** Log lines B1/B2 with the build ids.

## Gotchas

- A mismatch right after a host restart is the expected trigger; capture both pre- and post-reload `build` values.
- If the doctor already flagged host `clientBuild` ≠ `lib/client.js`, this journey proves nothing about new code.
- The reload fires once per tab; a second visit in the same tab will not reload again. Use a fresh context to retest.
