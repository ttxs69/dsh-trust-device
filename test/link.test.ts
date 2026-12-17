import assert from 'node:assert/strict'
import { test } from 'node:test'
import { LINK_RECORD_KEY, LINK_TOKEN_RE, LinkStore } from '../src/link.ts'
import { memoryCredentials } from './memory-credentials.ts'

test('the link token is stable across store instances, derived from a 256-bit key', async () => {
  const credentials = memoryCredentials()
  const first = new LinkStore(credentials.store)
  const token = await first.token()
  assert.match(token, LINK_TOKEN_RE)
  assert.equal(await new LinkStore(credentials.store).token(), token)
  const payload = credentials.records.get(LINK_RECORD_KEY)?.payload as { key: string }
  assert.equal(Buffer.from(payload.key, 'base64url').length, 32)
  assert.ok(await first.verify(token))
  assert.equal(await first.verify(token.slice(0, -1) + (token.endsWith('A') ? 'B' : 'A')), false)
  assert.equal(await first.verify(null), false)
})

test('concurrent first reads initialize one key and return one token', async () => {
  const credentials = memoryCredentials()
  const links = new LinkStore(credentials.store)
  const tokens = await Promise.all(Array.from({ length: 20 }, () => links.token()))
  assert.equal(new Set(tokens).size, 1)
  assert.equal(credentials.records.size, 1)
})

test('an absent or damaged record does not verify; token() replaces a damaged own record', async () => {
  const credentials = memoryCredentials()
  const links = new LinkStore(credentials.store)
  assert.equal(await links.verify('A'.repeat(43)), false)
  credentials.records.set(LINK_RECORD_KEY, { kind: 'grant', payload: { version: 1, key: 'short' } })
  assert.equal(await links.verify('A'.repeat(43)), false)
  const token = await links.token()
  assert.match(token, LINK_TOKEN_RE)
  assert.ok(await links.verify(token))
})

test('rotate is immediate and the previous token never verifies again', async () => {
  const credentials = memoryCredentials()
  const links = new LinkStore(credentials.store)
  const before = await links.token()
  await links.rotate()
  const after = await links.token()
  assert.notEqual(after, before)
  assert.equal(await links.verify(before), false)
  assert.equal(await links.verify(after), true)
})
