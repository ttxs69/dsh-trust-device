// In-memory stand-in for DSH's CredentialProvider record half. Mutations are
// serialized like the real service, and records are cloned so a test cannot keep
// a live reference into storage.
import type { RecordStore, StoredRecord } from '../src/link.ts'

export function memoryCredentials() {
  const records = new Map<string, StoredRecord>()
  const clone = (record: StoredRecord | undefined) => (record === undefined ? undefined : structuredClone(record))
  let tail: Promise<void> = Promise.resolve()
  const store: RecordStore = {
    async readRecord(key) {
      return clone(records.get(key))
    },
    async modifyRecord(key, mutate) {
      let result: StoredRecord | undefined
      const run = tail.then(async () => {
        const next = await mutate(clone(records.get(key)))
        if (next !== undefined) records.set(key, next)
        result = clone(records.get(key))
      })
      tail = run.then(
        () => undefined,
        () => undefined,
      )
      await run
      return result
    },
  }
  return { store, records }
}
