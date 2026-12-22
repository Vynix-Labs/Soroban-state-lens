import { expect, it } from 'vitest'
import { addExplorerKey } from '../../routes/contracts/$contractId/-validateExplorerSearch'

it('keeps duplicates and rejects distinct keys at the limit', () => {
  expect(addExplorerKey(['a', 'b'], 'a', 2)).toBe('a,b')
  expect(addExplorerKey(['a', 'b'], 'c', 2)).toBeNull()
})
