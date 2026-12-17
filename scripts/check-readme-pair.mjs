#!/usr/bin/env node
// Keep README.md and README.zh.md in step: identical fenced code blocks (commands,
// paths and config must not drift between languages; comments may be translated)
// and the same number of H2s.
import { readFileSync } from 'node:fs'

const enText = readFileSync(new URL('../README.md', import.meta.url), 'utf8')
const zhText = readFileSync(new URL('../README.zh.md', import.meta.url), 'utf8')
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
const be = blocks(enText),
  bz = blocks(zhText)
if (be.length !== bz.length) problems.push(`code block count differs: en=${be.length} zh=${bz.length}`)
else
  be.forEach((b, i) => {
    if (b !== bz[i]) problems.push(`code block #${i + 1} differs between README.md and README.zh.md`)
  })
if (h2(enText).length !== h2(zhText).length)
  problems.push(`H2 count differs: en=${h2(enText).length} zh=${h2(zhText).length}`)
for (const t of [enText, zhText])
  if (!/English \| \[中文\]\(README\.zh\.md\)|\[English\]\(README\.md\) \| 中文/.test(t))
    problems.push('missing language switch line under the H1')

// UI labels: the READMEs must name buttons the way the panel does (src/client.ts EN / ZH).
// For each button label: README.md shows the English string in bold iff README.zh.md shows the Chinese one.
const client = readFileSync(new URL('../src/client.ts', import.meta.url), 'utf8')
const enSrc = client.slice(client.indexOf('const EN ='), client.indexOf('const ZH'))
const zhSrc = client.slice(client.indexOf('const ZH'), client.indexOf('// The library'))
const BUTTONS = [
  'title',
  'share',
  'addHs',
  'more',
  'less',
  'copyLink',
  'copyAddr',
  'renew',
  'reset',
  'resetConfirm',
  'resetting',
  'copied',
  'close',
]
const label = key => {
  const pattern = new RegExp(String.raw`^\s*${key}: '((?:\\.|[^'\\])*)',`, 'm')
  const en = enSrc.match(pattern)?.[1]
  const zh = zhSrc.match(pattern)?.[1]
  if (!en || !zh) {
    problems.push(`EN.${key} / ZH.${key} not found in src/client.ts — update BUTTONS in this script`)
    return undefined
  }
  return [zh, en]
}
for (const key of BUTTONS) {
  const pair = label(key)
  if (!pair) continue
  const [zh, en] = pair
  const inEn = enText.includes(`**${en}**`)
  const inZh = zhText.includes(`**${zh}**`)
  if (inEn && !inZh)
    problems.push(
      `README.zh.md lacks "**${zh}**" while README.md has "**${en}**" (src/client.ts EN.${key}); use the panel's label, not a paraphrase`,
    )
  if (inZh && !inEn)
    problems.push(`README.md lacks "**${en}**" while README.zh.md has "**${zh}**" (src/client.ts EN.${key})`)
}

if (problems.length) {
  console.error(problems.join('\n'))
  process.exit(1)
}
console.log(`README pair OK: ${be.length} code blocks identical, ${h2(enText).length} H2s each`)
