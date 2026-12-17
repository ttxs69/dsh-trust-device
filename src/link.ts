// Persistent sign-in link ownership.
//
// DSH rotates its launch token every time the host starts, so a URL containing
// that token cannot survive a restart. This module keeps a random signing key in
// DSH's durable credential store instead and derives the public link token from
// it. Anyone holding the derived token can ask the plugin to exchange it for the
// host's *current* launch URL, which in turn lets DSH issue its normal durable
// browser cookie.

import { createHmac, randomBytes, timingSafeEqual } from 'node:crypto'

export const LINK_RECORD_KEY = 'dsh-trust-device/link'
const KEY_BYTES = 32
const KEY_RE = /^[A-Za-z0-9_-]{43}$/
export const LINK_TOKEN_RE = KEY_RE
const TOKEN_CONTEXT = 'dsh-trust-device/link/v1'

export interface StoredRecord {
  kind: string
  payload?: unknown
}
export interface RecordStore {
  readRecord(key: string): Promise<StoredRecord | undefined>
  modifyRecord(
    key: string,
    mutate: (current: StoredRecord | undefined) => Promise<StoredRecord | undefined>,
  ): Promise<StoredRecord | undefined>
}

export const isLinkTokenShape = (value: string | null): value is string => value !== null && KEY_RE.test(value)

function freshRecord(): StoredRecord {
  return { kind: 'grant', payload: { version: 1, key: randomBytes(KEY_BYTES).toString('base64url') } }
}

function keyOf(record: StoredRecord): string | null {
  if (record.kind !== 'grant' || !record.payload || typeof record.payload !== 'object') return null
  const { version, key } = record.payload as { version?: unknown; key?: unknown }
  if (version !== 1 || typeof key !== 'string' || !KEY_RE.test(key)) return null
  return Buffer.from(key, 'base64url').length === KEY_BYTES ? key : null
}

function tokenFor(key: string): string {
  return createHmac('sha256', Buffer.from(key, 'base64url')).update(TOKEN_CONTEXT).digest('base64url')
}

function same(a: string, b: string): boolean {
  const left = Buffer.from(a)
  const right = Buffer.from(b)
  return left.length === right.length && timingSafeEqual(left, right)
}

export class LinkStore {
  private readonly records: RecordStore

  constructor(records: RecordStore) {
    this.records = records
  }

  /** Return this host's stable public link token, creating its signing key once. */
  async token(): Promise<string> {
    const record = await this.records.modifyRecord(LINK_RECORD_KEY, async current =>
      current !== undefined && keyOf(current) !== null ? undefined : freshRecord(),
    )
    const key = record === undefined ? null : keyOf(record)
    if (key === null) throw new Error('trust-device link record could not be initialized')
    return tokenFor(key)
  }

  /** True only for the token derived from the currently stored key. */
  async verify(token: string | null): Promise<boolean> {
    if (!isLinkTokenShape(token)) return false
    const record = await this.records.readRecord(LINK_RECORD_KEY)
    const key = record === undefined ? null : keyOf(record)
    return key !== null && same(tokenFor(key), token)
  }

  /** Replace the key: every previously issued link stops working immediately. */
  async rotate(): Promise<void> {
    await this.records.modifyRecord(LINK_RECORD_KEY, async () => freshRecord())
  }
}
