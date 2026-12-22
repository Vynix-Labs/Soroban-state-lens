import { expect, it } from 'vitest'
import { buildFootprintExport } from '../../lib/network/buildFootprintExport'

it('exports identities and ordered footprint keys without transaction XDR', () => {
  expect(
    buildFootprintExport('contract', 'read', 'testnet', 12, [
      { keyPath: 'a', type: 'Read-only' },
      { keyPath: 'b', type: 'Read-write' },
    ]),
  ).toEqual({
    contractId: 'contract',
    functionName: 'read',
    networkId: 'testnet',
    ledger: 12,
    readOnly: ['a'],
    readWrite: ['b'],
  })
})
