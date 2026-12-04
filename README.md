# @ttxs69/dsh-trust-device

A [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) web plugin: a **Remote Access** panel with a QR code of the authenticated URL, **sliding cookie renewal**, and a **login page for iOS home-screen web apps** (whose cookie jar is isolated from Safari).

## Requirements

The plugin is network-agnostic: it does not call Tailscale (or any other VPN) and only builds links from the address DSH advertises.

**Browser-only use works over plain `http://`** (for example `http://192.168.x.x:3080` on a LAN): DSH's session cookie is `HttpOnly; SameSite=Strict` and only carries `Secure` when DSH's own listener terminates TLS, so sign-in, the QR and sliding renewal all work. What does *not* work without HTTPS:

- **iOS Home Screen app (PWA).** Web-app manifests need a secure context; over `http://`, Add to Home Screen gives a bookmark-like shortcut, not a standalone app.
- **Copy buttons.** `navigator.clipboard` is secure-context-only; select the link manually instead.
- **Transport privacy.** The token and cookie travel in clear text. Fine on a trusted LAN, not over the internet.

**HTTPS is required for the PWA flow.** Recommended: [Tailscale](https://tailscale.com) (`tailscale serve --bg http://127.0.0.1:3080`) — a valid certificate, reachable only from your tailnet, nothing exposed to the public internet. Any equivalent works: a private WireGuard/ZeroTier network plus your own HTTPS reverse proxy, or a public domain behind Caddy/nginx — in that case DSH is reachable by anyone and the launch token is the only gate, so put an identity layer (e.g. Cloudflare Access) in front of it.

### No Tailscale?

**Tailscale is the simplest route** and the one this README assumes: free for personal use, no VPS, domain, certificate or port forwarding — install it on the computer and the phone, run `tailscale serve`, set `publicUrl`, done. Installing it is less work than any alternative below.

If you would rather not run a VPN-style client, pick by what you already have:

- **A VPS (best latency inside mainland China):** reverse tunnel from the computer to it ([rathole](https://github.com/rapiz1/rathole) or frp), terminate HTTPS there with Caddy/nginx, and add an authentication layer in front — DSH is otherwise reachable by anyone who finds the address. In mainland China a domain without ICP filing is blocked on 443, so use a non-standard port and DNS-01 certificates.
- **Nothing but a domain on Cloudflare (outside China):** `cloudflared tunnel --url http://127.0.0.1:3080` gives an HTTPS address in one command; add Cloudflare Access in front of it. Free-tier edges are overseas, so it is slow and unstable from mainland China.
- **Port forwarding on a home router:** not recommended — most home broadband has no public IPv4, and a self-signed certificate blocks the PWA flow.

Whichever you choose, set in the web profile: `web-runtime.publicUrl: https://<that-address>/` and `connection.trustedHosts: [<that-host>]`.

## User flow

The steps below use Tailscale hostnames; substitute your own address if you use another network.

### One-time, on the computer

1. Keep `dsh web` behind `tailscale serve` (tailnet only) and set in the web profile:
   `connection.trustedHosts: [<machine>.<tailnet>.ts.net]`, `connection.cookieMaxAgeDays: 90`,
   `web-runtime.publicUrl: https://<machine>.<tailnet>.ts.net/`.
2. Install the plugin: `dsh plugin --profile web add @ttxs69/dsh-trust-device`. Reload the page once; a QR icon appears at the bottom of the sidebar under **远程访问**.

### New phone or tablet

**One scan is all it takes.** On the computer, open DSH → **远程访问** at the bottom of the sidebar, then with the phone's camera scan the QR code and open the link. The page signs the phone in by itself and then tells you what to do next:

- **Just use the browser**: tap *Use it in Safari for now*. Done.
- **Want a full-screen app (iOS/iPadOS)**: on that same page, tap Safari's **Share → Add to Home Screen**. The installed app signs itself in inside its own cookie jar on first launch, so it starts logged in. Needs HTTPS (see Requirements).

No copy-paste is involved. The panel also offers **复制授权链接** for when you cannot scan (e.g. setting up a device next to you), and **复制 PWA 安装地址** for opening the install page by hand. The page only asks you to paste the link when it was opened without one, or when the link expired because `dsh web` was restarted — in that case scan the new QR.

### Every day

Open the app or page and use DSH. Nothing else to do: every day of use the page silently renews the cookie, so a device you keep using never logs out.

### When a device has been idle for 90 days, or you lost it

- Idle device: the panel/PWA asks for the authorization link once; paste it from any signed-in device.
- Lost device: remove it from the tailnet (Tailscale admin → Machines), or whatever network/access layer sits in front of DSH. To end **every** browser session at once regardless of network, delete the `client-connection/browser-session` record in `$DSH_HOME/.credentials.yaml` and restart `dsh`; every device then re-authenticates once. The launch token changes on restart too, so the old QR/links stop working.

## Security model

- The two `/api/__trust/*` routes run on the connection's shared `/api` channel: Host/Origin fence and cookie authentication run first, and only **owner** peers reach exact routes. Unauthenticated callers get `401`. The token URL is only ever shown to a browser that already holds an equivalent cookie.
- `/__trust/pwa` and its manifest are public and serve no secret; the page only forwards a token the user pastes to DSH's own exchange route.
- The status route decodes the browser cookie's JSON payload (`issuedAt`/`expiresAt`) for display only — the connection has already verified the signature.
- Cookies are HttpOnly, SameSite=Strict, host-only; the signing secret never leaves DSH's credentials store.

## Why

`dsh web` authenticates browsers with a signed cookie (default 30 days) obtained by opening a launch-token URL that is printed once at startup. Three papercuts follow: finding that URL again later, idle and daily-driver devices expiring alike, and iOS Home Screen apps never seeing the cookie Safari received. This plugin addresses all three without touching DSH's auth internals.

## Install

```sh
dsh plugin --profile web add @ttxs69/dsh-trust-device      # from npm
dsh plugin --profile web add /path/to/dsh-trust-device   # local checkout
```

The plugin's bundle patch inserts one Loader row (`inject: [connection, webServer, webApp]`); the Plugin Manager applies it without a restart. Host-side changes to a linked checkout are not hot-replaced: run `dsh plugin --profile web remove @ttxs69/dsh-trust-device` then `add` again.

## Releasing

Bump `version` in `package.json`, commit, then `git tag vX.Y.Z && git push origin vX.Y.Z`. The `release.yml` workflow checks the tag matches the package version, runs the tests, and publishes to npm via GitHub Actions Trusted Publishing (OIDC, with provenance) — no npm token is stored anywhere. CI (`npm ci`, `npm test`, `npm pack --dry-run`) runs on every push and pull request.

## Configuration

The bundle patch inserts the plugin row with a default config you can edit in the profile:

| Key | Default | Meaning |
|---|---|---|
| `renewAfterElapsedDays` | `1` | Sliding renewal: renew the cookie once it is this many days old (of use). |

UI text follows DSH's language (zh/en); the install page follows the phone's language.

## Development

- `lib/index.mjs` — host half (two authenticated routes, the public PWA page + manifest)
- `lib/client.js` — browser half (sidebar entry, panel, embedded QR encoder: byte mode / ECC M / versions 1–10)
- `npm test` — `test/qr.test.mjs`; `npm run test:e2e` — `test/e2e.mjs` (needs a live `dsh web` behind `tailscale serve`, a curl cookie jar in `DSH_COOKIE_JAR`, Google Chrome): every version 1–10 is byte-identical to the `qrcode` reference library at the same mask and decodes with jsQR
- `TODO.md` — roadmap

License: MIT.