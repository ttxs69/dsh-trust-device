// Host half of dsh-trust-device.
//
// Owner-only Fetch routes on the connection's shared /api channel plus public
// routes outside /api: an install/login page for iOS home-screen web apps (whose
// cookie jar is isolated from Safari), its manifest, and the exchange endpoint
// for the persistent sign-in link. The link is derived from a signing key in
// DSH's durable credential store; exchanging it redirects to the host's current
// launch URL so DSH itself issues the persistent browser cookie.

import { appendFileSync, readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { homedir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import z from '@deepseek-ai/schemastery'
import { isLinkTokenShape, LinkStore, type RecordStore } from './link.ts'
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

export const inject = ['connection', 'webServer', 'webApp', 'credentials']

const TOKEN_RE = /^[A-Za-z0-9_-]{8,128}$/
export const MANIFEST_PATH = '/__trust/manifest.webmanifest'
export const PWA_PATH = '/__trust/pwa'
export const ENTER_PATH = '/__trust/enter'
export const ROTATE_PATH = '/api/__trust/rotate'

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
  ) => void | Promise<void>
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
  webServer: { getOrigin?: () => string; register: (route: ExactRoute) => unknown }
  webApp: { getAdvertisedUrl: () => string }
  /** DSH's durable credential records; this plugin owns only dsh-trust-device/link. */
  credentials: RecordStore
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

function manifest(link: string | null) {
  return {
    id: '/',
    name: 'DeepSeek Harness',
    short_name: 'DSH',
    start_url: link ? PWA_PATH + '?link=' + encodeURIComponent(link) : PWA_PATH,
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
      return ctx.webServer.getOrigin?.() ?? ''
    }
  }
  // The token is owned by the auth provider, never by this plugin: ask the
  // webserver/entry-url collectors and take the entry that carries a token.
  const signedEntry = () => {
    const entries: { url?: unknown }[] = []
    try {
      const base = advertised()
      new URL(base)
      ctx.emit(ctx.webServer, 'webserver/entry-url', base, entries)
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
  const links = new LinkStore(ctx.credentials)
  const installUrl = (link: string) => absolute(PWA_PATH + '?link=' + encodeURIComponent(link))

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
      const hasLaunchToken = tokenOf() !== null
      const link = hasLaunchToken ? await links.token() : null
      return Response.json(
        {
          advertisedUrl: advertised(),
          url: authenticated(),
          renewPath: '/api/__trust/renew',
          rotatePath: ROTATE_PATH,
          pwaUrl: absolute(PWA_PATH),
          installUrl: link ? installUrl(link) : null,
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
  const rotateRoute: FetchRoute = {
    path: ROTATE_PATH,
    methods: ['POST'],
    requestBody: 'buffered',
    fetch: async () => {
      await links.rotate()
      const link = tokenOf() === null ? null : await links.token()
      return Response.json({ installUrl: link ? installUrl(link) : null }, { headers: noStore })
    },
  }
  // Wire every registration through ctx.effect so removing the plugin disposes
  // its routes; otherwise a stale entry makes the next install fail with
  // "already registered" and the authenticated routes silently disappear.
  ctx.effect(() => ctx.connection.fetch.register(statusRoute), 'trust-device: status route')
  ctx.effect(() => ctx.connection.fetch.register(renewRoute), 'trust-device: renew route')
  ctx.effect(() => ctx.connection.fetch.register(rotateRoute), 'trust-device: rotate route')
  diag('fetch routes registered')

  // Public, unauthenticated. No secret is served: the page only forwards the
  // stable link the caller already holds; the manifest echoes its shape back
  // into start_url for the device that is installing the app.
  const regPublic = (route: ExactRoute, label: string) => {
    ctx.effect(() => ctx.webServer.register(route), label)
    diag(label + ' registered')
  }
  regPublic(
    {
      kind: 'exact',
      path: ENTER_PATH,
      auth: 'anonymous',
      handler: async (req, res) => {
        const link = new URL(req.url ?? '/', 'http://dsh.internal').searchParams.get('link')
        if (!(await links.verify(link))) {
          res.writeHead(401, {
            'content-type': 'text/plain; charset=utf-8',
            ...noStore,
            'referrer-policy': 'no-referrer',
          })
          res.end('Invalid link')
          return
        }
        const target = authenticated()
        if (tokenFrom(new URL(target)) === null) {
          res.writeHead(503, {
            'content-type': 'text/plain; charset=utf-8',
            ...noStore,
            'referrer-policy': 'no-referrer',
          })
          res.end('DSH has no launch URL')
          return
        }
        res.writeHead(302, { location: target, ...noStore, 'referrer-policy': 'no-referrer' })
        res.end('')
      },
    },
    'trust-device: link exchange',
  )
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
        const link = new URL(req.url ?? '/', 'http://dsh.internal').searchParams.get('link')
        res.writeHead(200, { 'content-type': 'application/manifest+json; charset=utf-8', ...noStore })
        res.end(JSON.stringify(manifest(isLinkTokenShape(link) ? link : null)))
      },
    },
    'trust-device: manifest',
  )
  diag('apply done')
}
