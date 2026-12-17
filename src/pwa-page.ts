// Public install/login page for iOS home-screen web apps, served at /__trust/pwa.
// Inline script, no dependencies: the page must work in a browser that holds no
// cookie yet. Query `?link=` is the host's persistent grant, exchanged for a
// current launch URL so DSH signs this browser in with its normal durable cookie.
// The manifest keeps the same link, so the Home Screen app can sign its isolated
// cookie jar in on its first launch after any host restart.
export const PWA_HTML = `<!doctype html>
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
  var c = document.getElementById('c'), q = new URLSearchParams(location.search), link = q.get('link') || ''
  function esc(s){ return String(s).replace(/[&<>"]/g, function(m){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[m] }) }
  function spin(){ c.innerHTML = '<div class="s"><div class="spin"></div></div>' }
  function head(extra){ return '<img class="logo" src="/icon-192.png" alt=""><h1>DeepSeek Harness</h1>' + (extra || '') }
  function exchange(l){ return fetch('/__trust/enter?link=' + encodeURIComponent(l), { credentials: 'same-origin', redirect: 'follow', cache: 'no-store' }).then(function(r){ if (!r.ok) throw new Error(String(r.status)) }) }
  function probe(){ return fetch('/api/__trust/status', { credentials: 'same-origin', cache: 'no-store' }) }
  function enter(){ location.replace('/') }
  // Safari: already signed in by the exchange above; tell the user how to install.
  function installPage(){
    if (link) { var m = document.createElement('link'); m.rel = 'manifest'; m.href = '/__trust/manifest.webmanifest?link=' + encodeURIComponent(link); document.head.appendChild(m) }
    c.innerHTML = head('<p class="ok">✓ ' + T('这台设备已登录','This device is signed in') + '</p>') +
      '<div class="step"><b>1</b><span>' + T('点 Safari 底部的 <span class="share">分享</span> 按钮（方框向上箭头）','Tap Safari\\'s <span class="share">Share</span> button (square with an up arrow)') + '</span></div>' +
      '<div class="step"><b>2</b><span>' + T('选「添加到主屏幕」，确认','Choose Add to Home Screen and confirm') + '</span></div>' +
      '<div class="step"><b>3</b><span>' + T('以后从主屏幕打开，全屏使用，不用再登录','Open it from the Home Screen from now on; no need to sign in again') + '</span></div>' +
      '<button class="primary" id="open">' + T('先在 Safari 里用一下','Use it in Safari for now') + '</button>' +
      '<p style="font-size:13px">' + T('也可以不装，直接在 Safari 用。','Installing is optional; Safari works too.') + '</p>'
    document.getElementById('open').onclick = enter
  }
  function form(msg){
    c.innerHTML = head('<p>' + esc(msg) + '</p>') +
      '<p>' + T('在电脑或已登录的设备上打开 DSH → 侧栏底部「远程访问」→ 扫码或复制授权链接，粘贴到下面。','On your computer or any signed-in device: DSH → Remote access (bottom of the sidebar) → scan or copy the link, then paste it here.') + '</p>' +
      '<input id="u" type="url" placeholder="https://' + esc(location.host) + '/__trust/pwa?link=…" autocomplete="off" autocapitalize="off" spellcheck="false">' +
      '<button class="primary" id="go">' + T('登录','Sign in') + '</button>' +
      '<p style="font-size:13px">' + T('链接等同于密码，不要转发。','The link works like a password. Do not forward it.') + '</p>'
    var u = document.getElementById('u'), go = document.getElementById('go')
    function submit(){
      var v = u.value.trim(), l = '', t = ''
      try { var p = new URL(v).searchParams; l = p.get('link') || ''; t = p.get('token') || '' } catch (e) {}
      if (l) { location.replace('/__trust/pwa?link=' + encodeURIComponent(l)); return }
      if (t) { location.replace('/?token=' + encodeURIComponent(t)); return }
      u.style.borderColor = '#ff7b72'
    }
    go.onclick = submit; u.onkeydown = function(e){ if (e.key === 'Enter') submit() }
  }
  var isStandalone = window.navigator.standalone === true || window.matchMedia('(display-mode: standalone)').matches
  if (link) {
    exchange(link).then(function(){
      // Inside the installed app: go straight in. In Safari: stay and guide the install.
      if (isStandalone) enter(); else installPage()
    }).catch(function(){
      // A Home Screen app may still have a valid 90-day cookie after its manifest
      // link was rotated or removed. Never strand an already signed-in device.
      probe().then(function(r){ if (r.ok) enter(); else form(T('授权链接已失效，或已被重置。请在 DSH 里重新生成二维码。','This link is invalid or was reset. Generate a fresh QR code in DSH.')) }).catch(function(){ form(T('授权链接已失效，或已被重置。请在 DSH 里重新生成二维码。','This link is invalid or was reset. Generate a fresh QR code in DSH.')) })
    })
    return
  }
  probe().then(function(r){ if (r.ok) enter(); else form(T('这台设备还没有登录。','This device is not signed in yet.')) }).catch(function(){ form(T('暂时连不上电脑。确认 Tailscale 已连接，然后重新打开。','Cannot reach the computer right now. Check that Tailscale is connected and try again.')) })
})()
</script></body></html>`
