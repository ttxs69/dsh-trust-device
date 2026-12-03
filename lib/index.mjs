// Host half of dsh-trust-device.
//
// Two exact Fetch routes on the connection's shared /api channel (authenticated
// and owner-only by the connection before dispatch), plus one public pair outside
// /api: a tiny login page for iOS home-screen web apps, whose cookie jar is
// isolated from Safari, with its own web app manifest so the installed app can
// re-run the token exchange inside its own jar.
export const name = 'dsh-trust-device'

export const inject = ['connection', 'webServer', 'webApp']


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
        return { version: Number(version.slice(1)), issuedAt: payload.issuedAt, expiresAt: payload.expiresAt, remainingDays: Math.max(0, (payload.expiresAt - now) / 86_400_000) }
      }
    } catch { /* malformed cookie: the connection would have rejected it */ }
  }
  return null
}

const HTML = `<!doctype html>
<html lang="zh"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1,viewport-fit=cover">
<meta name="apple-mobile-web-app-capable" content="yes"><meta name="apple-mobile-web-app-status-bar-style" content="black-translucent">
<meta name="apple-mobile-web-app-title" content="DSH"><link rel="manifest" href="/__trust/manifest.webmanifest">
<title>DeepSeek Harness</title>
<style>
html,body{height:100%;margin:0;background:#121212;color:#eee;font:15px -apple-system,system-ui,sans-serif}
.c{max-width:420px;margin:0 auto;padding:max(24px,env(safe-area-inset-top)) 20px 24px;display:flex;flex-direction:column;gap:14px;min-height:100%;box-sizing:border-box}
h1{font-size:18px;margin:8px 0 0}p{opacity:.7;line-height:1.5;margin:0}
input{width:100%;box-sizing:border-box;padding:12px 14px;border-radius:10px;border:1px solid #333;background:#1c1c1c;color:#eee;font-size:14px}
button{padding:12px 14px;border-radius:10px;border:1px solid #333;background:#2a2a2a;color:#eee;font-size:15px;cursor:pointer}
.s{display:flex;justify-content:center;padding:40px 0}.spin{width:26px;height:26px;border:3px solid #444;border-top-color:#4f8cff;border-radius:50%;animation:r .9s linear infinite}@keyframes r{to{transform:rotate(360deg)}}
</style></head><body><div class="c" id="c"><div class="s"><div class="spin"></div></div></div>
<script>
var c = document.getElementById('c')
function spin(){ c.innerHTML = '<div class="s"><div class="spin"></div></div>' }
function enter(){ location.replace('/') }
function form(msg){
  c.innerHTML = '<h1>DeepSeek Harness</h1>' +
    '<p>' + msg + '</p>' +
    '<p>在电脑或已登录的设备上打开 DSH → 侧栏底部「远程访问」→ 复制授权链接，粘贴到下面。这台设备会获得 90 天登录态，之后每天使用会自动续期。</p>' +
    '<input id="u" type="url" placeholder="https://' + location.host + '/?token=…" autocomplete="off" autocapitalize="off" spellcheck="false">' +
    '<button id="go">登录</button>' +
    '<p style="font-size:12px">链接等同于密码，不要转发。</p>'
  var u = document.getElementById('u'), go = document.getElementById('go')
  function submit(){ var v = u.value.trim(); if (!v) return; var t; try { t = new URL(v).searchParams.get('token') } catch (e) {} if (!t) { u.style.borderColor = '#ff7b72'; return } location.replace('/?token=' + encodeURIComponent(t)) }
  go.onclick = submit; u.onkeydown = function(e){ if (e.key === 'Enter') submit() }
}
fetch('/api/__trust/status', { credentials: 'same-origin', cache: 'no-store' }).then(function(r){
  if (r.ok) return r.json().then(function(){ enter() })
  form('这台设备还没有登录态。')
}).catch(function(){ form('暂时连不上电脑。确认 Tailscale 已连接，然后重新打开。') })
</script></body></html>`

const MANIFEST = {
  name: 'DeepSeek Harness', short_name: 'DSH', start_url: '/__trust/pwa', scope: '/',
  display: 'standalone', background_color: '#121212', theme_color: '#121212',
  icons: [{ src: '/apple-touch-icon.png', sizes: '180x180', type: 'image/png' }],
}

export function apply(ctx) {
  const advertised = () => {
    try {
      return ctx.webApp.getAdvertisedUrl()
    } catch {
      return ctx.webServer?.getOrigin?.() ?? ''
    }
  }
  const authenticated = () => ctx.connection.authenticatedUrl(advertised())
  const noStore = { 'cache-control': 'no-store' }

  ctx.connection.fetch.register({
    path: '/api/__trust/status',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async (request) => Response.json({
      advertisedUrl: advertised(),
      url: authenticated(),
      renewPath: '/api/__trust/renew',
      pwaUrl: new URL('/__trust/pwa', advertised()).href,
      session: readSessionCookie(request),
    }, { headers: noStore }),
  })

  ctx.connection.fetch.register({
    path: '/api/__trust/renew',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async () => new Response(null, { status: 302, headers: { location: authenticated(), ...noStore } }),
  })

  // Public, unauthenticated: no secret is served here. The page only forwards a
  // token the user pastes to DSH's own exchange route.
  ctx.webServer.register({
    kind: 'exact', path: '/__trust/pwa',
    handler: (_req, res) => { res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...noStore }); res.end(HTML) },
  })
  ctx.webServer.register({
    kind: 'exact', path: '/__trust/manifest.webmanifest',
    handler: (_req, res) => { res.writeHead(200, { 'content-type': 'application/manifest+json; charset=utf-8', ...noStore }); res.end(JSON.stringify(MANIFEST)) },
  })
}
