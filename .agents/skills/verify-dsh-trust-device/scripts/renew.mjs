// Drives the "Sliding renewal" feature (features/renewal.md) against the user's running DSH web.
// Read-only apart from GET /api/__trust/renew inside a fresh headless context. Never touches dsh web.
// Usage: node .agents/skills/verify-dsh-trust-device/scripts/renew.mjs
// Env:   DSH_HOST, DSH_COOKIE_JAR (curl jar with a dsh-auth-* line), DSH_PLAYWRIGHT (package.json to resolve playwright from)
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const HOST = process.env.DSH_HOST ?? 'https://saraceds-macbook-pro.tail3aa741.ts.net'
const jar = readFileSync(process.env.DSH_COOKIE_JAR ?? '/tmp/dsh-cookie7.txt', 'utf8')
const line = jar.split('\n').find(l => l.includes('dsh-auth-'))
if (!line) throw new Error('cookie jar has no dsh-auth- line')
const [name, value] = line.split('\t').slice(5)
const domain = new URL(HOST).hostname
const { chromium } = createRequire(process.env.DSH_PLAYWRIGHT ?? '/Users/sarace/jobsync/package.json')('playwright')

const redact = s => String(s).replace(/(dsh-auth-[^=;]+)=([^;]+)/g, '$1=<redacted>')
const out = []
const say = s => {
  console.log(s)
  out.push(s)
}

const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--no-proxy-server'] })
try {
  const ctx = await browser.newContext()
  await ctx.addCookies([{ name, value, domain, path: '/', httpOnly: true, sameSite: 'Strict' }])

  const status = await (await ctx.request.get(HOST + '/api/__trust/status')).json()
  say(
    'R0 status: version=' +
      status.version +
      ' renewAfterElapsedDays=' +
      status.renewAfterElapsedDays +
      ' session=' +
      JSON.stringify(status.session),
  )

  const res = await ctx.request.get(HOST + '/api/__trust/renew', { maxRedirects: 0 })
  const headers = await res.headersArray()
  const setCookie = headers.filter(h => h.name.toLowerCase() === 'set-cookie').map(h => h.value)
  const location = res.headers()['location'] ?? ''
  say(
    'R1 renew: status=' +
      res.status() +
      ' location-host=' +
      new URL(location, HOST).hostname +
      ' set-cookie=' +
      (setCookie.length ? redact(setCookie.join(' | ')) : 'NONE'),
  )
  if (res.status() !== 302) throw new Error('renew did not answer 302')
  // The plugin only redirects; DSH's index exchange on the target re-issues the cookie. Follow it.
  const before = status.session?.expiresAt ?? 0
  const followed = await ctx.request.get(HOST + '/api/__trust/renew')
  const setCookie2 = (await followed.headersArray())
    .filter(h => h.name.toLowerCase() === 'set-cookie')
    .map(h => h.value)
  say(
    'R1b followed: status=' +
      followed.status() +
      ' set-cookie=' +
      (setCookie2.length ? redact(setCookie2.join(' | ')).slice(0, 120) : 'NONE'),
  )
  const after = (await (await ctx.request.get(HOST + '/api/__trust/status')).json()).session?.expiresAt ?? 0
  say(
    'R1c session expiresAt ' +
      new Date(before).toISOString() +
      ' -> ' +
      new Date(after).toISOString() +
      ' extended=' +
      (after > before),
  )
  if (!(after > before)) throw new Error('session not extended after renew')

  const page = await ctx.newPage()
  await page.setViewportSize({ width: 1024, height: 800 })
  await page.goto(HOST + '/')
  await page.waitForSelector('button[title="远程访问"], button[title="Remote access"]', {
    state: 'attached',
    timeout: 20000,
  })
  await page.click('button[title="远程访问"], button[title="Remote access"]')
  await page.waitForSelector('[role=dialog] canvas', { timeout: 15000 })
  await page
    .locator('[role=dialog]')
    .getByText(/^(更多|More)$/)
    .click()
  const more = (await page.textContent('[role=dialog]')).replace(/\s+/g, ' ')
  const days = more.match(/剩余 \d+ 天|\d+ more days/)
  say('R2 更多 shows remaining days: ' + (days ? days[0] : 'NOT FOUND — ' + more.slice(0, 200)))
  if (!days) throw new Error('remaining days not shown under 更多')

  // R3: the 立即续期 button itself. It calls renewNow(), then refetches status and leaves the
  // renewing state (src/client.ts:201-211). The panel's status refetch is the "renew finished"
  // signal (the mount fetch is long done by now); the proof is the strictly later expiresAt.
  const renewBtn = page.locator('[role=dialog]').getByRole('button', { name: /^(立即续期|Renew now)$/ })
  const beforeBtn = (await (await ctx.request.get(HOST + '/api/__trust/status')).json()).session?.expiresAt ?? 0
  const refetch = page.waitForResponse(
    r => new URL(r.url()).pathname === '/api/__trust/status' && r.url().includes('build='),
    { timeout: 15000 },
  )
  await renewBtn.click()
  const afterBtn = (await (await refetch).json()).session?.expiresAt ?? 0
  await renewBtn.waitFor({ state: 'visible', timeout: 15000 })
  say(
    'R3 立即续期 clicked: session expiresAt ' +
      new Date(beforeBtn).toISOString() +
      ' -> ' +
      new Date(afterBtn).toISOString() +
      ' extended=' +
      (afterBtn > beforeBtn),
  )
  if (!(afterBtn > beforeBtn)) throw new Error('session not extended after clicking 立即续期')

  // --- S: silent renewal trigger. The threshold is fractional days (Config: 0.25–365, default 1), so
  // instead of waiting we make the page believe the cookie has a chosen age: rewrite session.issuedAt
  // in the status response only (page-side; the host never sees it). elapsedDays() on the page reads
  // (now - issuedAt) / 1 day, so `days` is the age the page computes.
  const threshold = Number(status.renewAfterElapsedDays) > 0 ? Number(status.renewAfterElapsedDays) : 1
  const agedDays = threshold + 1
  const ctxS = await browser.newContext({ viewport: { width: 1024, height: 800 } })
  await ctxS.addCookies([{ name, value, domain, path: '/', httpOnly: true, sameSite: 'Strict' }])
  const pageS = await ctxS.newPage()
  const renewCalls = []
  pageS.on('request', r => {
    if (new URL(r.url()).pathname === '/api/__trust/renew') renewCalls.push(r.url().includes('build='))
  })
  const shift = { days: 0 }
  await ctxS.route(/\/api\/__trust\/status/, async route => {
    const res = await route.fetch()
    const json = await res.json()
    if (json.session) json.session.issuedAt = Date.now() - shift.days * 86_400_000
    await route.fulfill({ response: res, json })
  })
  await pageS.goto(HOST + '/')
  await pageS.waitForSelector('button[title="远程访问"], button[title="Remote access"]', {
    state: 'attached',
    timeout: 20000,
  })
  await pageS.waitForTimeout(1500)
  say('S1 cookie reported 0 days old (status rewritten in-page only): silent renew calls=' + renewCalls.length)
  if (renewCalls.length !== 0) throw new Error('expected no silent renew call with a fresh session')
  renewCalls.length = 0
  shift.days = agedDays
  await pageS.reload()
  await pageS.waitForSelector('button[title="远程访问"], button[title="Remote access"]', {
    state: 'attached',
    timeout: 20000,
  })
  await pageS.waitForTimeout(1500)
  say(
    'S2 cookie reported ' +
      agedDays +
      ' days old, threshold ' +
      threshold +
      ' (status rewritten in-page only): silent renew calls=' +
      renewCalls.length,
  )
  if (renewCalls.length !== 1) throw new Error('expected exactly one silent renew call with an aged session')
  say('silent renewal OK')
  say('renewal OK')
} finally {
  await browser.close()
  const { writeFileSync } = await import('node:fs')
  writeFileSync('/tmp/pw-renew.log', out.join('\n'))
}
