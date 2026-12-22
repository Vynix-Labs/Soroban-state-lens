import type { FlattenTreeRoot } from './flatTreeRow'

export type DurabilityFilter = 'All' | 'Persistent' | 'Temporary'

export function filterTreeRoots(
  roots: Array<FlattenTreeRoot>,
  filter: DurabilityFilter,
): Array<FlattenTreeRoot> {
  return filter === 'All' ? roots : roots.filter((root) => root.durability === filter)
}
