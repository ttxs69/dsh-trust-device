// The install page ships an inline <script>. A single unescaped quote in an English string
// (Safari's) once made the whole page silently do nothing; nothing else executed it. Parse it.

import assert from 'node:assert/strict'
import { spawnSync } from 'node:child_process'
import { mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import test from 'node:test'
import { PWA_HTML } from '../src/pwa-page.ts'

const script = PWA_HTML.match(/<script>([\s\S]*?)<\/script>/)?.[1] ?? ''

test('install page inline script parses', () => {
  assert.ok(script.length > 100, 'inline script missing')
  const dir = mkdtempSync(join(tmpdir(), 'pwa-'))
  try {
    const file = join(dir, 'inline.js')
    writeFileSync(file, script)
    const r = spawnSync(process.execPath, ['--check', file], { encoding: 'utf8' })
    assert.equal(r.status, 0, 'inline script has a syntax error:\n' + r.stderr)
  } finally {
    rmSync(dir, { recursive: true, force: true })
  }
})

test('install page carries both locale markers and embeds no link or launch token', () => {
  assert.match(PWA_HTML, /这台设备已登录/)
  assert.match(PWA_HTML, /This device is signed in/)
  assert.match(script, /\/__trust\/enter\?link=/)
  assert.match(script, /manifest\.webmanifest\?link=/)
  assert.doesNotMatch(PWA_HTML, /link=[A-Za-z0-9_-]{43}/)
  assert.doesNotMatch(PWA_HTML, /token=[A-Za-z0-9_-]{8,}/)
})
