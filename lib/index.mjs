// Host half of dsh-trust-device.
// Two exact Fetch routes on the connection's shared /api channel. The connection
// applies the Host/Origin fence and cookie authentication before dispatch and only
// admits owner Peers to exact routes, so these never answer an untrusted caller.
export const name = 'dsh-trust-device'

export const inject = ['connection', 'webApp']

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
      session: readSessionCookie(request),
    }, { headers: noStore }),
  })

  ctx.connection.fetch.register({
    path: '/api/__trust/renew',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async () => new Response(null, { status: 302, headers: { location: authenticated(), ...noStore } }),
  })
}

// host-reload probe 1796327944
