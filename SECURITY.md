# Security policy

## Reporting a vulnerability

Please **do not** open a public issue for a security problem. Use GitHub's private report form on this repository (Security → Report a vulnerability), or if that is unavailable, email the maintainer (see the npm profile for `ttxs69`). You can expect an acknowledgement within 72 hours.

## What counts

The plugin's whole job is to carry a DSH login credential (the launch token) from the computer to a phone, so the interesting cases are:

- any way for a caller **without** a valid session cookie to read the token URL from `/api/__trust/*`;
- a token leaking through the public routes `/__trust/pwa` or `/__trust/manifest.webmanifest`;
- a route that stays registered after the plugin is removed (it would let a later install fail closed or, worse, serve a stale handler);
- anything in the QR encoding that makes a different URL decode to the same symbol.

Out of scope: the token holder being able to log in (that is the design), and DSH's own cookie exchange, which this plugin does not change.

## Scope of what is checked

CI runs `npm audit` (via `npm ci`), OSV scanning of the lockfile, CodeQL (`security-extended`) on every push and weekly, and the OpenSSF Scorecard publishes to scorecard.dev. Dependencies are kept to one zero-dependency package (`qrcode-generator`) on purpose; its source is inlined into the browser bundle at build time.
