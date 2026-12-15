// lib/client.js is committed, so its shape is a contract: the tsdown banner provides the
// module-loader envelope exactly once, react comes from the host, and the panel body is present.
// Guards against the double-envelope regression where the body was tree-shaken to require('react').

import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import test from 'node:test'

const bundle = readFileSync(new URL('../lib/client.js', import.meta.url), 'utf8')

test('client bundle: exactly one module-loader envelope', () => {
  const count = (bundle.match(/__ModuleLoader__\.load\(/g) ?? []).length
  assert.equal(count, 1, 'expected one window.__ModuleLoader__.load( — do not wrap src/client.ts by hand')
})

test('client bundle: react is external, everything else is inlined', () => {
  const requires = [...bundle.matchAll(/require\("([^"]+)"\)/g)].map(m => m[1] ?? '')
  assert.ok(requires.includes('react'), 'react must be required from the host')
  assert.deepEqual(
    requires.filter(r => r !== 'react' && !r.startsWith('react/')),
    [],
    'only react may be required at runtime',
  )
})

test('client bundle: registers under the npm package name, which is the graph row id', () => {
  const pkg = JSON.parse(readFileSync(new URL('../package.json', import.meta.url), 'utf8')) as { name: string }
  assert.match(bundle, new RegExp('id: ' + JSON.stringify(pkg.name) + ','))
})

test('client bundle: the panel body survived bundling', () => {
  assert.match(bundle, /Copy address/, 'panel strings missing — body was tree-shaken')
  assert.match(bundle, /__trust\/status/, 'status route missing — body was tree-shaken')
})

test('client bundle: uses the host locale and theme contracts', () => {
  assert.match(bundle, /Remote access/)
  assert.match(bundle, /远程访问/)
  assert.match(bundle, /--dsw-alias-bg-layer-1/)
  assert.match(bundle, /--dsw-alias-label-primary/)
  assert.doesNotMatch(bundle, /document\.querySelector/)
})
