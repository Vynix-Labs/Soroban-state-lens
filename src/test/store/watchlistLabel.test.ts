import { expect, it } from 'vitest'
import { sanitizeWatchlist } from '../../store/persistence'
import { normalizeWatchlistLabel } from '../../store/watchlistLabel'

it('restores trimmed labels and accepts legacy pins', () => {
  const item = { contractId: 'contract', keyPath: 'key', timestamp: 1 }
  expect(sanitizeWatchlist({ contract: [{ ...item, label: '  Counter  ' }] }).contract[0].label).toBe('Counter')
  expect(sanitizeWatchlist({ contract: [item] }).contract[0]).toEqual(item)
  expect(normalizeWatchlistLabel('x'.repeat(80))).toHaveLength(60)
})
