import { expect, it } from 'vitest'
import { filterWatchlist } from '../../store/filterWatchlist'

it('filters labels and keys without changing the original order', () => {
  const pins = [{ keyPath: 'abc', label: 'Counter' }, { keyPath: 'def' }]
  expect(filterWatchlist(pins, 'COUN')).toEqual([pins[0]])
  expect(filterWatchlist(pins, 'EF')).toEqual([pins[1]])
  expect(filterWatchlist(pins, '')).toEqual(pins)
})
