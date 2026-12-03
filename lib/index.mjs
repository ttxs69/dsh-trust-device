// Host half of dsh-trust-device.
// Two exact Fetch routes on the connection's shared /api channel. The connection
// applies the Host/Origin fence and cookie authentication before dispatch and only
// admits owner Peers to exact routes, so these never answer an untrusted caller.
export const name = 'dsh-trust-device'

export const inject = ['connection', 'webApp']

export function apply(ctx) {
  const advertised = () => {
    try {
      return ctx.webApp.getAdvertisedUrl()
    } catch {
      return ctx.webServer?.getOrigin?.() ?? ''
    }
  }
  const authenticated = () => ctx.connection.authenticatedUrl(advertised())

  ctx.connection.fetch.register({
    path: '/api/__trust/status',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async () => Response.json({
      advertisedUrl: advertised(),
      url: authenticated(),
      renewPath: '/api/__trust/renew',
    }, { headers: { 'cache-control': 'no-store' } }),
  })

  ctx.connection.fetch.register({
    path: '/api/__trust/renew',
    methods: ['GET'],
    requestBody: 'buffered',
    fetch: async () => new Response(null, {
      status: 302,
      headers: { location: authenticated(), 'cache-control': 'no-store' },
    }),
  })
}
