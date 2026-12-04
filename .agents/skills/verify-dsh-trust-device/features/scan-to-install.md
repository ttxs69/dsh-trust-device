# Scan-to-install PWA

A phone scans the QR, opens the public install page and is signed in without typing anything; the page offers an Add to Home Screen manifest whose `start_url` carries the device's own token, so the Home Screen app can sign itself in again on first launch.

## Sub-features

- `install-signin` opening the install URL with a valid token signs the device in and shows 已登录.
- `install-manifest` `link[rel=manifest]` href and the manifest's `start_url` carry the token; `display` is standalone.
- `install-fallback` opening the page without a token, or with an expired one, shows the paste-a-link form instead.

## How to get to it (user POV)

- Point the phone camera at the panel QR and open the link. Fallback: paste the link copied from 更多 → 复制访问地址.

## Driving it with Playwright

Preconditions:

- Doctor exit 0; a fresh context on `devices['iPhone 14 Pro']`.

- **Auth wall.** `goto(HOST + '/')` on the fresh context returns 401.
- **Get the install URL.** With the jar cookie `GET /api/__trust/status` → `installUrl` (contains `/__trust/pwa?token=`). Keep it in memory; never write it to a file that could be committed.
- **Sign in.** `goto(installUrl)`; `waitForSelector('text=已登录', { timeout: 15000 })`.
- **Manifest.** `getAttribute('link[rel=manifest]', 'href')` contains `token=`; the fetched JSON has `start_url` with `token=` and `display: 'standalone'`.
- **Fallback.** Another fresh context `goto(HOST + '/__trust/pwa')`: the paste form is shown and 已登录 is absent.
- **Proof.** `/tmp/pw-A-install.png`, log lines A1–A3.

## Gotchas

- The token in `installUrl` is a live credential.
- A token stops working when `dsh web` restarts (the launch token rotates); re-read `installUrl` after any host restart.
- `已登录` is the only signed-in marker on the install page; if an English marker is added, update the selector.
