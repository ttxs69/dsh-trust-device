# dsh-trust-device verification map

Maintained source for proving the user-facing behavior of the plugin. Read this index, then open the feature file as the recipe. Harness: Playwright (Chrome, headless) against the user's running DSH web host.

## Baseline preconditions

- `scripts/verify-doctor.sh` (repository root) exits 0 (host up, auth wall on, cookie jar valid, Playwright + Chrome available).
- Host `https://saraceds-macbook-pro.tail3aa741.ts.net` over Tailscale; Chrome with `--no-proxy-server`.
- Cookie jar at `DSH_COOKIE_JAR` (default `/tmp/dsh-cookie7.txt`), read-only.
- If the doctor warns about `clientBuild`, the host half is stale: journeys run against old host code. Say so in the report; do not restart `dsh web`.

## Driving conventions

- Every journey starts from a fresh `browser.newContext()`; never the user's browser profile.
- Match both UI locales in selectors (`远程访问` / `Remote access`, `更多` / `More`).
- Treat commands as literal. Keep paths, headers and flags unchanged.
- Mutations are limited to `GET /api/__trust/renew` inside a headless context.

## Proof and skip reporting

- Capture the action and the resulting state, not only the final screen.
- Log lines reuse the `A1`…`B2` labels from `test/e2e.mjs`; new sections take the next free letter.
- Report an unreachable path with the attempted command and the unmet precondition. Do not report a skipped entry point as verified through another path.
- Any screenshot containing the QR must be decoded before it leaves the machine; the payload must be the example host.

## Feature entry contract

Each feature file: H1 + one paragraph, then exactly four H2s — `Sub-features`, `How to get to it (user POV)`, `Driving it with Playwright` (starts with `Preconditions:`; labeled bullets pair action, command, observable result), `Gotchas`.

## Features

- [Remote access panel](./panel.md) — sidebar entry, QR, 更多 section, contrast.
- [Scan-to-install PWA](./scan-to-install.md) — public install page signs a fresh device in; per-install manifest.
- [Sliding renewal](./renewal.md) — cookie re-issue on use; remaining days in the panel.
- [Stale-bundle self-heal](./self-heal.md) — page reloads when its bundle build is behind the host.
