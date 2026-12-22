import { expect, it } from 'vitest'
import { nextWatchlistFocusKey } from '../../routes/contracts/$contractId/-watchlistFocus'

it('chooses the next, previous or empty state after removal', () => {
  expect(nextWatchlistFocusKey(['a', 'b', 'c'], 'b')).toBe('c')
  expect(nextWatchlistFocusKey(['a', 'b'], 'b')).toBe('a')
  expect(nextWatchlistFocusKey(['a'], 'a')).toBeNull()
})
