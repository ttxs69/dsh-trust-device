// The browser bundle draws the QR with qrcode-generator (byte mode, ECC M, smallest
// version that fits). These tests pin the behaviour the panel relies on: every
// version 1-10 at its full byte capacity produces a symbol an independent decoder
// (jsQR) reads back exactly, and the symbol size matches the version.
import assert from 'node:assert/strict'
import { createRequire } from 'node:module'
import { test } from 'node:test'

const require = createRequire(import.meta.url)
const jsQR = require('jsqr') as (data: Uint8ClampedArray, w: number, h: number) => { data: string } | null
const qrcode = (await import('qrcode-generator')).default
// Same UTF-8 override the client installs (see src/client.ts).
;(qrcode as unknown as { stringToBytes: (s: string) => number[] }).stringToBytes = s =>
  Array.from(new TextEncoder().encode(s))

// Byte-mode capacity at ECC M, versions 1-10 (ISO/IEC 18004 Annex A).
const BYTE_CAP = [0, 14, 26, 42, 62, 84, 106, 122, 152, 180, 213]
const API_URL = 'https://mac.example.ts.net/__trust/pwa?token=' + 'x'.repeat(43)

function modules(text: string) {
  const qr = qrcode(0, 'M')
  qr.addData(text, 'Byte')
  qr.make()
  const n = qr.getModuleCount()
  return { n, dark: (r: number, c: number) => qr.isDark(r, c) }
}
function toImage(dark: (r: number, c: number) => boolean, n: number, scale = 4) {
  const quiet = 4,
    W = (n + quiet * 2) * scale
  const d = new Uint8ClampedArray(W * W * 4).fill(255)
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++)
      if (dark(y, x))
        for (let dy = 0; dy < scale; dy++)
          for (let dx = 0; dx < scale; dx++) {
            const i = (((y + quiet) * scale + dy) * W + (x + quiet) * scale + dx) * 4
            d[i] = d[i + 1] = d[i + 2] = 0
          }
  return { d, W }
}

test('every version 1-10 at full byte capacity decodes with an independent decoder (jsQR)', () => {
  for (let ver = 1; ver <= 10; ver++) {
    const text = 'a'.repeat(BYTE_CAP[ver] ?? 0)
    const { n, dark } = modules(text)
    assert.equal((n - 17) / 4, ver, 'smallest fitting version is chosen')
    const img = toImage(dark, n)
    const r = jsQR(img.d, img.W, img.W)
    assert.ok(r, 'v' + ver + ' decodes')
    assert.equal(r.data, text)
  }
})

test('a realistic install URL fits a small symbol and decodes', () => {
  const { n, dark } = modules(API_URL)
  assert.ok(n <= 41, 'install URL stays within version 6 (' + n + 'px)')
  const img = toImage(dark, n)
  assert.equal(jsQR(img.d, img.W, img.W)?.data, API_URL)
})

test('multi-byte UTF-8 input is encoded as bytes', () => {
  const text = 'https://例え.jp/?token=abc'
  const { n, dark } = modules(text)
  const img = toImage(dark, n)
  assert.equal(jsQR(img.d, img.W, img.W)?.data, text)
})
