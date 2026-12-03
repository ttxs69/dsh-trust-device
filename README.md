# dsh-trust-device

A [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) web plugin: a **Remote Access** panel with a QR code of the authenticated URL, plus **sliding cookie renewal** so devices you actually use never expire.

## Why

`dsh web` authenticates browsers with a signed cookie (default 30 days) that you get by opening a launch-token URL printed once at startup. Two papercuts follow:

- A year later, or on a new phone, you have to find that URL again (it is only in the process log).
- Idle devices and daily-driver devices expire at the same time.

This plugin fixes both without touching DSH's auth internals:

- **Panel** (sidebar footer → QR icon): shows the advertised URL, a QR of the authenticated URL, copy buttons, and "re-login this device".
- **Sliding renewal**: every ~20 hours of use the page silently re-runs the token exchange, refreshing the cookie. Devices you keep using never log out; devices in a drawer expire on schedule. You can then set `connection.cookieMaxAgeDays` to something short (90) in your profile.

## Security model

- The two routes are registered through `ctx.connection.fetch.register`, i.e. on the connection's shared `/api` channel: Host/Origin fence + cookie authentication run first, and only **owner** peers reach exact routes. Unauthenticated callers get `401`.
- The token URL is only ever shown to a browser that already holds an equivalent cookie. No privilege is added.
- The cookie is HttpOnly, SameSite=Strict, host-only; the signing secret stays in DSH's credentials store. Revocation is DSH's: clear the cookie on the device, or delete the `client-connection/browser-session` credential record and restart `dsh`.

## Install

Into a `dsh` web profile:

```sh
dsh plugin --profile web add /path/to/dsh-trust-device   # local checkout
```

The plugin's bundle patch inserts one Loader row (`inject: [connection, webApp]`); HMR picks it up without a restart. Reload the page once; a QR icon appears at the bottom of the sidebar.

Recommended profile settings for remote use behind `tailscale serve`:

```yaml
- id: web-runtime
  name: '@deepseek-ai/dsh-web-app'
  config:
    publicUrl: https://<machine>.<tailnet>.ts.net/
- id: connection
  name: '@deepseek-ai/dsh-client-connection'
  config:
    trustedHosts: [<machine>.<tailnet>.ts.net]
    cookieMaxAgeDays: 90
```

## Development

- `lib/index.mjs` — host half (routes)
- `lib/client.js` — browser half (panel + embedded QR encoder, byte mode / ECC M / versions 1–10)
- `TODO.md` — roadmap

License: MIT.
