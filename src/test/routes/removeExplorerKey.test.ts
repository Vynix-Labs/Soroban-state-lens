import { describe, expect, it } from 'vitest'
import { removeExplorerKey, validateExplorerSearch } from '../../routes/contracts/$contractId/-validateExplorerSearch'

describe('removing requested keys', () => {
  it('keeps only the remaining key in the reloadable search', () => {
    const keys = removeExplorerKey(' first,second,first ', 'first')
    expect(validateExplorerSearch({ keys, mode: 'live' })).toEqual({
      keys: 'second',
      mode: 'live',
    })
  })

  it('clears the query when the last key is removed', () => {
    expect(removeExplorerKey('first', 'first')).toBe('')
  })
})
