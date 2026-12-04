#!/usr/bin/env node
// Keep README.md and README.zh.md in step: identical fenced code blocks (commands,
// paths and config must not drift between languages; comments may be translated)
// and the same number of H2s.
import { readFileSync } from 'node:fs'

const en = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
const zh = readFileSync(new URL('../README.zh.md', import.meta.url), 'utf8')
// Compare code with `#` comment lines removed: comments may be translated, code may not.
const blocks = t =>
  (t.match(/^```[\s\S]*?^```/gm) ?? []).map(b =>
    b
      .split('\n')
      .filter(l => !/^\s*#(?!\w)/.test(l))
      .join('\n'),
  )
const h2 = t => t.match(/^## .+$/gm) ?? []

const problems = []
const be = blocks(en),
  bz = blocks(zh)
if (be.length !== bz.length) problems.push(`code block count differs: en=${be.length} zh=${bz.length}`)
else
  be.forEach((b, i) => {
    if (b !== bz[i]) problems.push(`code block #${i + 1} differs between README.md and README.zh.md`)
  })
if (h2(en).length !== h2(zh).length) problems.push(`H2 count differs: en=${h2(en).length} zh=${h2(zh).length}`)
for (const t of [en, zh])
  if (!/English \| \[中文\]\(README\.zh\.md\)|\[English\]\(README\.md\) \| 中文/.test(t))
    problems.push('missing language switch line under the H1')

if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`README pair OK: ${be.length} code blocks identical, ${h2(en).length} H2s each`)
