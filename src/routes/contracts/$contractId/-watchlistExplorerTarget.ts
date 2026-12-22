import { resolveContractDataLedgerKey } from '../../../lib/validation/resolveLedgerKey'

export function watchlistExplorerTarget(contractId: string, keyPath: string) {
  const resolved = resolveContractDataLedgerKey(keyPath)
  if (!resolved.ok || resolved.contractId !== contractId) return null
  return { params: { contractId }, search: resolved.search }
}
