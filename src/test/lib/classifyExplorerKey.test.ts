import { expect, it } from 'vitest'
import { classifyExplorerKey } from '../../lib/validation/classifyExplorerKey'
import { makeAccountFixture, makeContractDataFixture } from '../network/ledgerEntryFixtures'

it('classifies current, foreign and unsupported footprint keys', () => {
  const storage = makeContractDataFixture('counter')
  const account = makeAccountFixture()
  expect(classifyExplorerKey(storage.keyXdr, storage.contractId)).toEqual({ eligible: true, key: storage.keyXdr })
  expect(classifyExplorerKey(storage.keyXdr, 'other')).toEqual({ eligible: false, reason: 'Belongs to another contract' })
  expect(classifyExplorerKey(account.keyXdr, storage.contractId)).toEqual({ eligible: false, reason: 'Not a contract storage key' })
  expect(classifyExplorerKey('invalid', storage.contractId).eligible).toBe(false)
})
