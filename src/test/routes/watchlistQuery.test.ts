import { expect, it } from 'vitest'
import { makeContractDataFixture } from '../network/ledgerEntryFixtures'
import { watchlistQuery } from '../../routes/contracts/$contractId/-watchlistQuery'

it('deduplicates valid keys and reports skipped pins', () => {
  const fixture = makeContractDataFixture('counter')
  expect(watchlistQuery(fixture.contractId, [fixture.keyXdr, 'invalid', fixture.keyXdr])).toEqual({
    keys: [fixture.keyXdr], skipped: 2,
  })
})
