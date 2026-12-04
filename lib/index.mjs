// Host half of dsh-trust-device.
//
// Two exact Fetch routes on the connection's shared /api channel (authenticated
// and owner-only by the connection before dispatch), plus one public pair outside
// /api: an install/login page for iOS home-screen web apps (whose cookie jar is
// isolated from Safari) and a per-install web app manifest whose start_url carries
// the launch token, so the installed app signs itself in on first launch.

import { appendFileSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'

// Opt-in diagnostics: DSH_TRUST_DEVICE_DIAG=/path/to/file
const diag = (...a) => {
  try {
    appendFileSync(
      process.env.DSH_TRUST_DEVICE_DIAG || join(homedir(), '.dsh/logs/trust-device.log'),
      new Date().toISOString() + ' ' + a.map(String).join(' ') + '\n',
    )
  } catch {
    /* ignore */
  }
}

export const name = 'dsh-trust-device'
// Build id baked into lib/client.js; a browser still running another build reloads once.
const CLIENT_BUILD = (() => {
  try {
    return (
      /CLIENT_BUILD = '([^']+)'/.exec(
        readFileSync(fileURLToPath(new URL('./client.js', import.meta.url)), 'utf8'),
      )?.[1] ?? null
    )
  } catch {
    return null
  }
})()
const VERSION = (() => {
  try {
    return createRequire(import.meta.url)('../package.json').version
  } catch {
    return 'dev'
  }
})()

export const inject = ['connection', 'webServer', 'webApp']

const TOKEN_RE = /^[A-Za-z0-9_-]{8,128}$/
const MANIFEST_PATH = '/__trust/manifest.webmanifest'
const PWA_PATH = '/__trust/pwa'

// The browser cookie is "v<version>.<base64url(JSON)>.<hmac>" (dsh-client-connection
// browser-auth.ts). The request reaching an exact route was already verified by
// the connection, so decoding the JSON body here is display-only and needs no key.
export function readSessionCookie(request, now = Date.now()) {
  const header = request.headers.get('cookie') ?? ''
  for (const part of header.split(';')) {
    const [name, ...rest] = part.trim().split('=')
    if (!name?.startsWith('dsh-auth-')) continue
    const value = rest.join('=')
    const [version, body] = value.split('.')
    if (!body) continue
    try {
      const padded = body.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (body.length % 4)) % 4)
      const payload = JSON.parse(Buffer.from(padded, 'base64').toString('utf8'))
      if (typeof payload.issuedAt === 'number' && typeof payload.expiresAt === 'number') {
        return {
          version: Number(version.slice(1)),
          issuedAt: payload.issuedAt,
          expiresAt: payload.expiresAt,
          remainingDays: Math.max(0, (payload.expiresAt - now) / 86_400_000),
        }
      }
    } catch {
      /* malformed cookie: the connection would have rejected it */
    }
  }
  return null
}

function tokenFrom(url) {
  const t = url.searchParams.get('token') ?? ''
  return TOKEN_RE.test(t) ? t : null
}

function manifest(token) {
  return {
    id: '/',
    name: 'DeepSeek Harness',
    short_name: 'DSH',
    start_url: token ? PWA_PATH + '?token=' + encodeURIComponent(token) : PWA_PATH,
    scope: '/',
    display: 'standalone',
    orientation: 'any',
    background_color: '#121212',
    theme_color: '#121212',
    lang: 'zh',
    icons: [
      { src: '/icon-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/icon-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/icon-maskable-512.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  }
}

// The install/login page. Query `?token=` (from the computer's QR) signs THIS browser
// in and prepares a per-install manifest so the Home Screen app starts with the
// token and signs its own isolated jar in on first launch.
const HTML = `<!doctype html>
<html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="DSH"><title>DeepSeek Harness</title>
<style>
html,body{height:100%;margin:0;background:#121212;color:#eee;font:16px -apple-system,system-ui,sans-serif;-webkit-text-size-adjust:100%}
.c{max-width:420px;margin:0 auto;padding:max(28px,env(safe-area-inset-top)) 22px 28px;display:flex;flex-direction:column;gap:16px;min-height:100%;box-sizing:border-box}
.logo{width:72px;height:72px;border-radius:18px;display:block}
h1{font-size:22px;margin:4px 0 0}p{opacity:.75;line-height:1.55;margin:0}
.step{display:flex;gap:12px;align-items:flex-start;background:#1c1c1c;border-radius:12px;padding:12px 14px}
.step b{display:inline-flex;width:24px;height:24px;border-radius:50%;background:#4f8cff;color:#fff;align-items:center;justify-content:center;font-size:13px;flex:none;margin-top:1px}
.step span{line-height:1.45}
input{width:100%;box-sizing:border-box;padding:13px 14px;border-radius:10px;border:1px solid #333;background:#1c1c1c;color:#eee;font-size:15px}
button{padding:13px 16px;border-radius:12px;border:1px solid #333;background:#2a2a2a;color:#eee;font-size:16px;cursor:pointer}
.primary{background:#4f8cff;border-color:#4f8cff;color:#fff}
.s{display:flex;justify-content:center;padding:48px 0}.spin{width:28px;height:28px;border:3px solid #444;border-top-color:#4f8cff;border-radius:50%;animation:r .9s linear infinite}@keyframes r{to{transform:rotate(360deg)}}
.ok{color:#3fb950;font-weight:600}.share{display:inline-block;padding:0 4px;border:1px solid #555;border-radius:6px}
</style></head><body><div class="c" id="c"><div class="s"><div class="spin"></div></div></div>
<script>
(function(){
  var ZH = !/^en/i.test(navigator.language || 'zh')
  var T = function(zh, en){ return ZH ? zh : en }
  var c = document.getElementById('c'), q = new URLSearchParams(location.search), token = q.get('token') || ''
  function esc(s){ return String(s).replace(/[&<>"]/g, function(m){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m] }) }
  function spin(){ c.innerHTML = '<div class="s"><div class="spin"></div></div>' }
  function head(extra){ return '<img class="logo" src="/icon-192.png" alt=""><h1>DeepSeek Harness</h1>' + (extra || '') }
  function exchange(t){ return fetch('/?token=' + encodeURIComponent(t), { credentials: 'same-origin', redirect: 'follow', cache: 'no-store' }).then(function(r){ if (!r.ok) throw new Error(String(r.status)) }) }
  function probe(){ return fetch('/api/__trust/status', { credentials: 'same-origin', cache: 'no-store' }) }
  function enter(){ location.replace('/') }
  // Safari: already signed in by the exchange above; tell the user how to install.
  function installPage(){
    if (token) { var l = document.createElement('link'); l.rel = 'manifest'; l.href = '/__trust/manifest.webmanifest?token=' + encodeURIComponent(token); document.head.appendChild(l) }
    c.innerHTML = head('<p class="ok">✓ ' + T('这台设备已登录','This device is signed in') + '</p>') +
      '<div class="step"><b>1</b><span>' + T('点 Safari 底部的 <span class="share">分享</span> 按钮（方框向上箭头）','Tap Safari's <span class="share">Share</span> button (square with an up arrow)') + '</span></div>' +
      '<div class="step"><b>2</b><span>' + T('选「添加到主屏幕」，确认','Choose Add to Home Screen and confirm') + '</span></div>' +
      '<div class="step"><b>3</b><span>' + T('以后从主屏幕打开，全屏使用，不用再登录','Open it from the Home Screen from now on; no need to sign in again') + '</span></div>' +
      '<button class="primary" id="open">' + T('先在 Safari 里用一下','Use it in Safari for now') + '</button>' +
      '<p style="font-size:13px">' + T('也可以不装，直接在 Safari 用。','Installing is optional; Safari works too.') + '</p>'
    document.getElementById('open').onclick = enter
  }
  function form(msg){
    c.innerHTML = head('<p>' + esc(msg) + '</p>') +
      '<p>' + T('在电脑或已登录的设备上打开 DSH → 侧栏底部「远程访问」→ 扫码或复制授权链接，粘贴到下面。','On your computer or any signed-in device: DSH → Remote access (bottom of the sidebar) → scan or copy the link, then paste it here.') + '</p>' +
      '<input id="u" type="url" placeholder="https://' + esc(location.host) + '/?token=…" autocomplete="off" autocapitalize="off" spellcheck="false">' +
      '<button class="primary" id="go">' + T('登录','Sign in') + '</button>' +
      '<p style="font-size:13px">' + T('链接等同于密码，不要转发。','The link works like a password. Do not forward it.') + '</p>'
    var u = document.getElementById('u'), go = document.getElementById('go')
    function submit(){ var v = u.value.trim(), t = ''; try { t = new URL(v).searchParams.get('token') || '' } catch (e) {} if (!t) { u.style.borderColor = '#ff7b72'; return } location.replace('/?token=' + encodeURIComponent(t)) }
    go.onclick = submit; u.onkeydown = function(e){ if (e.key === 'Enter') submit() }
  }
  var isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches
  if (token) {
    exchange(token).then(function(){
      // Inside the installed app: go straight in. In Safari: stay and guide the install.
      if (isStandalone) enter(); else installPage()
    }).catch(function(){ form(T('授权链接已失效（DSH 可能重启过）。请重新扫码。','This link has expired (DSH may have restarted). Scan again.')) })
    return
  }
  probe().then(function(r){ if (r.ok) enter(); else form(T('这台设备还没有登录。','This device is not signed in yet.')) }).catch(function(){ form(T('暂时连不上电脑。确认 Tailscale 已连接，然后重新打开。','Cannot reach the computer right now. Check that Tailscale is connected and try again.')) })
})()
</script></body></html>`

export function apply(ctx, config) {
  const renewAfterElapsedDays = Number(config?.renewAfterElapsedDays) > 0 ? Number(config.renewAfterElapsedDays) : 1
  diag('apply start')
  const advertised = () => {
    try {
      return ctx.webApp.getAdvertisedUrl()
    } catch {
      return ctx.webServer?.getOrigin?.() ?? ''
    }
  }
  const authenticated = () => ctx.connection.authenticatedUrl(advertised())
  const tokenOf = () => tokenFrom(new URL(authenticated()))
  const absolute = pathAndQuery => new URL(pathAndQuery, advertised()).href
  const noStore = { 'cache-control': 'no-store' }

  const statusRoute = {
    path: '/api/__trust/status',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async request => {
      diag(
        'status',
        JSON.stringify({
          build: new URL(request.url).searchParams.get('build'),
          ua: (request.headers.get('user-agent') || '').slice(0, 110),
          mode: request.headers.get('sec-fetch-mode'),
          standalone: request.headers.get('sec-fetch-mode') === 'navigate' ? undefined : undefined,
        }),
      )
      const token = tokenOf()
      return Response.json(
        {
          advertisedUrl: advertised(),
          url: authenticated(),
          renewPath: '/api/__trust/renew',
          pwaUrl: absolute(PWA_PATH),
          installUrl: token ? absolute(PWA_PATH + '?token=' + encodeURIComponent(token)) : null,
          session: readSessionCookie(request),
          version: VERSION,
          clientBuild: CLIENT_BUILD,
          renewAfterElapsedDays,
        },
        { headers: noStore },
      )
    },
  }
  const renewRoute = {
    path: '/api/__trust/renew',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async () => new Response(null, { status: 302, headers: { location: authenticated(), ...noStore } }),
  }
  // Wire every registration through ctx.effect so removing the plugin disposes
  // its routes; otherwise a stale entry makes the next install fail with
  // "already registered" and the authenticated routes silently disappear.
  try {
    ctx.effect(() => ctx.connection.fetch.register(statusRoute), 'trust-device: status route')
    ctx.effect(() => ctx.connection.fetch.register(renewRoute), 'trust-device: renew route')
    diag('fetch routes registered')
  } catch (e) {
    diag('fetch route registration failed: ' + (e?.stack || e))
  }

  // Public, unauthenticated. No secret is served: the page only forwards a token
  // the caller already holds to DSH's own exchange route; the manifest echoes it
  // back into start_url for the device that is installing the app.
  const regPublic = (route, label) => {
    try {
      ctx.effect(() => ctx.webServer.register(route), label)
      diag(label + ' registered')
    } catch (e) {
      diag(label + ' failed: ' + (e?.stack || e))
    }
  }
  regPublic(
    {
      kind: 'exact',
      path: PWA_PATH,
      handler: (_req, res) => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...noStore })
        res.end(HTML)
      },
    },
    'trust-device: pwa page',
  )
  regPublic(
    {
      kind: 'exact',
      path: MANIFEST_PATH,
      handler: (req, res) => {
        const token = tokenFrom(new URL(req.url ?? '/', 'http://dsh.internal'))
        res.writeHead(200, { 'content-type': 'application/manifest+json; charset=utf-8', ...noStore })
        res.end(JSON.stringify(manifest(token)))
      },
    },
    'trust-device: manifest',
  )
  diag('apply done')
}
