# @ttxs69/dsh-trust-device

English | [中文](README.zh.md)

> For people **already on Tailscale**: scan a QR code with your phone and you are signed in to the [DeepSeek Harness (DSH)](https://github.com/deepseek-ai/deepseek-harness) web UI — in the browser, or as an iOS Home Screen app. **No extra port, no replacement for DSH's auth, one dependency.**

**Status:** early (v0.5.x), actively maintained — interfaces may change. · [MIT](LICENSE) · [`@ttxs69/dsh-trust-device` on npm](https://www.npmjs.com/package/@ttxs69/dsh-trust-device)

[Install](#install) · [Connect a phone](#connect-a-phone) · [How it works](#how-it-works) · [Why minimal](#why-minimal) · [When not to use it](#when-not-to-use-it) · [Requirements](#requirements) · [Security model](#security-model) · [Troubleshooting](#troubleshooting)

<picture>
  <source media="(prefers-color-scheme: dark)" srcset="docs/panel-dark.png">
  <img src="docs/panel-light.png" alt="The Remote access panel: a QR code with the hint 'Scan with your phone camera, then on the page that opens: Share → Add to Home Screen'" width="420">
</picture>

_The panel: one QR code and one sentence. Everything else is behind **More**._

## Features

- **One-scan sign-in that survives restarts** — the QR carries a durable plugin link; the page exchanges it for DSH's current launch URL, DSH signs the device in, and the same link keeps working after `dsh web` restarts.
- **Sliding renewal** — every day of use the page renews the session cookie, so a device you keep using never logs out.
- **iOS Home Screen app** — a per-install manifest lets the installed app sign its own isolated cookie jar in on first launch.
- **One durable capability, no extra moving parts** — no listening port and no traffic proxy. The plugin keeps one random link-signing key in DSH's credentials store; DSH still issues and verifies every session cookie. One dependency, 30 KB.

## Why minimal

DSH's session cookie and launch token are managed by the host; the session signing secret lives in DSH's credentials store. The plugin adds one capability that outlives a process: a signed install link backed by its own key in that store. Each sign-in exchanges the link for DSH's **current** launch URL, and DSH then issues its standard session cookie. **The plugin does not replace the session authentication machinery — it makes it phone-friendly** and keeps the link pointing at the new launch URL after a restart.

That means "who can sign in" is decided by two layers: **reaching `dsh web`** (the network layer — usually your tailnet) and **holding a valid link** (you scanned it, or already had a session). The link is a bearer credential; the plugin has no per-device identities, passwords or revocation list between those layers (see [When not to use it](#when-not-to-use-it)).

## Install

```sh
# computer: one command, no restart
dsh plugin --profile web add @ttxs69/dsh-trust-device
# -> 'Remote access' appears at the bottom of the DSH sidebar

# phone: camera -> scan the QR -> the page that opens signs this device in
#        optional: Safari Share -> Add to Home Screen   (needs HTTPS)
```

The phone must be able to reach `dsh web`, and the PWA flow needs HTTPS — see [Requirements](#requirements); with Tailscale this is one command (`tailscale serve`).

> [!IMPORTANT]
> The QR code **is** a durable login credential: anyone who scans it or copies the link can sign in, including after a restart, until you reset the link. Show it only to devices you trust, and do not post screenshots of your real panel. (The one above encodes an example address.)

Local checkout instead: `dsh plugin --profile web add /path/to/dsh-trust-device`. The bundle patch inserts one Loader row (`inject: [connection, webServer, webApp, credentials]`) and applies without a restart; host-side changes to a linked checkout are not hot-replaced — `remove`, then `add` again.

## How it works

- The plugin reads its random 256-bit link key from a DSH credentials record and derives a link token from it; QR codes and install links carry that token, never DSH's launch token. The key stays on the host, and both the key and the link survive a restart.
- The page the QR opens validates the link at `/__trust/enter` and is redirected to DSH's **current** authenticated URL, which exchanges the launch token for DSH's standard session cookie. The **per-install web-app manifest** gets the same durable link in its `start_url`, so the installed app can sign its own isolated cookie jar in after a restart too.
- Each day of use the page silently renews the cookie (sliding expiry), so a device in regular use never hits the 90-day wall.
- **More → Reset link** generates a new key and link immediately. Previously shown QR codes and links stop working; sessions that are already signed in keep their DSH cookies.

## When not to use it

- **You only ever use DSH in one browser on the computer it runs on** — the built-in launch URL is all you need.
- **You do not have Tailscale and do not want it** — then you need a solution that solves networking itself. The community has mature ones: [dsh-mobile](https://github.com/saya-ch/dsh-mobile) (pairing + device management + several tunnels + a mobile layout), [dsh-pocket](https://github.com/shaobeichen/dsh-pocket), [ds-harness-remote](https://github.com/liguobao/ds-harness-remote). All are far larger than this plugin because they take on networking and credentials themselves.
- **You need per-device revocation, push notifications, or a redesigned phone UI** — same answer as above. This plugin has one shared link capability, not per-device identities: revoke a device in Tailscale (see [Day to day](#day-to-day)), and reset the link for everyone if it leaked.
- **You need remote access for people you do not trust individually** — this plugin trusts whoever can reach `dsh web` _and_ scan a QR you show them. Put an identity layer in front of DSH first.

## Connect a phone

**One scan is all it takes.** Computer: DSH → **Remote access** (zh: 远程访问) at the bottom of the sidebar. Phone: scan the QR with the camera and open the link. The page signs the phone in by itself, then:

- **Browser only** (HTTP or HTTPS): tap _Use it in Safari for now_. Done.
- **Full-screen app** (iOS/iPadOS, needs HTTPS): on that page, Safari **Share → Add to Home Screen**. The installed app signs itself in inside its own cookie jar on first launch.

Copy-paste is only a fallback: the panel's **Copy QR link** (zh: 复制二维码链接) is for devices you cannot scan to, **Copy address** (zh: 复制访问地址) is the plain DSH address without a token — for a device that is already signed in, not for the install page. The page asks for a pasted link only when opened without one, or when its link was reset — then scan the new QR. A `dsh web` restart alone no longer invalidates the link.

Upgrading from a version before durable links: old QR codes carried a launch token and stop working when DSH restarts. After upgrading, open the panel and scan or copy the new link once. Existing browser sessions are untouched.

## Day to day

Nothing. Every day of use the page silently renews the cookie; a device you keep using never logs out.

- **Idle for 90 days**: the panel or app asks for the authorization link once; paste it from any signed-in device.
- **Lost device**: remove it from the tailnet in the Tailscale admin console (Machines → the device → Remove). It can no longer reach DSH, and the plugin needs no action — this is the direct benefit of treating the network layer as the trust boundary: one console manages every device, and every tailnet service is cut off at once.
- **Reset the sign-in link**: in the panel, open **More** (zh: 更多) → **Reset link** (zh: 重置链接), then click again to confirm. The old QR codes and links stop working at once, and the panel shows the new QR. Already signed-in browsers keep their DSH cookies; resetting does not revoke existing sessions.
- **To end every browser session at once**: delete the `client-connection/browser-session` record in `$DSH_HOME/.credentials.yaml` (`~/.dsh` by default) and restart `dsh`. Restarting no longer invalidates the plugin's QR or link, so also use **More → Reset link** if the old link must stop signing in.

## Requirements

The plugin is network-agnostic: it does not call Tailscale (or any other VPN) and only builds links from the address DSH advertises.

> [!NOTE]
> **Browser-only use works over plain `http://`** (for example `http://192.168.x.x:3080` on a LAN): DSH's session cookie is `HttpOnly; SameSite=Strict` and only carries `Secure` when DSH's own listener terminates TLS, so sign-in, the QR and sliding renewal all work. What does _not_ work without HTTPS:
>
> - **iOS Home Screen app (PWA).** Web-app manifests need a secure context; over `http://`, Add to Home Screen gives a bookmark-like shortcut, not a standalone app.
> - **Copy buttons.** `navigator.clipboard` is secure-context-only; select the link manually instead.
> - **Transport privacy.** The token and cookie travel in clear text. Fine on a trusted LAN, not over the internet.

**HTTPS is required for the PWA flow.** Recommended: [Tailscale](https://tailscale.com) (`tailscale serve --bg http://127.0.0.1:3080`) — a valid certificate, reachable only from your tailnet, nothing exposed to the public internet, and device management thrown in. Any equivalent works: a private WireGuard/ZeroTier network plus your own HTTPS reverse proxy, or a public domain behind Caddy/nginx — in the latter case anyone who can reach DSH is at the gate, so put an identity layer (e.g. Cloudflare Access) in front rather than relying on the launch token or this link alone.

### No Tailscale?

**Tailscale is the simplest route** and the one this README assumes: free for personal use, no VPS, domain, certificate or port forwarding — install it on the computer and the phone, run `tailscale serve`, set `publicUrl`, done.

If you would rather not run a VPN-style client this plugin still works, but you now own the question "who can reach DSH" — which is exactly the part Tailscale takes care of. Pick by what you already have:

- **A VPS (best latency inside mainland China):** reverse tunnel from the computer to it ([rathole](https://github.com/rapiz1/rathole) or frp), terminate HTTPS there with Caddy/nginx, and add an authentication layer in front — DSH is otherwise reachable by anyone who finds the address. In mainland China a domain without ICP filing is blocked on 443, so use a non-standard port and DNS-01 certificates.
- **Nothing but a domain on Cloudflare (outside China):** `cloudflared tunnel --url http://127.0.0.1:3080` gives an HTTPS address in one command; add Cloudflare Access in front of it. Free-tier edges are overseas, so it is slow and unstable from mainland China.
- **Port forwarding on a home router:** not recommended — most home broadband has no public IPv4, and a self-signed certificate blocks the PWA flow.

Whichever you choose, set in the web profile: `web-runtime.publicUrl: https://<that-address>/` and `connection.trustedHosts: [<that-host>]`.

## Security model

**Trust boundary.** This plugin establishes no per-device identity. A device can sign in to DSH only if it both ① reaches `dsh web` at the network layer (under Tailscale: is a member of your tailnet) and ② holds a valid link — it scanned your QR or received the link from you, or already has a DSH session cookie. The first is governed by your networking; the second by who sees your screen. Revoking a device means removing it at the network layer. The plugin's one global lever is **Reset link**, which invalidates the shared link but does not end existing DSH sessions.

**What the plugin itself does.**

- The link token is HMAC-SHA256 over a versioned context with a random 256-bit key. The key lives only in the DSH credentials grant record `dsh-trust-device/link`, not in the QR, HTML or browser storage. It is not DSH's cookie-signing key or launch token; Reset link replaces it.
- The three `/api/__trust/*` routes (status, renew, rotate) run on the connection's shared `/api` channel: Host/Origin fence and cookie authentication run first, and only **owner** peers reach exact routes. Unauthenticated callers get `401`. The link and current launch URL are only shown to a browser that already holds an equivalent DSH cookie.
- `/__trust/pwa` and its manifest are public and embed no secret; the manifest only echoes a well-formed link supplied in its own query string. `/__trust/enter` validates a link in constant time, returns `401` for a missing or invalid one, and otherwise redirects (without a referrer) to DSH's current authenticated URL so DSH can set its own cookie.
- The status route decodes the browser cookie's JSON payload (`issuedAt`/`expiresAt`) for display only — the connection has already verified the signature.
- Cookies are HttpOnly, SameSite=Strict, host-only; DSH's session signing secret never leaves DSH's credentials store, and the plugin does not read, write or cache it. The only credential the plugin writes is its own link-key grant record.

## Troubleshooting

**The install page says the link is invalid or was reset.**
The link was reset, or its credential record is missing. Show a fresh QR in the panel and scan it. A `dsh web` restart alone no longer invalidates the link.

**The panel shows a 401.**
Your browser's DSH session has expired or was revoked. Sign in to DSH on the computer again, then reload the panel.

**Add to Home Screen does not offer a full-screen app.**
The page was opened over plain `http://`. Web-app manifests need HTTPS — see [Requirements](#requirements).

**The copy buttons do nothing.**
Same cause: `navigator.clipboard` is secure-context-only. Select the link manually, or switch to HTTPS.

**Cannot reach the computer from the phone.**
The phone is not on the computer's network (Tailscale disconnected, or the address changed). Cookies are bound to the host name, so a changed LAN IP also means signing in again.

**I lost my phone — how do I kick it off?**
Remove the device in the Tailscale admin console. If the link itself may have leaked, also use **More → Reset link**; there is no separate per-device "revoke" in the plugin — see [Security model](#security-model) for why.

## Configuration

The bundle patch inserts the plugin row with a default config you can edit in the profile:

| Key                     | Default | Meaning                                                                   |
| ----------------------- | ------- | ------------------------------------------------------------------------- |
| `renewAfterElapsedDays` | `1`     | Sliding renewal: renew the cookie once it is this many days old (of use). |

UI text follows DSH's language (zh/en); the install page follows the phone's language.

## Development

TypeScript, built with [tsdown](https://tsdown.dev); `lib/` holds the committed build output (`npm run build`) and must stay in step with `src/`.

- `src/index.ts` — host half (three authenticated routes; the public PWA page, link exchange + manifest; structural types for the DSH services it touches)
- `src/link.ts` — the durable link key/token (DSH credentials record, rotate and verification)
- `src/client.ts` — browser half (sidebar entry, panel; bundled with `qrcode-generator`, only `react` comes from the host)
- `src/pwa-page.ts` — the public install page
- `npm run check` — the single quality gate: Biome lint/format, `tsc --noEmit`, build, unit tests, README pair check, and that `lib/` matches the committed build. CI runs exactly this.
- `npm test` — `test/qr.test.ts` (versions 1–10 decode with jsQR, UTF-8), `test/link.test.ts` and `test/apply.test.ts` (stable link across a simulated host restart, rotation, routes, manifest, cookie parsing against a fake host)
- `npm run test:e2e` — `test/e2e.mjs` against a live `dsh web` (needs `tailscale serve`, a curl cookie jar in `DSH_COOKIE_JAR`, Google Chrome)
- `npm run dev` — the development loop: a disposable `dev` profile on `127.0.0.1:3099` (`dev.patch.yml`) that imports `src/index.ts` directly and reloads it on every edit, next to the production instance on 3080. The browser half still needs `lib/client.js`, so keep `npx tsdown --watch` running. Do not enable `hmr.root` in the production profile.
