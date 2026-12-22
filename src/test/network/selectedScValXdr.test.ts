import { xdr } from '@stellar/stellar-sdk'
import { expect, it } from 'vitest'
import { selectedScValXdr } from '../../lib/network/selectedScValXdr'
import { makeContractDataFixture } from './ledgerEntryFixtures'

it('copies the selected value as ScVal and preserves the separate ledger entry', () => {
  const child = xdr.ScVal.scvU32(42)
  const fixture = makeContractDataFixture('key', xdr.ScVal.scvVec([child]))
  expect(selectedScValXdr(fixture.entryXdr, 'root', 'root.item-0')).toBe(child.toXDR('base64'))
  expect(xdr.ScVal.fromXDR(selectedScValXdr(fixture.entryXdr, 'root', 'root')!, 'base64').switch().name).toBe('scvVec')
  expect(selectedScValXdr(fixture.entryXdr, 'root', 'root.item-2')).toBeUndefined()
})
