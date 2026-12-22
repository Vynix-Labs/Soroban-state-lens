import { describe, expect, it } from 'vitest'
import { makeContractDataFixture } from '../network/ledgerEntryFixtures'
import { watchlistExplorerTarget } from '../../routes/contracts/$contractId/-watchlistExplorerTarget'

describe('watchlist Explorer navigation', () => {
  it('opens the saved canonical key only for its own contract', () => {
    const fixture = makeContractDataFixture('counter')
    expect(watchlistExplorerTarget(fixture.contractId, fixture.keyXdr)).toEqual({
      params: { contractId: fixture.contractId }, search: { keys: fixture.keyXdr, mode: 'live' },
    })
    expect(watchlistExplorerTarget('another-contract', fixture.keyXdr)).toBeNull()
    expect(watchlistExplorerTarget(fixture.contractId, 'invalid')).toBeNull()
  })
})
