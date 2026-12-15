// DSH package metadata is part of the plugin contract: locale metadata and the
// icon must be reachable through exports, and browser services must be ordered
// behind the packages that actually provide them.

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { test } from 'node:test'
import { fileURLToPath } from 'node:url'

interface PackageJson {
  name: string
  files: string[]
  exports: Record<string, string>
  dsh: {
    bundle: { patch: string }
    client: { platform: string; inject: string[] }
  }
}

const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as PackageJson

const readExported = (subpath: string) => {
  const url = import.meta.resolve(pkg.name + '/' + subpath)
  assert.ok(url.startsWith('file:'), subpath + ' must resolve to a packaged file')
  return readFileSync(fileURLToPath(url), 'utf8')
}

test('DSH package: locale metadata is exported, packaged, and readable', () => {
  for (const lang of ['en', 'zh']) {
    const subpath = 'locale/' + lang + '.json'
    assert.equal(pkg.exports['./' + subpath], './' + subpath)
    assert.ok(pkg.files.includes(subpath), subpath + ' must be included in npm pack')
    const parsed = JSON.parse(readExported(subpath)) as { meta?: { title?: unknown; description?: unknown } }
    const meta = parsed.meta
    assert.ok(meta, subpath + ' must contain metadata')
    assert.ok(typeof meta.title === 'string' && meta.title.trim().length > 0)
    assert.ok(typeof meta.description === 'string' && meta.description.trim().length > 0)
  }
})

test('DSH package: the original icon is exported, packaged, and safe to ship', () => {
  assert.equal(pkg.exports['./icon'], './icon.svg')
  assert.ok(pkg.files.includes('icon.svg'))
  const icon = readExported('icon')
  assert.match(icon, /^<svg\b[^>]*xmlns="http:\/\/www\.w3\.org\/2000\/svg"/)
  assert.match(icon, /viewBox="0 0 36 36"/)
  assert.ok(Buffer.byteLength(icon) <= 256 * 1024, 'DSH caps plugin icons at 256 KiB')
  assert.doesNotMatch(icon, /<script\b|<foreignObject\b|href=["'](?:https?:)?\/\//i)
})

test('DSH package: browser services are ordered behind their actual providers', () => {
  assert.equal(pkg.dsh.client.platform, 'web')
  assert.deepEqual(pkg.dsh.client.inject, [
    '@deepseek-ai/dsh-client-ui-renderer',
    '@deepseek-ai/dsh-client-locale',
    '@deepseek-ai/dsh-client-ui-layout',
    '@deepseek-ai/dsh-client-ui-sidebar',
  ])
  assert.ok(
    pkg.files.includes(pkg.dsh.bundle.patch.replace(/^\.\//, '')),
    'the host patch must be included in npm pack',
  )
})
