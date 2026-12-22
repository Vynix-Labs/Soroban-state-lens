import { describe, expect, it } from 'vitest'
import {
  dedupeExplorerKeys,
  validateExplorerSearch,
} from '../../routes/contracts/$contractId/-validateExplorerSearch'

describe('Explorer search', () => {
  it('retains distinct requested keys in order', () => {
    expect(dedupeExplorerKeys(' first,second,first, ,second ')).toBe(
      'first,second',
    )
  })

  it('falls back safely when the query is absent or malformed', () => {
    expect(validateExplorerSearch({ keys: 42 })).toEqual({
      keys: '',
      mode: 'live',
    })
  })
})
