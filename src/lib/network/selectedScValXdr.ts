import { xdr } from '@stellar/stellar-sdk'
import { extractContractValueXdr } from './decodeLedgerEntry'

/** Resolve a displayed value using the same row IDs as the Explorer tree. */
export function selectedScValXdr(entryXdr: string, rootId: string, rowId: string): string | undefined {
  const value = extractContractValueXdr(entryXdr)
  if (!value.supported || (rowId !== rootId && !rowId.startsWith(rootId + '.'))) return undefined
  try {
    let current = xdr.ScVal.fromXDR(value.valueXdr, 'base64')
    for (const segment of rowId === rootId ? [] : rowId.slice(rootId.length + 1).split('.')) {
      const vector = /^item-(\d+)$/.exec(segment)
      const map = /^entry-(\d+)-(key|value)$/.exec(segment)
      if (vector && current.switch().name === 'scvVec') {
        const next = current.vec()?.at(Number(vector[1]))
        if (!next) return undefined
        current = next
      } else if (map && current.switch().name === 'scvMap') {
        const entry = current.map()?.at(Number(map[1]))
        if (!entry) return undefined
        current = map[2] === 'key' ? entry.key() : entry.val()
      } else return undefined
    }
    return current.toXDR('base64')
  } catch {
    return undefined
  }
}
