#!/usr/bin/env node
// Every path package.json points at (main, types, exports, files entries) must exist.
// A dangling "types" or "exports" entry ships a package that TypeScript cannot resolve.
import { existsSync, readFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const pkg = JSON.parse(readFileSync(join(root, 'package.json'), 'utf8'))

const paths = new Set()
const add = p => {
  // "./lib/x.js" and "lib/x.js" are the same path to Node.
  if (typeof p === 'string' && !p.startsWith('/')) paths.add(p.replace(/^\.\//, ''))
}
add(pkg.main)
add(pkg.types)
for (const v of Object.values(pkg.exports ?? {})) {
  if (typeof v === 'string') add(v)
  else for (const target of Object.values(v)) add(target)
}
for (const f of pkg.files ?? []) paths.add(f)

const problems = []
for (const p of paths) {
  if (!existsSync(join(root, p))) problems.push(`package.json points at missing path: ${p}`)
}
if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`package.json paths OK: ${paths.size} entries exist`)
