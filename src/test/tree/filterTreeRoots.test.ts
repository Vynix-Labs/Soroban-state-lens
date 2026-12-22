import { describe, expect, it } from 'vitest'
import { filterTreeRoots } from '../../lib/tree/filterTreeRoots'
import type { FlattenTreeRoot } from '../../lib/tree/flatTreeRow'

describe('filterTreeRoots', () => {
  const node = { kind: 'primitive' as const, scType: 'u32' as const, value: 1, path: [], raw: { switch: 'ScvU32' } }
  const roots: Array<FlattenTreeRoot> = [
    { id: 'p', label: 'p', durability: 'Persistent', node },
    { id: 't', label: 't', durability: 'Temporary', node },
    { id: 'i', label: 'i', durability: 'Instance', node },
  ]

  it('filters roots by durability without changing the source', () => {
    expect(filterTreeRoots(roots, 'Persistent').map((root) => root.id)).toEqual(['p'])
    expect(filterTreeRoots(roots, 'Temporary').map((root) => root.id)).toEqual(['t'])
    expect(filterTreeRoots(roots, 'All')).toHaveLength(3)
    expect(roots).toHaveLength(3)
  })
})
