import { resolveContractDataLedgerKey } from '../../../lib/validation/resolveLedgerKey'

export function canonicalWatchlistKey(contractId: string, keyPath: string): string | null {
  const result = resolveContractDataLedgerKey(keyPath)
  return result.ok && result.contractId === contractId ? result.canonicalKey : null
}
