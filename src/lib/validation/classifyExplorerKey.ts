import { resolveContractDataLedgerKey } from './resolveLedgerKey'

export function classifyExplorerKey(key: string, contractId: string): { eligible: true; key: string } | { eligible: false; reason: string } {
  const result = resolveContractDataLedgerKey(key)
  if (!result.ok) return { eligible: false, reason: result.reason === 'NOT_CONTRACT_DATA' ? 'Not a contract storage key' : 'Invalid ledger key' }
  if (result.contractId !== contractId) return { eligible: false, reason: 'Belongs to another contract' }
  return { eligible: true, key: result.canonicalKey }
}
