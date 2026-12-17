// Headless end-to-end check against a live dsh web behind tailscale serve.
// Needs: a valid browser cookie in a curl jar (DSH_COOKIE_JAR), the playwright
// package resolvable from DSH_PLAYWRIGHT (default: any node_modules on disk),
// and Google Chrome installed. Usage: node test/e2e.mjs

import { writeFileSync } from 'node:fs'
import { createRequire } from 'node:module'

const require = createRequire(process.env.DSH_PLAYWRIGHT ?? '/Users/sarace/jobsync/package.json')
const { chromium, devices } = require('playwright')

// Defaults to the tailscale entry the phone uses; point it at any running host
// (for example a scratch profile on another port) to check a new DSH version.
const HOST = process.env.DSH_E2E_HOST ?? 'https://saraceds-macbook-pro.tail3aa741.ts.net'
const HOST_DOMAIN = new URL(HOST).hostname
// Current launch token lives only in the user's terminal; reuse the valid browser cookie
// from earlier exchanges to read the install URL (same authority).
const cookieLine = (await import('node:fs'))
  .readFileSync(process.env.DSH_COOKIE_JAR ?? '/tmp/dsh-cookie7.txt', 'utf8')
  .split('\n')
  .find(l => l.includes('dsh-auth-'))
const [name, value] = cookieLine.split('\t').slice(5)
const log = []
const say = s => {
  console.log(s)
  log.push(s)
}

const browser = await chromium.launch({ headless: true, channel: 'chrome', args: ['--no-proxy-server'] })

// --- Context A: fresh "iPhone" jar, walks the scan-to-install flow ---
const iphone = devices['iPhone 14 Pro']
const ctxA = await browser.newContext({ ...iphone, viewport: { width: 390, height: 844 } })
const pageA = await ctxA.newPage()
const statusRes = await ctxA.request.get(HOST + '/api/__trust/status', { headers: { cookie: name + '=' + value } })
const status = await statusRes.json()
const stableLink = status.installUrl ? new URL(status.installUrl).searchParams.get('link') : null
if (!stableLink) throw new Error('status.installUrl carries no persistent link')
say('host version=' + status.version + ' clientBuild=' + status.clientBuild)
await ctxA.clearCookies()
say('A1 fresh jar GET / -> ' + (await pageA.goto(HOST + '/')).status() + ' (expect 401)')
await pageA.goto(status.installUrl)
await pageA.getByText(/这台设备已登录|This device is signed in/).waitFor({ timeout: 15000 })
const manifestHref = await pageA.getAttribute('link[rel=manifest]', 'href')
say('A2 install page shows 已登录; manifest href has link: ' + /[?&]link=/.test(manifestHref || ''))
const manifest = await (await ctxA.request.get(HOST + manifestHref)).json()
const manifestLink = manifest.start_url ? new URL(manifest.start_url, HOST).searchParams.get('link') : null
say(
  'A3 manifest start_url carries the same link: ' +
    (manifestLink === stableLink) +
    ' | display=' +
    manifest.display +
    ' scope=' +
    manifest.scope,
)
if (!manifestLink || manifestLink !== stableLink) throw new Error('manifest start_url lost the stable link')
await pageA.screenshot({ path: '/tmp/pw-A-install.png' })
await pageA.getByText(/先在 Safari 里用一下|Use it in Safari for now/).click()
await pageA.waitForSelector('button[title="远程访问"], button[title="Remote access"]', {
  timeout: 20000,
  state: 'attached',
})
say(
  'A4 GUI loaded in the fresh jar; sidebar button present (visible on phone width: ' +
    (await pageA.isVisible('button[title="远程访问"], button[title="Remote access"]')) +
    ' — lives inside the collapsed sidebar drawer)',
)
// A profile that has never been opened stacks onboarding modals ("Preview Notice",
// then "Get started") whose masks swallow every later click. They show up a few
// seconds after the GUI loads, so wait for the first one instead of clicking blind;
// a profile in use has dismissed them long ago and this returns 'none'.
const dismissGates = async () => {
  const seen = []
  for (let attempt = 0; attempt < 20; attempt += 1) {
    const visible = await pageA
      .locator('[role=dialog]')
      .first()
      .waitFor({ state: 'visible', timeout: attempt === 0 ? 5000 : 2500 })
      .then(() => true)
      .catch(() => false)
    if (!visible) break
    const dialogs = pageA.locator('[role=dialog]')
    const notice = dialogs.filter({ hasText: /Preview Notice|预览通知/ })
    if ((await notice.count()) > 0) {
      await notice.getByRole('button').first().click()
      seen.push('notice')
    } else {
      const close = dialogs.last().locator('button[aria-label="Close"]')
      if ((await close.count()) === 0) break
      await close.first().click()
      seen.push('close')
    }
    await dialogs
      .first()
      .waitFor({ state: 'hidden', timeout: 5000 })
      .catch(() => {})
  }
  return seen.join(',') || 'none'
}
await pageA.setViewportSize({ width: 1024, height: 800 })
say('A4b onboarding modals dismissed: ' + (await dismissGates()))
await pageA.click('button[title="远程访问"], button[title="Remote access"]')
await pageA.waitForSelector('[role=dialog] canvas', { timeout: 15000 })
const dialogText = (await pageA.textContent('[role=dialog]')).replace(/\s+/g, ' ')
const lum = c => {
  const m = c.match(/\d+/g).map(Number)
  const f = v => {
    v /= 255
    return v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4
  }
  return 0.2126 * f(m[0]) + 0.7152 * f(m[1]) + 0.0722 * f(m[2])
}
const colors = await pageA.$eval('[role=dialog]', el => {
  const cs = getComputedStyle(el)
  return { bg: cs.backgroundColor, fg: cs.color }
})
const contrast = (Math.max(lum(colors.bg), lum(colors.fg)) + 0.05) / (Math.min(lum(colors.bg), lum(colors.fg)) + 0.05)
say('A5b panel contrast ' + contrast.toFixed(1) + ':1 (' + colors.bg + ' on ' + colors.fg + ')')
if (contrast < 4.5) throw new Error('panel text contrast below 4.5:1')
say('A5 panel text: ' + dialogText.slice(0, 120))
const canvas = await pageA.$eval('[role=dialog] canvas', c => ({
  w: c.width,
  h: c.height,
  ink: c
    .getContext('2d')
    .getImageData(0, 0, c.width, c.height)
    .data.some((v, i) => i % 4 === 0 && v < 128),
}))
say('A6 QR canvas: ' + JSON.stringify(canvas))
await pageA
  .locator('[role=dialog]')
  .getByText(/^(更多|More)$/)
  .click()
const moreText = (await pageA.textContent('[role=dialog]')).replace(/\s+/g, ' ')
say(
  'A7 更多 contains version marker: ' +
    /dsh-trust-device v\d+\.\d+\.\d+/.test(moreText) +
    ' | ' +
    (moreText.match(/dsh-trust-device v[\d.]+/) || [''])[0],
)
await pageA.screenshot({ path: '/tmp/pw-A-panel.png' })

// --- Context B: stale bundle self-heal (simulate by loading a page, then check what the host advertises) ---
const ctxB = await browser.newContext({ ...iphone })
await ctxB.addCookies([{ name, value, domain: HOST_DOMAIN, path: '/', httpOnly: true, sameSite: 'Strict' }])
const pageB = await ctxB.newPage()
const builds = []
pageB.on('request', req => {
  const u = req.url()
  if (u.includes('/api/__trust/status')) builds.push(new URL(u).searchParams.get('build'))
})
await pageB.goto(HOST + '/')
await pageB.waitForSelector('button[title="远程访问"], button[title="Remote access"]', {
  timeout: 20000,
  state: 'attached',
})
say('B1 page loaded with existing cookie; status calls carried build: ' + JSON.stringify(builds))
say('B2 host expects ' + status.clientBuild + ' -> page is current: ' + builds.includes(status.clientBuild))
await browser.close()
writeFileSync('/tmp/pw-verify.log', log.join('\n'))
