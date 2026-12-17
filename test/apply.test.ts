const must = <T>(v: T | undefined): T => {
  if (v === undefined) throw new Error('missing value in test')
  return v
}

// Host half: route registration, the status payload, the persistent link
// exchange, and the public PWA pair, exercised against a fake DSH context.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import {
  apply,
  ENTER_PATH,
  type ExactRoute,
  type FetchRoute,
  type HostContext,
  MANIFEST_PATH,
  PWA_PATH,
  ROTATE_PATH,
  readSessionCookie,
} from '../src/index.ts'
import { LINK_RECORD_KEY, LINK_TOKEN_RE, type RecordStore } from '../src/link.ts'
import { memoryCredentials } from './memory-credentials.ts'

const HOST_TOKEN = 'tok_abcdefghijklmnopqrstuvwxyz0123'
const NEXT_TOKEN = 'tok_next_abcdefghijklmnopqrstuvwxyz'

// Two host generations: 0.3.0 dropped `connection.authenticatedUrl` and only
// contributes the signed URL through the `webserver/entry-url` emit; 0.2.x still
// has the method and no collector. Both must produce the token-bearing link.
function fakeCtx(
  token = HOST_TOKEN,
  host: '0.2' | '0.3' = '0.3',
  credentials: RecordStore = memoryCredentials().store,
) {
  const fetchRoutes = new Map<string, FetchRoute>()
  const exactRoutes = new Map<string, ExactRoute>()
  const ctx: HostContext = {
    connection: {
      ...(host === '0.2' ? { authenticatedUrl: (root: string) => root + '?token=' + token } : {}),
      fetch: { register: r => void fetchRoutes.set(r.path, r) },
    },
    webServer: { getOrigin: () => 'http://127.0.0.1:3080', register: r => void exactRoutes.set(r.path, r) },
    webApp: { getAdvertisedUrl: () => 'https://mac.example.ts.net/' },
    credentials,
    emit: (_subject, event, ...args) => {
      if (event !== 'webserver/entry-url' || host === '0.2') return
      const [base, entries] = args as [string, { label: string; url: string; open: boolean }[]]
      entries.push({ label: 'dsh web', url: base + '?token=' + token, open: true })
    },
    effect: setup => setup(),
  }
  apply(ctx)
  return { ctx, fetchRoutes, exactRoutes }
}

const serve = async (route: ExactRoute, url: string) => {
  let status = 0
  let body = ''
  let headers: Record<string, string> = {}
  await route.handler(
    { url },
    {
      writeHead: (s, h) => {
        status = s
        headers = h
      },
      end: b => {
        body = b
      },
    },
  )
  return { status, body, headers }
}

const statusOf = async (fetchRoutes: Map<string, FetchRoute>) => {
  const res = await must(fetchRoutes.get('/api/__trust/status')).fetch(
    new Request('https://mac.example.ts.net/api/__trust/status'),
  )
  assert.equal(res.status, 200)
  return (await res.json()) as Record<string, unknown>
}
const linkOf = (status: Record<string, unknown>) => new URL(String(status.installUrl)).searchParams.get('link') ?? ''

test('registers three authenticated fetch routes and three public exact routes', () => {
  const { fetchRoutes, exactRoutes } = fakeCtx()
  assert.deepEqual([...fetchRoutes.keys()], ['/api/__trust/status', '/api/__trust/renew', ROTATE_PATH])
  assert.deepEqual([...exactRoutes.keys()], [ENTER_PATH, PWA_PATH, MANIFEST_PATH])
  // 0.3.0 admits an undeclared route as "required"; the install page, exchange,
  // and manifest are fetched by a phone that has no cookie yet.
  for (const route of exactRoutes.values()) assert.equal(route.auth, 'anonymous')
})

test('route registration errors fail apply instead of silently dropping routes', () => {
  const first = fakeCtx()
  first.ctx.connection.fetch.register = () => {
    throw new Error('duplicate fetch route')
  }
  assert.throws(() => apply(first.ctx), /duplicate fetch route/)

  const second = fakeCtx()
  second.ctx.webServer.register = () => {
    throw new Error('duplicate public route')
  }
  assert.throws(() => apply(second.ctx), /duplicate public route/)
})

test('status returns a stable link URL and the session decoded from the cookie', async () => {
  const { fetchRoutes } = fakeCtx()
  const issuedAt = Date.now() - 86_400_000,
    expiresAt = issuedAt + 90 * 86_400_000
  const b64 = Buffer.from(JSON.stringify({ issuedAt, expiresAt })).toString('base64url')
  const res = await must(fetchRoutes.get('/api/__trust/status')).fetch(
    new Request('https://mac.example.ts.net/api/__trust/status', {
      headers: { cookie: 'dsh-auth-x=v1.' + b64 + '.sig' },
    }),
  )
  assert.equal(res.status, 200)
  const j = (await res.json()) as Record<string, unknown>
  const link = linkOf(j)
  assert.match(link, LINK_TOKEN_RE)
  assert.notEqual(link, HOST_TOKEN, 'the install link must not contain the host launch token')
  assert.equal(j.installUrl, 'https://mac.example.ts.net/__trust/pwa?link=' + link)
  assert.equal(j.advertisedUrl, 'https://mac.example.ts.net/')
  assert.equal(j.rotatePath, ROTATE_PATH)
  assert.equal((j.session as { remainingDays: number }).remainingDays.toFixed(0), '89')
  assert.equal(j.renewAfterElapsedDays, 1)
})

test('config schema: defaults to 1 and rejects values outside 0.25..365', async () => {
  const { Config } = await import('../src/index.ts')
  assert.equal(Config({}).renewAfterElapsedDays, 1)
  assert.equal(Config({ renewAfterElapsedDays: 2 }).renewAfterElapsedDays, 2)
  assert.throws(() => Config({ renewAfterElapsedDays: 0 }), /renewAfterElapsedDays/)
  assert.throws(() => Config({ renewAfterElapsedDays: 'daily' } as never), /renewAfterElapsedDays/)
})

test('renew redirects to the authenticated URL', async () => {
  const { fetchRoutes } = fakeCtx()
  const route = must(fetchRoutes.get('/api/__trust/renew'))
  const res = await route.fetch(new Request('https://mac.example.ts.net/api/__trust/renew'))
  assert.equal(res.status, 302)
  assert.equal(res.headers.get('location'), 'https://mac.example.ts.net/?token=' + HOST_TOKEN)
  assert.equal(res.headers.get('cache-control'), 'no-store')
})

test('a host without entry-url collectors still signs the link through the legacy method', async () => {
  const { fetchRoutes } = fakeCtx(HOST_TOKEN, '0.2')
  const status = await statusOf(fetchRoutes)
  assert.equal(status.installUrl, 'https://mac.example.ts.net/__trust/pwa?link=' + linkOf(status))
})

test('status omits installUrl when no collector contributes a token', async () => {
  const credentials = memoryCredentials()
  const { ctx, fetchRoutes } = fakeCtx(HOST_TOKEN, '0.3', credentials.store)
  ctx.emit = (_subject, event, ...args) => {
    if (event === 'webserver/entry-url')
      (args[1] as unknown[]).push({ label: 'unsigned', url: 'https://mac.example.ts.net/' })
  }
  const j = await statusOf(fetchRoutes)
  assert.equal(j.installUrl, null)
  assert.equal(j.url, 'https://mac.example.ts.net/')
  assert.equal(credentials.records.size, 0, 'no signing key is created when DSH cannot sign anyone in')
})

test('the same link survives a host restart and exchanges for the new launch token', async () => {
  const credentials = memoryCredentials()
  const before = fakeCtx(HOST_TOKEN, '0.3', credentials.store)
  const link = linkOf(await statusOf(before.fetchRoutes))

  // A new apply with the same credential store models a new dsh web process:
  // the old launch token is gone and the host signs URLs with a different one.
  const after = fakeCtx(NEXT_TOKEN, '0.3', credentials.store)
  assert.equal(linkOf(await statusOf(after.fetchRoutes)), link)
  const stale = await serve(must(after.exactRoutes.get(ENTER_PATH)), ENTER_PATH + '?link=' + HOST_TOKEN)
  assert.equal(stale.status, 401)

  const exchanged = await serve(must(after.exactRoutes.get(ENTER_PATH)), ENTER_PATH + '?link=' + link)
  assert.equal(exchanged.status, 302)
  assert.equal(exchanged.headers.location, 'https://mac.example.ts.net/?token=' + NEXT_TOKEN)
  assert.equal(exchanged.headers['cache-control'], 'no-store')
  assert.equal(exchanged.headers['referrer-policy'], 'no-referrer')
})

test('link exchange rejects missing, malformed, and unknown tokens', async () => {
  const { exactRoutes } = fakeCtx()
  const route = must(exactRoutes.get(ENTER_PATH))
  for (const url of [ENTER_PATH, ENTER_PATH + '?link=short', ENTER_PATH + '?link=' + 'A'.repeat(43)]) {
    const r = await serve(route, url)
    assert.equal(r.status, 401)
    assert.equal(r.headers.location, undefined)
  }
})

test('rotate replaces the link, invalidates the old one, and leaves signed-in sessions alone', async () => {
  const credentials = memoryCredentials()
  const host = fakeCtx(HOST_TOKEN, '0.3', credentials.store)
  const oldLink = linkOf(await statusOf(host.fetchRoutes))
  const rotated = await must(host.fetchRoutes.get(ROTATE_PATH)).fetch(
    new Request('https://mac.example.ts.net' + ROTATE_PATH, { method: 'POST' }),
  )
  assert.equal(rotated.status, 200)
  assert.equal(rotated.headers.get('cache-control'), 'no-store')
  const newLink = new URL(String(((await rotated.json()) as Record<string, unknown>).installUrl)).searchParams.get(
    'link',
  )
  assert.ok(newLink)
  assert.notEqual(newLink, oldLink)
  assert.equal(linkOf(await statusOf(host.fetchRoutes)), newLink)

  const route = must(host.exactRoutes.get(ENTER_PATH))
  assert.equal((await serve(route, ENTER_PATH + '?link=' + oldLink)).status, 401)
  assert.equal((await serve(route, ENTER_PATH + '?link=' + newLink)).status, 302)
  // Rotation changes only this plugin's link. The DSH cookie, and the path that
  // renews it, are untouched.
  const renewed = await must(host.fetchRoutes.get('/api/__trust/renew')).fetch(
    new Request('https://mac.example.ts.net/api/__trust/renew'),
  )
  assert.equal(renewed.headers.get('location'), 'https://mac.example.ts.net/?token=' + HOST_TOKEN)
})

test('the public PWA page embeds no secret; the manifest echoes a link only when well-formed', async () => {
  const { fetchRoutes, exactRoutes } = fakeCtx()
  const link = linkOf(await statusOf(fetchRoutes))
  const page = await serve(must(exactRoutes.get(PWA_PATH)), PWA_PATH)
  assert.equal(page.status, 200)
  assert.ok(!page.body.includes(link), 'page HTML never embeds the link')
  assert.ok(!page.body.includes(HOST_TOKEN), 'page HTML never embeds the launch token')
  const manifestUrl = MANIFEST_PATH + '?link=' + link
  const ok = JSON.parse((await serve(must(exactRoutes.get(MANIFEST_PATH)), manifestUrl)).body) as Record<
    string,
    unknown
  >
  assert.equal(ok.start_url, PWA_PATH + '?link=' + link)
  const rejected = ['short', HOST_TOKEN, 'A'.repeat(42), 'A'.repeat(44), 'A'.repeat(42) + '=']
  for (const bad of rejected) {
    const parsed = JSON.parse(
      (await serve(must(exactRoutes.get(MANIFEST_PATH)), MANIFEST_PATH + '?link=' + bad)).body,
    ) as Record<string, unknown>
    assert.equal(parsed.start_url, PWA_PATH, 'manifest echoes only a link-shaped value')
  }
})

test('the signing key is a versioned grant record, never the public link', async () => {
  const credentials = memoryCredentials()
  const { fetchRoutes } = fakeCtx(HOST_TOKEN, '0.3', credentials.store)
  const link = linkOf(await statusOf(fetchRoutes))
  const record = credentials.records.get(LINK_RECORD_KEY)
  assert.equal(record?.kind, 'grant')
  const payload = record?.payload as { version?: number; key?: string }
  assert.equal(payload.version, 1)
  assert.match(String(payload.key), LINK_TOKEN_RE)
  assert.notEqual(payload.key, link)
})

test('readSessionCookie tolerates malformed cookies and honours the clock', () => {
  const req = (cookie: string) => ({ headers: { get: () => cookie } })
  const b64 = (o: unknown) => Buffer.from(JSON.stringify(o)).toString('base64url')
  assert.equal(readSessionCookie(req('other=1')), null)
  assert.equal(readSessionCookie(req('dsh-auth-a=v1.not-base64!.x')), null)
  const t0 = 1_700_000_000_000
  const s = readSessionCookie(
    req('dsh-auth-a=v1.' + b64({ issuedAt: t0, expiresAt: t0 + 2 * 86_400_000 }) + '.sig'),
    t0 + 86_400_000,
  )
  assert.equal(s?.version, 1)
  assert.equal(s?.remainingDays, 1)
})
