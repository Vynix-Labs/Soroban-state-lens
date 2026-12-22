import { expect, it } from 'vitest'
import { makeContractDataFixture } from '../network/ledgerEntryFixtures'
import { canonicalWatchlistKey } from '../../routes/contracts/$contractId/-canonicalWatchlistKey'

it('copies only canonical ledger keys belonging to the contract', () => {
  const fixture = makeContractDataFixture('counter')
  expect(canonicalWatchlistKey(fixture.contractId, fixture.keyXdr)).toBe(fixture.keyXdr)
  expect(canonicalWatchlistKey(fixture.contractId, 'legacy path')).toBeNull()
  expect(canonicalWatchlistKey('other', fixture.keyXdr)).toBeNull()
})
