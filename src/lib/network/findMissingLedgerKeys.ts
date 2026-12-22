import type { LedgerEntry } from '../../store/types'

export function findMissingLedgerKeys(
  requested: Array<string>,
  entries: Array<Pick<LedgerEntry, 'key' | 'canonicalKey'>>,
): Array<string> {
  const returned = new Set(entries.map((entry) => entry.canonicalKey ?? entry.key))
  return requested.filter((key) => !returned.has(key))
}
