# Scan-to-install PWA

A phone scans the QR, opens the public install page and is signed in without typing anything; the page offers an Add to Home Screen manifest whose `start_url` carries the device's own token, so the Home Screen app can sign itself in again on first launch.

## Sub-features

- `install-signin` opening the install URL with a valid token exchanges the token (`fetch('/?token=…')`, `src/pwa-page.ts:32`), then shows the marker `这台设备已登录` (English UI: `This device is signed in`) inside `p.ok` with a `✓ ` prefix (`src/pwa-page.ts:38`).
- `install-manifest` `link[rel=manifest]` href and the manifest's `start_url` carry the token; `display` is standalone.
- `install-fallback` opening the page without a token, or with an expired one, shows the paste-a-link form instead.

## How to get to it (user POV)

- Point the phone camera at the panel QR and open the link. Fallback: paste the link copied from 更多 → 复制二维码链接 (`installUrl`, carries the token). 复制访问地址 has no token and cannot be pasted into the form (`src/pwa-page.ts:53`).

## Driving it with Playwright

Preconditions:

- Doctor exit 0; a fresh context on `devices['iPhone 14 Pro']` with `locale: 'zh-CN'` (the page follows `navigator.language`, `src/pwa-page.ts:26`).

- **Auth wall.** `goto(HOST + '/')` on the fresh context returns 401.
- **Get the install URL.** With the jar cookie `GET /api/__trust/status` → `installUrl` (contains `/__trust/pwa?token=`). Keep it in memory; never write it to a file that could be committed.
- **Sign in.** `goto(installUrl)`; `getByText(/这台设备已登录|This device is signed in/).waitFor({ timeout: 15000 })` (`test/e2e.mjs:38`) — `这台设备已登录` on a `zh` locale, `This device is signed in` on `en` (`src/pwa-page.ts:26-38`).
- **Manifest.** `getAttribute('link[rel=manifest]', 'href')` contains `token=`; the fetched JSON has `start_url` with `token=` and `display: 'standalone'`.
- **Fallback.** Another fresh context `goto(HOST + '/__trust/pwa')`: the page probes `/api/__trust/status` first (`src/pwa-page.ts:64`); with no cookie that is 401 and the paste UI appears with 这台设备还没有登录。 — there is no `<form>` element: `input#u` (type url) and `button#go`. `fill('#u', HOST + '/')`, `press('#u', 'Enter')`: the page stays on `/__trust/pwa` and `#u` gets `border-color: rgb(255, 123, 114)` (`src/pwa-page.ts:53`).
- **Proof.** `/tmp/pw-A-install.png`, log lines A1–A3.

## Gotchas

- The token in `installUrl` is a live credential.
- A token stops working when `dsh web` restarts (the launch token rotates); re-read `installUrl` after any host restart.
- The page is served by the host half, and the production profile runs without `hmr.root`: after a change to `src/pwa-page.ts` the live page is the old markup until the user restarts `dsh web`. A `pwa-page`-only change does not move `clientBuild`, so the doctor's staleness check cannot see it — compare the served HTML with `PWA_HTML` in `lib/index.js` when in doubt. Proven case: host at 0.2.3 rendered Chinese for an `en-US` locale although the source has the English branch — a stale host, not a product bug. Match both markers so the journey works in both states.
- The signed-in marker is locale-dependent (`这台设备已登录` / `This device is signed in`); match the context's `locale`.
- The manifest link is injected by script after the exchange (`src/pwa-page.ts:37`); read it after the marker appears, not on load.
- `复制访问地址` (`advertisedUrl`) is not a usable install link; only `installUrl` carries the token.
