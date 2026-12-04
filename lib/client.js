// Browser half of dsh-trust-device. Contributes one sidebar footer action and
// one shell overlay. The panel shows the advertised URL, a QR of the connection's
// authenticated URL, and renews this browser's cookie (sliding session).
window.__ModuleLoader__.load({
  id: 'dsh-trust-device',
  factory: require => {
    const React = require('react')
    const module = { exports: {} }
    const exports = module.exports

    // ---------- tiny QR encoder (byte mode, ECC M, versions 1-10; Nayuki-style, MIT) ----------
    const ECC_M = {
      1: [1, 10],
      2: [1, 16],
      3: [1, 26],
      4: [2, 18],
      5: [2, 24],
      6: [4, 16],
      7: [4, 18],
      8: [4, 22],
      9: [5, 22],
      10: [5, 26],
    }
    const ALIGN = {
      1: [],
      2: [6, 18],
      3: [6, 22],
      4: [6, 26],
      5: [6, 30],
      6: [6, 34],
      7: [6, 22, 38],
      8: [6, 24, 42],
      9: [6, 26, 46],
      10: [6, 28, 50],
    }
    const TOTAL = { 1: 26, 2: 44, 3: 70, 4: 100, 5: 134, 6: 172, 7: 196, 8: 242, 9: 292, 10: 346 }
    // GF(256) exp/log tables, primitive polynomial 0x11D
    const EXP = new Uint8Array(512),
      LOG = new Uint8Array(256)
    for (let i = 0, x = 1; i < 255; i++) {
      EXP[i] = x
      LOG[x] = i
      x <<= 1
      if (x & 0x100) x ^= 0x11d
    }
    for (let i = 255; i < 512; i++) EXP[i] = EXP[i - 255]
    const gmul = (a, b) => (a && b ? EXP[LOG[a] + LOG[b]] : 0)
    function rsGenerator(degree) {
      let poly = [1]
      for (let i = 0; i < degree; i++) {
        const next = new Array(poly.length + 1).fill(0)
        for (let j = 0; j < poly.length; j++) {
          next[j] ^= poly[j]
          next[j + 1] ^= gmul(poly[j], EXP[i])
        }
        poly = next
      }
      return poly // highest-first, poly[0] == 1
    }
    function rsRemainder(data, gen) {
      const res = new Uint8Array(gen.length - 1)
      for (const b of data) {
        const factor = b ^ res[0]
        res.copyWithin(0, 1)
        res[res.length - 1] = 0
        for (let i = 0; i < res.length; i++) res[i] ^= gmul(gen[i + 1], factor)
      }
      return res
    }
    function buildMatrix(ver, dataCodewords) {
      const size = ver * 4 + 17
      const modules = Array.from({ length: size }, () => new Uint8Array(size).fill(-1)) // -1 unset, 0/1 set
      const isFunc = Array.from({ length: size }, () => new Uint8Array(size))
      const set = (x, y, dark) => {
        modules[y][x] = dark ? 1 : 0
        isFunc[y][x] = 1
      }
      function finder(x, y) {
        for (let dy = -4; dy <= 4; dy++)
          for (let dx = -4; dx <= 4; dx++) {
            const xx = x + dx,
              yy = y + dy
            if (xx < 0 || yy < 0 || xx >= size || yy >= size) continue
            // standard 7x7 finder with 1-module separator: dark where not (ring 2 or separator ring 4)
            const dist = Math.max(Math.abs(dx), Math.abs(dy))
            const dark = dist !== 2 && dist !== 4
            set(xx, yy, dark)
          }
      }
      finder(3, 3)
      finder(size - 4, 3)
      finder(3, size - 4)
      for (let i = 0; i < size; i++) {
        if (!isFunc[6][i]) set(i, 6, i % 2 === 0)
        if (!isFunc[i][6]) set(6, i, i % 2 === 0)
      }
      const ap = ALIGN[ver]
      for (let j = 0; j < ap.length; j++)
        for (let i = 0; i < ap.length; i++) {
          // Skip the three centers that would overlap a finder pattern.
          if ((i === 0 && j === 0) || (i === 0 && j === ap.length - 1) || (i === ap.length - 1 && j === 0)) continue
          const cx = ap[i],
            cy = ap[j]
          for (let dy = -2; dy <= 2; dy++)
            for (let dx = -2; dx <= 2; dx++) set(cx + dx, cy + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1)
        }
      // format areas are drawn after masking; mark them as function
      for (let i = 0; i <= 8; i++) {
        if (i !== 6) {
          isFunc[8][i] = 1
          modules[8][i] = 0
        }
        if (i !== 8) {
          isFunc[i][8] = 1
          modules[i][8] = 0
        }
      }
      for (let i = 0; i < 8; i++) {
        isFunc[8][size - 1 - i] = 1
        modules[8][size - 1 - i] = 0
        isFunc[size - 1 - i][8] = 1
        modules[size - 1 - i][8] = 0
      }
      isFunc[8][8] = 1
      modules[8][8] = 0
      if (ver >= 7)
        for (let i = 0; i < 18; i++) {
          const bit = Math.floor(i / 3),
            mod = i % 3
          isFunc[bit][size - 11 + mod] = 1
          modules[bit][size - 11 + mod] = 0
          isFunc[size - 11 + mod][bit] = 1
          modules[size - 11 + mod][bit] = 0
        }
      // place data zigzag
      let bi = 0
      const bits = dataCodewords.length * 8
      for (let right = size - 1; right >= 1; right -= 2) {
        if (right === 6) right = 5
        for (let vert = 0; vert < size; vert++) {
          for (const j of [0, 1]) {
            const x = right - j
            const upward = ((right + 1) & 2) === 0
            const y = upward ? size - 1 - vert : vert
            if (!isFunc[y][x] && bi < bits) {
              modules[y][x] = (dataCodewords[bi >> 3] >>> (7 - (bi & 7))) & 1
              bi++
            }
          }
        }
      }
      return { size, modules, isFunc }
    }
    const MASKS = [
      (x, y) => (x + y) % 2 === 0,
      (_x, y) => y % 2 === 0,
      (x, _y) => x % 3 === 0,
      (x, y) => (x + y) % 3 === 0,
      (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2 === 0,
      (x, y) => ((x * y) % 2) + ((x * y) % 3) === 0,
      (x, y) => (((x * y) % 2) + ((x * y) % 3)) % 2 === 0,
      (x, y) => (((x + y) % 2) + ((x * y) % 3)) % 2 === 0,
    ]
    function applyMask(m, mask) {
      const { size, modules, isFunc } = m
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) if (!isFunc[y][x] && mask(x, y)) modules[y][x] ^= 1
    }
    function drawFormat(m, mask) {
      const { size, modules } = m
      const data = (0 << 3) | mask // ECC level M = 0
      let rem = data
      for (let i = 0; i < 10; i++) rem = (rem << 1) ^ ((rem >>> 9) * 0x537)
      const bits = ((data << 10) | rem) ^ 0x5412
      for (let i = 0; i <= 5; i++) modules[i][8] = (bits >>> i) & 1
      modules[7][8] = (bits >>> 6) & 1
      modules[8][8] = (bits >>> 7) & 1
      modules[8][7] = (bits >>> 8) & 1
      for (let i = 9; i < 15; i++) modules[8][14 - i] = (bits >>> i) & 1
      for (let i = 0; i < 8; i++) modules[8][size - 1 - i] = (bits >>> i) & 1
      for (let i = 8; i < 15; i++) modules[size - 15 + i][8] = (bits >>> i) & 1
      modules[size - 8][8] = 1
    }
    function drawVersion(m, ver) {
      const { size, modules } = m
      let rem = ver
      for (let i = 0; i < 12; i++) rem = (rem << 1) ^ ((rem >>> 11) * 0x1f25)
      const bits = (ver << 12) | rem
      for (let i = 0; i < 18; i++) {
        const bit = (bits >>> i) & 1
        modules[Math.floor(i / 3)][size - 11 + (i % 3)] = bit
        modules[size - 11 + (i % 3)][Math.floor(i / 3)] = bit
      }
    }
    function penalty(m) {
      const { size, modules } = m
      let s = 0
      const run = get => {
        let n = 0
        for (let a = 0; a < size; a++) {
          let cnt = 1
          for (let b = 1; b <= size; b++) {
            const v = b < size ? get(b, a) : -1
            if (v === get(b - 1, a) && v !== -1) cnt++
            else {
              if (cnt >= 5) n += 3 + (cnt - 5)
              cnt = 1
            }
          }
        }
        return n
      }
      s += run((i, a) => modules[a][i]) + run((i, a) => modules[i][a])
      for (let y = 0; y < size - 1; y++)
        for (let x = 0; x < size - 1; x++) {
          const c = modules[y][x]
          if (c === modules[y][x + 1] && c === modules[y + 1][x] && c === modules[y + 1][x + 1]) s += 3
        }
      const pat = [1, 0, 1, 1, 1, 0, 1]
      for (let a = 0; a < size; a++)
        for (let b = 0; b + 7 <= size; b++) {
          let hx = true,
            vx = true
          for (let k = 0; k < 7; k++) {
            if (modules[a][b + k] !== pat[k]) hx = false
            if (modules[b + k][a] !== pat[k]) vx = false
          }
          if (hx) s += 40
          if (vx) s += 40
        }
      let dark = 0
      for (let y = 0; y < size; y++) for (let x = 0; x < size; x++) dark += modules[y][x]
      const k = Math.ceil(Math.abs(dark * 20 - size * size * 10) / (size * size)) - 1
      s += Math.max(0, k) * 10
      return s
    }
    function encode(text) {
      const bytes = new TextEncoder().encode(text)
      let ver = 0
      for (let v = 1; v <= 10; v++) {
        const [nb, ec] = ECC_M[v]
        const cap = TOTAL[v] - nb * ec
        const ccBits = v <= 9 ? 8 : 16
        if (4 + ccBits + bytes.length * 8 <= cap * 8) {
          ver = v
          break
        }
      }
      if (!ver) throw new Error('text too long for QR v10')
      const [nb, ec] = ECC_M[ver]
      const dataLen = TOTAL[ver] - nb * ec
      const bb = []
      const push = (val, n) => {
        for (let i = n - 1; i >= 0; i--) bb.push((val >>> i) & 1)
      }
      push(0x4, 4)
      push(bytes.length, ver <= 9 ? 8 : 16)
      for (const b of bytes) push(b, 8)
      const cap = dataLen * 8
      push(0, Math.min(4, cap - bb.length))
      while (bb.length % 8) bb.push(0)
      for (let pad = 0xec; bb.length < cap; pad ^= 0xec ^ 0x11) push(pad, 8)
      const bytes8 = []
      for (let i = 0; i < bb.length; i++) {
        if (i % 8 === 0) bytes8.push(0)
        bytes8[bytes8.length - 1] |= bb[i] << (7 - (i % 8))
      }
      const data = Uint8Array.from(bytes8)
      // ISO 18004: data is split sequentially into short blocks first, then the
      // last (dataLen % nb) blocks take one extra codeword each.
      const shortLen = Math.floor(dataLen / nb),
        longCount = dataLen % nb
      const gen = rsGenerator(ec)
      const blocks = [],
        eccs = []
      for (let i = 0, off = 0; i < nb; i++) {
        const len = shortLen + (i >= nb - longCount ? 1 : 0)
        const blk = data.subarray(off, off + len)
        off += len
        blocks.push(blk)
        eccs.push(rsRemainder(blk, gen))
      }
      const all = []
      for (let i = 0; i < shortLen + 1; i++)
        for (let b = 0; b < nb; b++) if (i < blocks[b].length) all.push(blocks[b][i])
      for (let i = 0; i < ec; i++) for (let b = 0; b < nb; b++) all.push(eccs[b][i])
      const codewords = Uint8Array.from(all)
      let best = null,
        bestPenalty = Infinity
      for (let mi = 0; mi < 8; mi++) {
        const m = buildMatrix(ver, codewords)
        applyMask(m, MASKS[mi])
        drawFormat(m, mi)
        if (ver >= 7) drawVersion(m, ver)
        const p = penalty(m)
        if (p < bestPenalty) {
          bestPenalty = p
          best = m
        }
      }
      return best
    }
    function QrCanvas({ text, size: px = 220 }) {
      const ref = React.useRef(null)
      React.useEffect(() => {
        const canvas = ref.current
        if (!canvas) return
        let m
        try {
          m = encode(text)
        } catch {
          canvas.replaceChildren()
          return
        }
        const quiet = 4,
          n = m.size + quiet * 2,
          scale = Math.max(1, Math.floor(px / n))
        canvas.width = canvas.height = n * scale
        const g = canvas.getContext('2d')
        g.fillStyle = '#fff'
        g.fillRect(0, 0, canvas.width, canvas.height)
        g.fillStyle = '#111'
        for (let y = 0; y < m.size; y++)
          for (let x = 0; x < m.size; x++)
            if (m.modules[y][x]) g.fillRect((x + quiet) * scale, (y + quiet) * scale, scale, scale)
      }, [text, px])
      return React.createElement('canvas', { ref, style: { width: px, height: px, borderRadius: 8, display: 'block' } })
    }

    // ---------- panel state ----------
    const CLIENT_BUILD = '2026-12-04.5'
    let open = false
    const listeners = new Set()
    const subscribe = fn => {
      listeners.add(fn)
      return () => listeners.delete(fn)
    }
    const getOpen = () => open
    const setOpen = v => {
      open = v
      for (const fn of listeners) fn()
    }
    const RENEW_AFTER_ELAPSED_DAYS = 1
    async function fetchStatus() {
      const res = await fetch(
        '/api/__trust/status?build=' +
          encodeURIComponent(CLIENT_BUILD) +
          '&ua=' +
          encodeURIComponent(navigator.userAgent.slice(0, 120)),
        { credentials: 'same-origin', cache: 'no-store' },
      )
      if (!res.ok) throw new Error('HTTP ' + res.status)
      const status = await res.json()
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
        if (e && e.message === 'reloading') throw e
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
    function elapsedDays(session) {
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

    function FooterButton() {
      const isOpen = React.useSyncExternalStore(subscribe, getOpen)
      return React.createElement(
        'button',
        {
          type: 'button',
          title: t('title'),
          onClick: () => setOpen(!isOpen),
          style: {
            background: 'none',
            border: 0,
            color: isOpen ? 'var(--accent, #4f8cff)' : 'inherit',
            cursor: 'pointer',
            padding: 6,
            display: 'flex',
            alignItems: 'center',
          },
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
    function Panel() {
      const [status, setStatus] = React.useState(null)
      const [err, setErr] = React.useState('')
      const [copied, setCopied] = React.useState('')
      const [more, setMore] = React.useState(false)
      const [renewing, setRenewing] = React.useState(false)
      React.useEffect(() => {
        let alive = true
        fetchStatus()
          .then(j => {
            if (alive) setStatus(j)
          })
          .catch(e => {
            if (alive) setErr(String(e.message || e))
          })
        return () => {
          alive = false
        }
      }, [])
      const copy = async (text, label) => {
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
          setErr(String(e.message || e))
        } finally {
          setRenewing(false)
        }
      }
      // Take colors from the host shell so the panel follows the DSH theme (light/dark)
      // instead of assuming a dark surface.
      const theme = React.useMemo(() => {
        const btn = document.querySelector('button[title="远程访问"]')
        const surface = btn?.closest('nav, aside, [class*="sidebar"]') || document.body
        const cs = getComputedStyle(surface),
          cb = btn ? getComputedStyle(btn) : cs
        const fg = cb.color || cs.color || '#111'
        const bg =
          cs.backgroundColor && cs.backgroundColor !== 'rgba(0, 0, 0, 0)'
            ? cs.backgroundColor
            : getComputedStyle(document.body).backgroundColor
        return { fg, bg }
      }, [])
      const mix = (color, pct) => 'color-mix(in srgb, ' + color + ' ' + pct + '%, transparent)'
      const btn = {
        padding: '8px 14px',
        borderRadius: 10,
        border: '1px solid ' + mix(theme.fg, 22),
        background: mix(theme.fg, 6),
        color: theme.fg,
        cursor: 'pointer',
        fontSize: 14,
      }
      const card = {
        background: theme.bg,
        color: theme.fg,
        border: '1px solid ' + mix(theme.fg, 12),
        borderRadius: 16,
        width: 'min(92vw, 380px)',
        padding: 22,
        boxShadow: '0 20px 60px rgba(0,0,0,.35)',
      }
      const muted = { fontSize: 13, opacity: 0.65, lineHeight: 1.5 }
      const qrText = status && (status.installUrl || status.url)
      return React.createElement(
        'div',
        {
          style: {
            position: 'fixed',
            inset: 0,
            background: 'rgba(0,0,0,.55)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            zIndex: 1000,
          },
          onMouseDown: e => {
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
            React.createElement('p', { style: { color: '#ff7b72', fontSize: 13, margin: 0 } }, t('error', { c: err })),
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
              ),
              status.session &&
                React.createElement(
                  'p',
                  { style: muted },
                  t('session', { n: Math.floor(status.session.remainingDays) }),
                ),
              React.createElement('p', { style: muted }, t('secret')),
              status.version &&
                React.createElement('p', { style: { ...muted, fontSize: 11 } }, 'dsh-trust-device v' + status.version),
            ),
        ),
      )
    }
    function OverlayEntry() {
      const isOpen = React.useSyncExternalStore(subscribe, getOpen)
      return isOpen ? React.createElement(Panel) : null
    }

    const STRINGS = {
      title: ['远程访问', 'Remote access'],
      hint1: ['手机相机扫码，然后在打开的页面里', 'Scan with your phone camera, then on the page that opens'],
      share: ['分享', 'Share'],
      addHs: ['添加到主屏幕', 'Add to Home Screen'],
      more: ['更多', 'More'],
      less: ['收起', 'Less'],
      copyLink: ['复制二维码链接', 'Copy QR link'],
      copyAddr: ['复制访问地址', 'Copy address'],
      renew: ['立即续期', 'Renew now'],
      renewing: ['续期中…', 'Renewing…'],
      copied: ['已复制', 'Copied'],
      session: [
        '本机登录态：剩余 {n} 天，每天使用会自动续期。',
        'Signed in here for {n} more days; renews automatically with daily use.',
      ],
      secret: [
        '二维码链接等同于密码，只给信任的设备。',
        'The QR link works like a password. Share it only with devices you trust.',
      ],
      error: ['无法读取状态（HTTP {c}）', 'Could not read status (HTTP {c})'],
      copyFail: ['复制失败', 'Copy failed'],
      close: ['关闭', 'Close'],
    }
    let lang = 'zh'
    const t = (key, vars) => {
      const pair = STRINGS[key] || [key, key]
      let str = pair[lang === 'en' ? 1 : 0]
      if (vars) for (const k of Object.keys(vars)) str = str.replace('{' + k + '}', String(vars[k]))
      return str
    }
    const inject = ['slots', 'locale']
    function apply(ctx) {
      try {
        const sync = () => {
          const active = ctx.locale?.getSnapshot?.().active || ''
          lang = active.toLowerCase().startsWith('en') ? 'en' : 'zh'
        }
        sync()
        ctx.effect(() => ctx.locale?.subscribe?.(sync) || (() => {}), 'trust-device: locale')
      } catch {
        /* locale service unavailable: stay zh */
      }
      ctx.slots.inject('sidebar.footer.action', () =>
        ctx.slots.register({ name: 'sidebar.footer.action', id: 'trust-device', order: 90, label: t('title') }, () =>
          React.createElement(FooterButton),
        ),
      )
      ctx.slots.inject('shell.overlay', () =>
        ctx.slots.register({ name: 'shell.overlay', id: 'trust-device-panel', order: 100, label: t('title') }, () =>
          React.createElement(OverlayEntry),
        ),
      )
      void renewSilently()
    }
    exports.apply = apply
    exports.inject = inject
    return module.exports
  },
})
