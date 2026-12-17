// Browser half of dsh-trust-device. Contributes one sidebar footer action and
// one shell overlay. The panel shows the address, a QR of the host's persistent
// sign-in link, renews this browser's cookie, and can rotate the link.
//
// tsdown wraps this file in the classic-script envelope the DSH module loader
// expects (tsdown.config.ts): its banner opens `window.__ModuleLoader__.load({ id,
// factory: (require) => { var module = { exports: {} }; var exports = module.exports;`
// and its footer returns module.exports. Only `react` comes from the host; everything
// else, including the QR library, is inlined into this bundle.

import qrcode from 'qrcode-generator'
import * as React from 'react'

type Translate = (key: string, vars?: Record<string, string | number>) => string
const LOCALE_NS = 'trust-device'
const EN = {
  title: 'Remote access',
  hint1: 'Scan with your phone camera, then on the page that opens',
  share: 'Share',
  addHs: 'Add to Home Screen',
  more: 'More',
  less: 'Less',
  copyLink: 'Copy QR link',
  copyAddr: 'Copy address',
  renew: 'Renew now',
  renewing: 'Renewing…',
  reset: 'Reset link',
  resetConfirm: 'Click again to invalidate the old link',
  resetting: 'Resetting…',
  copied: 'Copied',
  session: 'Signed in here for {n} more days; renews automatically with daily use.',
  secret:
    'The QR link works like a password and survives DSH restarts. Reset it to block devices that only have the link; already signed-in sessions stay signed in.',
  error: 'Could not read status (HTTP {c})',
  copyFail: 'Copy failed',
  close: 'Close',
}
const ZH: Record<keyof typeof EN, string> = {
  title: '远程访问',
  hint1: '手机相机扫码，然后在打开的页面里',
  share: '分享',
  addHs: '添加到主屏幕',
  more: '更多',
  less: '收起',
  copyLink: '复制二维码链接',
  copyAddr: '复制访问地址',
  renew: '立即续期',
  renewing: '续期中…',
  reset: '重置链接',
  resetConfirm: '再点一次，让旧链接立即失效',
  resetting: '重置中…',
  copied: '已复制',
  session: '本机登录态：剩余 {n} 天，每天使用会自动续期。',
  secret: '二维码链接等同于密码，DSH 重启后仍有效。重置后，只持有旧链接的设备无法再登录；已登录设备的会话不受影响。',
  error: '无法读取状态（HTTP {c}）',
  copyFail: '复制失败',
  close: '关闭',
}

// The library's default byte encoder is Latin-1 (charCodeAt & 0xff). Install URLs
// are ASCII today, but encode as UTF-8 so a non-ASCII host or path can never
// silently corrupt the symbol. This only touches our bundled copy.
;(qrcode as unknown as { stringToBytes: (s: string) => number[] }).stringToBytes = s =>
  Array.from(new TextEncoder().encode(s))

// ---------- tiny QR canvas ----------
function QrCanvas({ text, size: px = 220 }: { text: string; size?: number }) {
  const ref = React.useRef<HTMLCanvasElement | null>(null)
  React.useEffect(() => {
    const canvas = ref.current
    if (!canvas) return
    let n: number
    let dark: (r: number, c: number) => boolean
    try {
      // typeNumber 0 = smallest version that fits; only byte-mode input is used.
      const qr = qrcode(0, 'M')
      qr.addData(text, 'Byte')
      qr.make()
      n = qr.getModuleCount()
      dark = (r, c) => qr.isDark(r, c)
    } catch {
      canvas.replaceChildren()
      return
    }
    const quiet = 4,
      total = n + quiet * 2,
      scale = Math.max(1, Math.floor(px / total))
    canvas.width = canvas.height = total * scale
    const g = canvas.getContext('2d')
    if (!g) return
    g.fillStyle = '#fff'
    g.fillRect(0, 0, canvas.width, canvas.height)
    g.fillStyle = '#111'
    for (let r = 0; r < n; r++)
      for (let c = 0; c < n; c++) if (dark(r, c)) g.fillRect((c + quiet) * scale, (r + quiet) * scale, scale, scale)
  }, [text, px])
  return React.createElement('canvas', { ref, style: { width: px, height: px, borderRadius: 8, display: 'block' } })
}

// ---------- panel state ----------
const CLIENT_BUILD = '2026-12-17.1'
let open = false
const listeners = new Set<() => void>()
const subscribe = (fn: () => void) => {
  listeners.add(fn)
  return () => listeners.delete(fn)
}
const getOpen = () => open
const setOpen = (v: boolean) => {
  open = v
  for (const fn of listeners) fn()
}
const RENEW_AFTER_ELAPSED_DAYS = 1

interface Status {
  advertisedUrl: string
  url: string
  renewPath: string
  rotatePath: string
  pwaUrl: string
  installUrl: string | null
  session: { issuedAt: number; expiresAt: number; remainingDays: number } | null
  version: string
  clientBuild: string | null
  renewAfterElapsedDays: number
}

async function fetchStatus(): Promise<Status> {
  const res = await fetch(
    '/api/__trust/status?build=' +
      encodeURIComponent(CLIENT_BUILD) +
      '&ua=' +
      encodeURIComponent(navigator.userAgent.slice(0, 120)),
    { credentials: 'same-origin', cache: 'no-store' },
  )
  if (!res.ok) throw new Error('HTTP ' + res.status)
  const status = (await res.json()) as Status
  // Self-heal a stale bundle (e.g. an iOS home-screen app resumed from memory):
  // reload once when the host ships a newer client build.
  try {
    if (
      status.clientBuild &&
      status.clientBuild !== CLIENT_BUILD &&
      sessionStorage.getItem('trust-device-build') !== status.clientBuild
    ) {
      sessionStorage.setItem('trust-device-build', status.clientBuild)
      location.reload()
      throw new Error('reloading')
    }
  } catch (e) {
    if (e instanceof Error && e.message === 'reloading') throw e
  }
  return status
}
// Follow the 302 to the authenticated URL; DSH's index exchange sets a fresh cookie.
async function renewNow() {
  const res = await fetch('/api/__trust/renew', {
    credentials: 'same-origin',
    redirect: 'follow',
    cache: 'no-store',
  })
  if (!res.ok) throw new Error('HTTP ' + res.status)
}
function elapsedDays(session: Status['session']) {
  if (!session) return Infinity
  const lifetime = session.expiresAt - session.issuedAt
  return (lifetime - (session.expiresAt - Date.now())) / 86_400_000
}
// Sliding session: once this cookie is at least RENEW_AFTER_ELAPSED_DAYS old, renew quietly.
async function renewSilently() {
  try {
    const status = await fetchStatus()
    const after =
      Number(status.renewAfterElapsedDays) > 0 ? Number(status.renewAfterElapsedDays) : RENEW_AFTER_ELAPSED_DAYS
    if (elapsedDays(status.session) >= after) await renewNow()
  } catch {
    /* offline or unauthenticated: try again on the next load */
  }
}

type Css = React.CSSProperties
function FooterButton({ t }: { t: Translate }) {
  const isOpen: boolean = React.useSyncExternalStore(subscribe, getOpen)
  return React.createElement(
    'button',
    {
      type: 'button',
      title: t('title'),
      onClick: () => setOpen(!isOpen),
      style: {
        background: 'none',
        border: 0,
        color: isOpen ? 'var(--dsw-alias-brand-primary)' : 'inherit',
        cursor: 'pointer',
        padding: 6,
        display: 'flex',
        alignItems: 'center',
      } satisfies Css,
    },
    React.createElement(
      'svg',
      {
        width: 20,
        height: 20,
        viewBox: '0 0 24 24',
        fill: 'none',
        stroke: 'currentColor',
        strokeWidth: 1.8,
        strokeLinecap: 'round',
        strokeLinejoin: 'round',
        'aria-hidden': true,
      },
      React.createElement('rect', { x: 3, y: 3, width: 7, height: 7, rx: 1 }),
      React.createElement('rect', { x: 14, y: 3, width: 7, height: 7, rx: 1 }),
      React.createElement('rect', { x: 3, y: 14, width: 7, height: 7, rx: 1 }),
      React.createElement('path', { d: 'M14 14h3v3h-3zM18 18h3v3h-3z' }),
    ),
  )
}
function Panel({ t }: { t: Translate }) {
  const [status, setStatus] = React.useState<Status | null>(null)
  const [err, setErr] = React.useState('')
  const [copied, setCopied] = React.useState('')
  const [more, setMore] = React.useState(false)
  const [renewing, setRenewing] = React.useState(false)
  const [resetting, setResetting] = React.useState(false)
  const [resetArmed, setResetArmed] = React.useState(false)
  React.useEffect(() => {
    let alive = true
    fetchStatus()
      .then(j => {
        if (alive) setStatus(j)
      })
      .catch((e: unknown) => {
        if (alive) setErr(String((e as Error)?.message || e))
      })
    return () => {
      alive = false
    }
  }, [])
  React.useEffect(() => {
    if (!resetArmed) return
    const timer = setTimeout(() => setResetArmed(false), 5000)
    return () => clearTimeout(timer)
  }, [resetArmed])
  const copy = async (text: string, label: string) => {
    try {
      await navigator.clipboard.writeText(text)
      setCopied(label)
      setTimeout(() => setCopied(''), 1500)
    } catch {
      setErr(t('copyFail'))
    }
  }
  const renew = async () => {
    setRenewing(true)
    setErr('')
    try {
      await renewNow()
      setStatus(await fetchStatus())
    } catch (e) {
      setErr(String((e as Error)?.message || e))
    } finally {
      setRenewing(false)
    }
  }
  const resetLink = async () => {
    if (!resetArmed) {
      setResetArmed(true)
      return
    }
    setResetting(true)
    setErr('')
    try {
      const res = await fetch(status?.rotatePath ?? '/api/__trust/rotate', {
        method: 'POST',
        credentials: 'same-origin',
        cache: 'no-store',
      })
      if (!res.ok) throw new Error('HTTP ' + res.status)
      setStatus(await fetchStatus())
      setResetArmed(false)
    } catch (e) {
      setErr(String((e as Error)?.message || e))
    } finally {
      setResetting(false)
    }
  }
  const btn: Css = {
    padding: '8px 14px',
    borderRadius: 10,
    border: '1px solid var(--dsw-alias-border-l2)',
    background: 'var(--dsw-alias-bg-layer-2)',
    color: 'var(--dsw-alias-label-primary)',
    cursor: 'pointer',
    fontSize: 14,
  }
  const card: Css = {
    background: 'var(--dsw-alias-bg-layer-1)',
    color: 'var(--dsw-alias-label-primary)',
    border: '1px solid var(--dsw-alias-border-l2)',
    borderRadius: 16,
    width: 'min(92vw, 380px)',
    padding: 22,
    boxShadow: 'var(--dsw-elevation-panel)',
  }
  const muted: Css = { fontSize: 13, color: 'var(--dsw-alias-label-secondary)', lineHeight: 1.5 }
  const qrText = status && (status.installUrl || status.url)
  return React.createElement(
    'div',
    {
      style: {
        position: 'fixed',
        inset: 0,
        background: 'var(--dsw-alias-bg-mask-1)',
        display: 'flex',
        alignItems: 'center',
        justifyContent: 'center',
        zIndex: 1000,
      } satisfies Css,
      onMouseDown: (e: React.MouseEvent) => {
        if (e.target === e.currentTarget) setOpen(false)
      },
    },
    React.createElement(
      'div',
      { style: card, role: 'dialog', 'aria-label': t('title') },
      React.createElement(
        'div',
        { style: { display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: 14 } },
        React.createElement('strong', { style: { fontSize: 15 } }, t('title')),
        React.createElement(
          'button',
          {
            type: 'button',
            style: { ...btn, padding: '0 8px', border: 0, fontSize: 20, lineHeight: '24px' },
            onClick: () => setOpen(false),
            'aria-label': t('close'),
          },
          '×',
        ),
      ),
      err &&
        !status &&
        React.createElement(
          'p',
          { style: { color: 'var(--dsw-alias-state-error-primary)', fontSize: 13, margin: 0 } },
          t('error', { c: err }),
        ),
      qrText &&
        React.createElement(
          'div',
          { style: { display: 'flex', flexDirection: 'column', alignItems: 'center', gap: 14 } },
          React.createElement(
            'div',
            { style: { background: '#fff', padding: 8, borderRadius: 12, lineHeight: 0 } },
            React.createElement(QrCanvas, { text: qrText, size: 200 }),
          ),
          React.createElement(
            'div',
            { style: { fontSize: 14, textAlign: 'center', lineHeight: 1.6 } },
            t('hint1'),
            React.createElement('br'),
            React.createElement('b', null, t('share')),
            ' → ',
            React.createElement('b', null, t('addHs')),
          ),
        ),
      status &&
        React.createElement(
          'div',
          { style: { display: 'flex', justifyContent: 'center', marginTop: 16 } },
          React.createElement(
            'button',
            {
              type: 'button',
              style: { ...btn, border: 0, opacity: 0.7, textDecoration: 'underline', fontSize: 13 },
              onClick: () => setMore(!more),
            },
            more ? t('less') : t('more'),
          ),
        ),
      status &&
        more &&
        React.createElement(
          'div',
          { style: { marginTop: 12, display: 'flex', flexDirection: 'column', gap: 8 } },
          React.createElement(
            'div',
            { style: { display: 'flex', gap: 8, flexWrap: 'wrap' } },
            React.createElement(
              'button',
              { type: 'button', style: btn, onClick: () => copy(status.installUrl || status.url, 'link') },
              copied === 'link' ? t('copied') : t('copyLink'),
            ),
            React.createElement(
              'button',
              { type: 'button', style: btn, onClick: () => copy(status.advertisedUrl, 'addr') },
              copied === 'addr' ? t('copied') : t('copyAddr'),
            ),
            status.session &&
              React.createElement(
                'button',
                { type: 'button', style: btn, disabled: renewing, onClick: renew },
                renewing ? t('renewing') : t('renew'),
              ),
            React.createElement(
              'button',
              {
                type: 'button',
                style: {
                  ...btn,
                  ...(resetArmed
                    ? {
                        borderColor: 'var(--dsw-alias-state-error-primary)',
                        color: 'var(--dsw-alias-state-error-primary)',
                      }
                    : {}),
                },
                disabled: resetting,
                onClick: resetLink,
              },
              resetting ? t('resetting') : resetArmed ? t('resetConfirm') : t('reset'),
            ),
          ),
          status.session &&
            React.createElement('p', { style: muted }, t('session', { n: Math.floor(status.session.remainingDays) })),
          React.createElement('p', { style: muted }, t('secret')),
          status.version &&
            React.createElement('p', { style: { ...muted, fontSize: 11 } }, 'dsh-trust-device v' + status.version),
        ),
    ),
  )
}
function OverlayEntry({ t }: { t: Translate }) {
  const isOpen: boolean = React.useSyncExternalStore(subscribe, getOpen)
  return isOpen ? React.createElement(Panel, { t }) : null
}

interface ClientContext {
  effect: (setup: () => unknown, label?: string) => unknown
  slots: {
    inject: (slot: string, setup: () => unknown) => unknown
    register: (
      def: {
        name: string
        id: string
        order: number
        label: string | (() => string)
        locale?: string
      },
      render: React.ComponentType<{ t: Translate }>,
    ) => unknown
  }
  locale: {
    register: (ns: string, dicts: Record<string, Record<string, string>>) => () => void
    bind: (ns: string) => Translate
  }
}
export const inject = ['slots', 'locale']
export function apply(ctx: ClientContext) {
  ctx.effect(() => ctx.locale.register(LOCALE_NS, { en: EN, zh: ZH }), 'trust-device: locale')
  const t = ctx.locale.bind(LOCALE_NS)
  ctx.slots.inject('sidebar.footer.action', () =>
    ctx.slots.register(
      {
        name: 'sidebar.footer.action',
        id: 'trust-device',
        order: 90,
        label: () => t('title'),
        locale: LOCALE_NS,
      },
      FooterButton,
    ),
  )
  ctx.slots.inject('shell.overlay', () =>
    ctx.slots.register(
      {
        name: 'shell.overlay',
        id: 'trust-device-panel',
        order: 100,
        label: () => t('title'),
        locale: LOCALE_NS,
      },
      OverlayEntry,
    ),
  )
  void renewSilently()
}
