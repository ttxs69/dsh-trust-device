// Round-trip tests for the QR encoder embedded in lib/client.js.
// The encoder is extracted from the browser bundle between its markers so the
// shipped file stays a single self-contained module. Requires devDependencies:
//   npm i -D jsqr qrcode

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createRequire } from 'node:module'
import { test } from 'node:test'

const require = createRequire(import.meta.url)
const jsQR = require('jsqr')
const QR = require('qrcode')

const src = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')
const start = src.indexOf('// ---------- tiny QR')
const end = src.indexOf('// ---------- panel state')
assert.ok(start > 0 && end > start, 'QR section markers present')
const section = src
  .slice(start, end)
  .replace('const ECC_M', 'var ECC_M')
  .replace('function encode(text) {', 'function encode(text, forceMask) {')
  .replace(
    'for (let mi = 0; mi < 8; mi++) {',
    'for (let mi = 0; mi < 8; mi++) { if (forceMask !== undefined && mi !== forceMask) continue;',
  )
const sandbox = { TextEncoder, Math, Uint8Array, Array, Infinity, Error }
const { encode, MASKS } = new Function(...Object.keys(sandbox), section + '\nreturn { encode, MASKS };')(
  ...Object.values(sandbox),
)

// ---- helpers -------------------------------------------------------------
function toImage(get, size, scale = 4) {
  const q = 4,
    W = (size + 2 * q) * scale
  const d = new Uint8ClampedArray(W * W * 4).fill(255)
  for (let y = 0; y < size; y++)
    for (let x = 0; x < size; x++)
      if (get(x, y)) {
        for (let dy = 0; dy < scale; dy++)
          for (let dx = 0; dx < scale; dx++) {
            const i = (((y + q) * scale + dy) * W + ((x + q) * scale + dx)) * 4
            d[i] = d[i + 1] = d[i + 2] = 0
          }
      }
  return { d, W }
}
// Reads the codeword stream back out of a matrix (unmask + zigzag), to compare
// against the reference library at the same mask.
function readCodewords(get, isFunc, size, mask) {
  const bits = []
  for (let right = size - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5
    for (let vert = 0; vert < size; vert++)
      for (const j of [0, 1]) {
        const x = right - j
        const up = ((right + 1) & 2) === 0
        const y = up ? size - 1 - vert : vert
        if (!isFunc(y, x)) {
          let v = get(x, y) ? 1 : 0
          if (MASKS[mask](x, y)) v ^= 1
          bits.push(v)
        }
      }
  }
  const out = []
  for (let i = 0; i + 8 <= bits.length; i += 8) {
    let v = 0
    for (let k = 0; k < 8; k++) v = (v << 1) | bits[i + k]
    out.push(v)
  }
  return Uint8Array.from(out)
}
// Longest byte payload that fits each version at ECC M (header: 4-bit mode + 8/16-bit count).
const MAX_LEN = { 1: 14, 2: 26, 3: 42, 4: 62, 5: 84, 6: 106, 7: 122, 8: 152, 9: 180, 10: 212 }

// ---- tests ---------------------------------------------------------------
test('every version 1-10 decodes with an independent decoder (jsQR)', () => {
  for (let ver = 1; ver <= 10; ver++) {
    const text = 'a'.repeat(MAX_LEN[ver])
    const m = encode(text)
    assert.equal((m.size - 17) / 4, ver)
    const img = toImage((x, y) => m.modules[y][x], m.size)
    const r = jsQR(img.d, img.W, img.W)
    assert.ok(r, 'v' + ver + ' decodes')
    assert.equal(r.data, text)
  }
})

test('codeword stream and function modules are identical to the qrcode reference for every version', () => {
  for (let ver = 1; ver <= 10; ver++) {
    const text = 'a'.repeat(MAX_LEN[ver])
    const ref = QR.create([{ data: text, mode: 'byte' }], { version: ver, errorCorrectionLevel: 'M' })
    const n = ver * 4 + 17
    const mine = encode(text, ref.maskPattern)
    const theirs = readCodewords(
      (x, y) => !!ref.modules.get(y, x),
      (y, x) => !!ref.modules.reservedBit[y * n + x],
      n,
      ref.maskPattern,
    )
    const ours = readCodewords(
      (x, y) => !!mine.modules[y][x],
      (y, x) => !!mine.isFunc[y][x],
      n,
      ref.maskPattern,
    )
    assert.deepEqual(ours, theirs, 'v' + ver + ' codewords')
  }
})

test('real and random payloads round-trip', () => {
  const samples = [
    'https://saraceds-macbook-pro.tail3aa741.ts.net/?token=vY-NCYw1I8vzMw12-fsi9QHjC3-Gr9EPoyuHn5wJo9g',
    '/api/__trust/renew',
    '中文测试'.repeat(17), // 204 UTF-8 bytes, near the v10 ceiling
    ...Array.from({ length: 40 }, () =>
      Array.from({ length: 1 + Math.floor(Math.random() * 212) }, () =>
        String.fromCharCode(32 + Math.floor(Math.random() * 95)),
      ).join(''),
    ),
  ]
  for (const s of samples) {
    const m = encode(s)
    const img = toImage((x, y) => m.modules[y][x], m.size)
    const r = jsQR(img.d, img.W, img.W)
    assert.ok(r && r.data === s, 'decodes len ' + s.length)
  }
})

test('rejects payloads longer than version 10 capacity', () => {
  assert.throws(() => encode('a'.repeat(230)), /too long/)
})
