const must = <T>(v: T | undefined): T => {
  if (v === undefined) throw new Error('missing value in test')
  return v
}

// Host half: route registration, the status payload, and the public PWA pair,
// exercised against a fake DSH context so no live host is needed.
import assert from 'node:assert/strict'
import { test } from 'node:test'
import { apply, type ExactRoute, type FetchRoute, type HostContext, readSessionCookie } from '../src/index.ts'

// Two host generations: 0.3.0 dropped `connection.authenticatedUrl` and only
// contributes the signed URL through the `webserver/entry-url` emit; 0.2.x still
// has the method and no collector. Both must produce the token-bearing link.
function fakeCtx(token = 'tok_abcdefghijklmnopqrstuvwxyz0123', host: '0.2' | '0.3' = '0.3') {
  const fetchRoutes = new Map<string, FetchRoute>()
  const exactRoutes = new Map<string, ExactRoute>()
  const ctx: HostContext = {
    connection: {
      ...(host === '0.2' ? { authenticatedUrl: (root: string) => root + '?token=' + token } : {}),
      fetch: { register: r => void fetchRoutes.set(r.path, r) },
    },
    webServer: { getOrigin: () => 'http://127.0.0.1:3080', register: r => void exactRoutes.set(r.path, r) },
    webApp: { getAdvertisedUrl: () => 'https://mac.example.ts.net/' },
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
const serve = (route: ExactRoute, url: string) => {
  let status = 0
  let body = ''
  route.handler(
    { url },
    {
      writeHead: s => {
        status = s
      },
      end: b => {
        body = b
      },
    },
  )
  return { status, body }
}

test('registers two authenticated fetch routes and two public exact routes', () => {
  const { fetchRoutes, exactRoutes } = fakeCtx()
  assert.deepEqual([...fetchRoutes.keys()], ['/api/__trust/status', '/api/__trust/renew'])
  assert.deepEqual([...exactRoutes.keys()], ['/__trust/pwa', '/__trust/manifest.webmanifest'])
  // 0.3.0 admits an undeclared route as "required"; the install page and the
  // manifest are fetched by a phone that has no cookie yet.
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

test('status carries the token-bearing install URL and the session decoded from the cookie', async () => {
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
  assert.equal(j.installUrl, 'https://mac.example.ts.net/__trust/pwa?token=tok_abcdefghijklmnopqrstuvwxyz0123')
  assert.equal(j.advertisedUrl, 'https://mac.example.ts.net/')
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
  assert.equal(res.headers.get('location'), 'https://mac.example.ts.net/?token=tok_abcdefghijklmnopqrstuvwxyz0123')
  assert.equal(res.headers.get('cache-control'), 'no-store')
})

test('a host without entry-url collectors still signs the link through the legacy method', async () => {
  const { fetchRoutes } = fakeCtx('tok_abcdefghijklmnopqrstuvwxyz0123', '0.2')
  const res = await must(fetchRoutes.get('/api/__trust/status')).fetch(
    new Request('https://mac.example.ts.net/api/__trust/status'),
  )
  const j = (await res.json()) as Record<string, unknown>
  assert.equal(j.installUrl, 'https://mac.example.ts.net/__trust/pwa?token=tok_abcdefghijklmnopqrstuvwxyz0123')
})

test('status falls back to the advertised URL when no collector contributes a token', async () => {
  const { ctx, fetchRoutes } = fakeCtx()
  ctx.emit = (_subject, event, ...args) => {
    if (event === 'webserver/entry-url')
      (args[1] as unknown[]).push({ label: 'unsigned', url: 'https://mac.example.ts.net/' })
  }
  const res = await must(fetchRoutes.get('/api/__trust/status')).fetch(
    new Request('https://mac.example.ts.net/api/__trust/status'),
  )
  const j = (await res.json()) as Record<string, unknown>
  assert.equal(j.installUrl, null)
  assert.equal(j.url, 'https://mac.example.ts.net/')
})

test('the public PWA page serves no token; the manifest echoes one only when well-formed', () => {
  const { exactRoutes } = fakeCtx()
  const page = serve(must(exactRoutes.get('/__trust/pwa')), '/__trust/pwa')
  assert.equal(page.status, 200)
  assert.ok(!page.body.includes('tok_abc'), 'page HTML never embeds the launch token')
  const ok = JSON.parse(
    serve(
      must(exactRoutes.get('/__trust/manifest.webmanifest')),
      '/__trust/manifest.webmanifest?token=tok_abcdefghijklmnopqrstuvwxyz0123',
    ).body,
  )
  assert.equal(ok.start_url, '/__trust/pwa?token=tok_abcdefghijklmnopqrstuvwxyz0123')
  const bad = JSON.parse(
    serve(must(exactRoutes.get('/__trust/manifest.webmanifest')), '/__trust/manifest.webmanifest?token=short').body,
  )
  assert.equal(bad.start_url, '/__trust/pwa')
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
