---

name: verify-dsh-trust-device
description: Drive the dsh-trust-device plugin in the user's running DSH web instance the way a phone or browser user does — QR panel, scan-to-install PWA page, manifest, sliding renewal, stale-bundle self-heal — and capture proof. Use to prove a change to src/ or lib/ works against a real host, or when a release needs evidence. Never starts or stops dsh web.
---

# Verify dsh-trust-device

The plugin has no standalone app. Its surface lives inside a running **DSH web** host: a sidebar button that opens the Remote access panel, public routes under `/__trust/*` that a phone hits after scanning, and two authenticated routes under `/api/__trust/*`. Verification drives the **user's live instance** at `https://saraceds-macbook-pro.tail3aa741.ts.net` (Tailscale HTTPS; Chrome must run with `--no-proxy-server`).

## Isolation

- This run never launches or kills `dsh web`. The host is owned by the user and runs from their terminal; the launch token exists only there. If the host is down, stop and report; do not start one.
- All driving happens in **fresh headless Chrome contexts** (Playwright). Each context is its own cookie jar, so a fresh phone and an already signed-in device can be simulated side by side without touching the user's browser.
- The only shared secret is a **valid browser cookie** in a curl jar (`DSH_COOKIE_JAR`, default `/tmp/dsh-cookie7.txt`). It is read, never written. The one mutation the journeys perform is `GET /api/__trust/renew`, which re-issues a cookie inside the headless context only.

## Doctor

Run first, and again whenever anything looks off:

```sh
scripts/verify-doctor.sh   # from the repository root; it is not in this skill's directory
```

Read-only. Checks: the cookie jar holds a `dsh-auth-` line; `/api/__trust/status` answers 200 with `version` and `clientBuild`; the host's `clientBuild` equals the one in `lib/client.js` (a mismatch means the host half is stale because `dsh web` was not restarted after a host-side change — report it, do not restart); cookie-less `GET /` is 401; Playwright resolves from `DSH_PLAYWRIGHT` (default `/Users/sarace/jobsync/package.json`); Google Chrome is installed. Exit 0 means worth driving.

## Drive

Full journey (fresh-jar install flow, panel, manifest, self-heal, contrast), 30–60 s:

```sh
npm run test:e2e          # = node test/e2e.mjs ; honors DSH_COOKIE_JAR, DSH_PLAYWRIGHT
```

Single feature: start at `features/README.md`, then the feature file for exact steps and selectors (renewal has its own helper, see Helpers). Launch pattern for an ad-hoc journey:

```js
import { createRequire } from 'node:module'
const require = createRequire(process.env.DSH_PLAYWRIGHT ?? '/Users/sarace/jobsync/package.json')
const { chromium, devices } = require('playwright')
const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--no-proxy-server'] })
const phone = await browser.newContext({ ...devices['iPhone 14 Pro'], viewport: { width: 390, height: 844 } })
try {
  /* journey */
} finally {
  await browser.close()
}
```

Stable handles (match both locales; DSH picks the UI language):

- Sidebar entry: `button[title="远程访问"], button[title="Remote access"]`
- Panel: `[role=dialog]`; QR: `[role=dialog] canvas`; expand: text `更多` / `More`
- Install page signed-in marker: text `这台设备已登录` (`This device is signed in` on an `en` locale); manifest link: `link[rel=manifest]` (injected after the exchange)
- Status: `GET /api/__trust/status` (cookie required; the panel adds `?build=…&ua=…`); renew: `GET /api/__trust/renew` → 302 to the authenticated URL — DSH re-issues the cookie on the redirect target, so prove renewal by `session.expiresAt` moving, not by a header

## Evidence

- `/tmp/pw-verify.log` — every labeled step (A1…B2) with observed values; the e2e throws on a failed assertion, so a complete log plus exit 0 is the pass record.
- `/tmp/pw-A-install.png`, `/tmp/pw-A-panel.png`.
- For a feature proof capture action and resulting state: the request that carried the build (`/api/__trust/status?build=…`), the manifest JSON, the `Set-Cookie` header from renew (redacted).
- **The QR encodes a live login credential.** Decode any screenshot (jsQR is a devDependency) before it leaves the machine; discard images whose payload is not the example host. Never commit a screenshot taken here.

## Cleanup

- `browser.close()` in a `finally` so headless Chrome never outlives the run.
- Nothing else was started, so nothing else to kill. Never `pkill` by name — the user's own Chrome and host match.
- Evidence under `/tmp` survives on purpose.

## Helpers

- `scripts/verify-doctor.sh` (repository root, not this skill's directory) — the preflight above; exit 0/1, one line per check.
- `.agents/skills/verify-dsh-trust-device/scripts/renew.mjs` — drives Sliding renewal end to end: R0–R3 (route, exchange, panel, 立即续期 button) and S1–S2 (silent trigger, via a page-side rewrite of `session.issuedAt`); writes `/tmp/pw-renew.log`: `node .agents/skills/verify-dsh-trust-device/scripts/renew.mjs`
