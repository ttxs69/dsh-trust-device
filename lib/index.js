import { appendFileSync, readFileSync } from "node:fs";
import { createRequire } from "node:module";
import { homedir } from "node:os";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import z from "@deepseek-ai/schemastery";
import { createHmac, randomBytes, timingSafeEqual } from "node:crypto";
// src/link.ts
const LINK_RECORD_KEY = "dsh-trust-device/link";
const KEY_BYTES = 32;
const KEY_RE = /^[A-Za-z0-9_-]{43}$/;
const TOKEN_CONTEXT = "dsh-trust-device/link/v1";
const isLinkTokenShape = (value) => value !== null && KEY_RE.test(value);
function freshRecord() {
	return {
		kind: "grant",
		payload: {
			version: 1,
			key: randomBytes(KEY_BYTES).toString("base64url")
		}
	};
}
function keyOf(record) {
	if (record.kind !== "grant" || !record.payload || typeof record.payload !== "object") return null;
	const { version, key } = record.payload;
	if (version !== 1 || typeof key !== "string" || !KEY_RE.test(key)) return null;
	return Buffer.from(key, "base64url").length === KEY_BYTES ? key : null;
}
function tokenFor(key) {
	return createHmac("sha256", Buffer.from(key, "base64url")).update(TOKEN_CONTEXT).digest("base64url");
}
function same(a, b) {
	const left = Buffer.from(a);
	const right = Buffer.from(b);
	return left.length === right.length && timingSafeEqual(left, right);
}
var LinkStore = class {
	records;
	constructor(records) {
		this.records = records;
	}
	/** Return this host's stable public link token, creating its signing key once. */
	async token() {
		const record = await this.records.modifyRecord(LINK_RECORD_KEY, async (current) => current !== void 0 && keyOf(current) !== null ? void 0 : freshRecord());
		const key = record === void 0 ? null : keyOf(record);
		if (key === null) throw new Error("trust-device link record could not be initialized");
		return tokenFor(key);
	}
	/** True only for the token derived from the currently stored key. */
	async verify(token) {
		if (!isLinkTokenShape(token)) return false;
		const record = await this.records.readRecord(LINK_RECORD_KEY);
		const key = record === void 0 ? null : keyOf(record);
		return key !== null && same(tokenFor(key), token);
	}
	/** Replace the key: every previously issued link stops working immediately. */
	async rotate() {
		await this.records.modifyRecord(LINK_RECORD_KEY, async () => freshRecord());
	}
};
// src/pwa-page.ts
const PWA_HTML = `<!doctype html>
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
<\/script></body></html>`;
// src/index.ts
const diag = (...a) => {
	try {
		appendFileSync(process.env.DSH_TRUST_DEVICE_DIAG ?? join(homedir(), ".dsh/logs/trust-device.log"), (/* @__PURE__ */ new Date()).toISOString() + " " + a.map(String).join(" ") + "\n");
	} catch {}
};
const name = "dsh-trust-device";
const CLIENT_BUILD = (() => {
	try {
		const src = readFileSync(fileURLToPath(new URL("./client.js", import.meta.url)), "utf8");
		return /CLIENT_BUILD = "([^"]+)"/.exec(src)?.[1] ?? /CLIENT_BUILD = '([^']+)'/.exec(src)?.[1] ?? null;
	} catch {
		return null;
	}
})();
const VERSION = (() => {
	try {
		return createRequire(import.meta.url)("../package.json").version;
	} catch {
		return "dev";
	}
})();
const inject = [
	"connection",
	"webServer",
	"webApp",
	"credentials"
];
const TOKEN_RE = /^[A-Za-z0-9_-]{8,128}$/;
const MANIFEST_PATH = "/__trust/manifest.webmanifest";
const PWA_PATH = "/__trust/pwa";
const ENTER_PATH = "/__trust/enter";
const ROTATE_PATH = "/api/__trust/rotate";
/** Runtime schema: invalid config fails at load instead of silently falling back (config docs: "配置错误要响亮"). */
const Config = z.object({ renewAfterElapsedDays: z.number().min(.25).max(365).step(.25).default(1).description("Renew the session cookie once it is this many days old (of use).") });
function readSessionCookie(request, now = Date.now()) {
	const header = request.headers.get("cookie") ?? "";
	for (const part of header.split(";")) {
		const [cookieName, ...rest] = part.trim().split("=");
		if (!cookieName?.startsWith("dsh-auth-")) continue;
		const [version, body] = rest.join("=").split(".");
		if (!body) continue;
		try {
			const padded = body.replaceAll("-", "+").replaceAll("_", "/") + "=".repeat((4 - body.length % 4) % 4);
			const payload = JSON.parse(Buffer.from(padded, "base64").toString("utf8"));
			if (typeof payload.issuedAt === "number" && typeof payload.expiresAt === "number") return {
				version: Number((version ?? "v0").slice(1)),
				issuedAt: payload.issuedAt,
				expiresAt: payload.expiresAt,
				remainingDays: Math.max(0, (payload.expiresAt - now) / 864e5)
			};
		} catch {}
	}
	return null;
}
function tokenFrom(url) {
	const t = url.searchParams.get("token") ?? "";
	return TOKEN_RE.test(t) ? t : null;
}
function manifest(link) {
	return {
		id: "/",
		name: "DeepSeek Harness",
		short_name: "DSH",
		start_url: link ? PWA_PATH + "?link=" + encodeURIComponent(link) : PWA_PATH,
		scope: "/",
		display: "standalone",
		orientation: "any",
		background_color: "#121212",
		theme_color: "#121212"
	};
}
function apply(ctx, config = {}) {
	const renewAfterElapsedDays = Config(config).renewAfterElapsedDays ?? 1;
	diag("apply start");
	const advertised = () => {
		try {
			return ctx.webApp.getAdvertisedUrl();
		} catch {
			return ctx.webServer.getOrigin?.() ?? "";
		}
	};
	const signedEntry = () => {
		const entries = [];
		try {
			const base = advertised();
			new URL(base);
			ctx.emit(ctx.webServer, "webserver/entry-url", base, entries);
		} catch {
			return null;
		}
		for (const entry of entries) {
			if (typeof entry.url !== "string") continue;
			try {
				if (tokenFrom(new URL(entry.url)) !== null) return entry.url;
			} catch {}
		}
		return null;
	};
	const authenticated = () => {
		const legacy = ctx.connection.authenticatedUrl;
		if (typeof legacy === "function") return legacy(advertised());
		return signedEntry() ?? advertised();
	};
	const tokenOf = () => tokenFrom(new URL(authenticated()));
	const absolute = (pathAndQuery) => new URL(pathAndQuery, advertised()).href;
	const noStore = { "cache-control": "no-store" };
	const links = new LinkStore(ctx.credentials);
	const installUrl = (link) => absolute(PWA_PATH + "?link=" + encodeURIComponent(link));
	const statusRoute = {
		path: "/api/__trust/status",
		methods: ["GET"],
		requestBody: "buffered",
		fetch: async (request) => {
			diag("status", JSON.stringify({
				build: new URL(request.url).searchParams.get("build"),
				ua: (request.headers.get("user-agent") || "").slice(0, 110),
				mode: request.headers.get("sec-fetch-mode")
			}));
			const link = tokenOf() !== null ? await links.token() : null;
			return Response.json({
				advertisedUrl: advertised(),
				url: authenticated(),
				renewPath: "/api/__trust/renew",
				rotatePath: ROTATE_PATH,
				pwaUrl: absolute(PWA_PATH),
				installUrl: link ? installUrl(link) : null,
				session: readSessionCookie(request),
				version: VERSION,
				clientBuild: CLIENT_BUILD,
				renewAfterElapsedDays
			}, { headers: noStore });
		}
	};
	const renewRoute = {
		path: "/api/__trust/renew",
		methods: ["GET"],
		requestBody: "buffered",
		fetch: async () => new Response(null, {
			status: 302,
			headers: {
				location: authenticated(),
				...noStore
			}
		})
	};
	const rotateRoute = {
		path: ROTATE_PATH,
		methods: ["POST"],
		requestBody: "buffered",
		fetch: async () => {
			await links.rotate();
			const link = tokenOf() === null ? null : await links.token();
			return Response.json({ installUrl: link ? installUrl(link) : null }, { headers: noStore });
		}
	};
	ctx.effect(() => ctx.connection.fetch.register(statusRoute), "trust-device: status route");
	ctx.effect(() => ctx.connection.fetch.register(renewRoute), "trust-device: renew route");
	ctx.effect(() => ctx.connection.fetch.register(rotateRoute), "trust-device: rotate route");
	diag("fetch routes registered");
	const regPublic = (route, label) => {
		ctx.effect(() => ctx.webServer.register(route), label);
		diag(label + " registered");
	};
	regPublic({
		kind: "exact",
		path: ENTER_PATH,
		auth: "anonymous",
		handler: async (req, res) => {
			const link = new URL(req.url ?? "/", "http://dsh.internal").searchParams.get("link");
			if (!await links.verify(link)) {
				res.writeHead(401, {
					"content-type": "text/plain; charset=utf-8",
					...noStore,
					"referrer-policy": "no-referrer"
				});
				res.end("Invalid link");
				return;
			}
			const target = authenticated();
			if (tokenFrom(new URL(target)) === null) {
				res.writeHead(503, {
					"content-type": "text/plain; charset=utf-8",
					...noStore,
					"referrer-policy": "no-referrer"
				});
				res.end("DSH has no launch URL");
				return;
			}
			res.writeHead(302, {
				location: target,
				...noStore,
				"referrer-policy": "no-referrer"
			});
			res.end("");
		}
	}, "trust-device: link exchange");
	regPublic({
		kind: "exact",
		path: PWA_PATH,
		auth: "anonymous",
		handler: (_req, res) => {
			res.writeHead(200, {
				"content-type": "text/html; charset=utf-8",
				...noStore
			});
			res.end(PWA_HTML);
		}
	}, "trust-device: pwa page");
	regPublic({
		kind: "exact",
		path: MANIFEST_PATH,
		auth: "anonymous",
		handler: (req, res) => {
			const link = new URL(req.url ?? "/", "http://dsh.internal").searchParams.get("link");
			res.writeHead(200, {
				"content-type": "application/manifest+json; charset=utf-8",
				...noStore
			});
			res.end(JSON.stringify(manifest(isLinkTokenShape(link) ? link : null)));
		}
	}, "trust-device: manifest");
	diag("apply done");
}
export { Config, ENTER_PATH, MANIFEST_PATH, PWA_PATH, ROTATE_PATH, apply, inject, name, readSessionCookie };
