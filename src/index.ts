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
import z from '@deepseek-ai/schemastery'
import { PWA_HTML } from './pwa-page.ts'

// Opt-in diagnostics: DSH_TRUST_DEVICE_DIAG=/path/to/file
const diag = (...a: unknown[]) => {
  try {
    appendFileSync(
      process.env.DSH_TRUST_DEVICE_DIAG ?? join(homedir(), '.dsh/logs/trust-device.log'),
      new Date().toISOString() + ' ' + a.map(String).join(' ') + '\n',
    )
  } catch {
    /* ignore */
  }
}

export const name = 'dsh-trust-device'
// Build id baked into lib/client.js; a browser still running another build reloads once.
const CLIENT_BUILD: string | null = (() => {
  try {
    const src = readFileSync(fileURLToPath(new URL('./client.js', import.meta.url)), 'utf8')
    return /CLIENT_BUILD = "([^"]+)"/.exec(src)?.[1] ?? /CLIENT_BUILD = '([^']+)'/.exec(src)?.[1] ?? null
  } catch {
    return null
  }
})()
const VERSION: string = (() => {
  try {
    return createRequire(import.meta.url)('../package.json').version
  } catch {
    return 'dev'
  }
})()

export const inject = ['connection', 'webServer', 'webApp']

const TOKEN_RE = /^[A-Za-z0-9_-]{8,128}$/
export const MANIFEST_PATH = '/__trust/manifest.webmanifest'
export const PWA_PATH = '/__trust/pwa'

export interface Session {
  version: number
  issuedAt: number
  expiresAt: number
  remainingDays: number
}

/** Minimal structural types for the DSH plugin services this plugin uses. Kept local on
 * purpose: the package ships no dependency on harness packages, and these are the
 * only members we touch. */
export interface FetchRoute {
  path: string
  methods: string[]
  requestBody: 'buffered'
  fetch: (request: Request) => Promise<Response>
}
export interface ExactRoute {
  kind: 'exact'
  path: string
  /** DSH 0.3.0 admits an undeclared route as "required"; the install page and
   * manifest must stay reachable without a cookie. */
  auth?: 'anonymous' | 'required' | 'deny'
  handler: (
    req: { url?: string },
    res: { writeHead: (status: number, headers: Record<string, string>) => void; end: (body: string) => void },
  ) => void
}
export interface PluginConfig {
  renewAfterElapsedDays?: number
}
/** Runtime schema: invalid config fails at load instead of silently falling back (config docs: "配置错误要响亮"). */
export const Config: z<PluginConfig> = z.object({
  renewAfterElapsedDays: z
    .number()
    .min(0.25)
    .max(365)
    .step(0.25)
    .default(1)
    .description('Renew the session cookie once it is this many days old (of use).'),
})
export interface HostContext {
  connection: {
    /** DSH <=0.2.x exposed the signed URL here; 0.3.0 removed it and moved the
     * contribution to the webserver/entry-url event (see authenticated()). */
    authenticatedUrl?: (root: string) => string
    fetch: { register: (route: FetchRoute) => unknown }
  }
  webServer?: { getOrigin?: () => string; register: (route: ExactRoute) => unknown }
  webApp: { getAdvertisedUrl: () => string }
  /** Cordis emit with a dispatch subject: webserver/* events are addressed to
   * the WebServer instance, so collectors must pass it. */
  emit: (subject: unknown, event: string, ...args: unknown[]) => void
  effect: <T>(setup: () => T, label?: string) => T
}

// The browser cookie is "v<version>.<base64url(JSON)>.<hmac>" (dsh-client-connection).
// The request reaching an exact route was already verified by the connection, so
// decoding the JSON body here is display-only and needs no key.
export function readSessionCookie(
  request: { headers: { get(name: string): string | null } },
  now = Date.now(),
): Session | null {
  const header = request.headers.get('cookie') ?? ''
  for (const part of header.split(';')) {
    const [cookieName, ...rest] = part.trim().split('=')
    if (!cookieName?.startsWith('dsh-auth-')) continue
    const value = rest.join('=')
    const [version, body] = value.split('.')
    if (!body) continue
    try {
      const padded = body.replaceAll('-', '+').replaceAll('_', '/') + '='.repeat((4 - (body.length % 4)) % 4)
      const payload = JSON.parse(Buffer.from(padded, 'base64').toString('utf8')) as {
        issuedAt?: unknown
        expiresAt?: unknown
      }
      if (typeof payload.issuedAt === 'number' && typeof payload.expiresAt === 'number') {
        return {
          version: Number((version ?? 'v0').slice(1)),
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

function tokenFrom(url: URL): string | null {
  const t = url.searchParams.get('token') ?? ''
  return TOKEN_RE.test(t) ? t : null
}

function manifest(token: string | null) {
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
  }
}

export function apply(ctx: HostContext, config: PluginConfig = {}) {
  const renewAfterElapsedDays = Config(config).renewAfterElapsedDays ?? 1
  diag('apply start')
  const advertised = () => {
    try {
      return ctx.webApp.getAdvertisedUrl()
    } catch {
      return ctx.webServer?.getOrigin?.() ?? ''
    }
  }
  // The token is owned by the auth provider, never by this plugin: ask the
  // webserver/entry-url collectors and take the entry that carries a token.
  const signedEntry = () => {
    const entries: { url?: unknown }[] = []
    try {
      const base = advertised()
      new URL(base)
      if (ctx.webServer !== undefined) ctx.emit(ctx.webServer, 'webserver/entry-url', base, entries)
    } catch {
      return null
    }
    for (const entry of entries) {
      if (typeof entry.url !== 'string') continue
      try {
        if (tokenFrom(new URL(entry.url)) !== null) return entry.url
      } catch {
        /* a collector may contribute a relative or malformed URL */
      }
    }
    return null
  }
  const authenticated = () => {
    const legacy = ctx.connection.authenticatedUrl
    if (typeof legacy === 'function') return legacy(advertised())
    return signedEntry() ?? advertised()
  }
  const tokenOf = () => tokenFrom(new URL(authenticated()))
  const absolute = (pathAndQuery: string) => new URL(pathAndQuery, advertised()).href
  const noStore = { 'cache-control': 'no-store' }

  const statusRoute: FetchRoute = {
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
  const renewRoute: FetchRoute = {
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
    diag('fetch route registration failed: ' + ((e as Error)?.stack || e))
  }

  // Public, unauthenticated. No secret is served: the page only forwards a token
  // the caller already holds to DSH's own exchange route; the manifest echoes it
  // back into start_url for the device that is installing the app.
  const regPublic = (route: ExactRoute, label: string) => {
    try {
      ctx.effect(() => ctx.webServer?.register(route), label)
      diag(label + ' registered')
    } catch (e) {
      diag(label + ' failed: ' + ((e as Error)?.stack || e))
    }
  }
  regPublic(
    {
      kind: 'exact',
      path: PWA_PATH,
      auth: 'anonymous',
      handler: (_req, res) => {
        res.writeHead(200, { 'content-type': 'text/html; charset=utf-8', ...noStore })
        res.end(PWA_HTML)
      },
    },
    'trust-device: pwa page',
  )
  regPublic(
    {
      kind: 'exact',
      path: MANIFEST_PATH,
      auth: 'anonymous',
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
