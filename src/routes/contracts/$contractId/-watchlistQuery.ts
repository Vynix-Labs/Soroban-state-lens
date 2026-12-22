import { MAX_LEDGER_ENTRY_KEYS } from '../../../lib/network/getLedgerEntries'
import { resolveContractDataLedgerKey } from '../../../lib/validation/resolveLedgerKey'

export function watchlistQuery(contractId: string, paths: Array<string>) {
  const keys = new Set<string>()
  let skipped = 0
  for (const path of paths) {
    const result = resolveContractDataLedgerKey(path)
    if (!result.ok || result.contractId !== contractId || keys.has(result.canonicalKey) || keys.size >= MAX_LEDGER_ENTRY_KEYS) {
      skipped++
    } else {
      keys.add(result.canonicalKey)
    }
  }
  return { keys: [...keys], skipped }
}
