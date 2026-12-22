import { useMemo, useState } from 'react'
import { flattenTree } from '../../lib/tree/flattenTree'
import { VirtualizedTreeList } from './VirtualizedTreeList'
import type { FlattenTreeRoot } from '../../lib/tree/flatTreeRow'
import type { ContractSnapshot } from '../../store/types'
import type { Node } from '../../types/node'

function isDecodedNode(value: unknown): value is Node {
  return typeof value === 'object' && value !== null && 'kind' in value &&
    typeof value.kind === 'string' &&
    ['primitive', 'address', 'vec', 'map', 'error', 'unsupported', 'truncated', 'cycle'].includes(value.kind)
}

export function SnapshotDetail({ snapshot }: { snapshot: ContractSnapshot }) {
  const [expanded, setExpanded] = useState<Array<string>>([])
  const roots = useMemo<Array<FlattenTreeRoot>>(
    () => Object.values(snapshot.ledgerData).flatMap((entry) => isDecodedNode(entry.value) ? [{
      id: entry.key, label: entry.displayKey ?? entry.displayName ?? entry.key,
      node: entry.value, durability: entry.durability, canonicalKey: entry.canonicalKey,
      ledgerType: entry.type,
    }] : []),
    [snapshot],
  )
  const rows = useMemo(() => flattenTree(roots, expanded), [roots, expanded])
  return (
    <section aria-label="Snapshot details" className="space-y-2">
      <h3 className="text-sm font-medium text-white">{snapshot.label ?? 'Snapshot details'}</h3>
      <p className="text-xs text-text-muted">Read-only capture at ledger {snapshot.ledgerSequence}</p>
      {rows.length ? (
        <VirtualizedTreeList rows={rows} expandedNodeIds={expanded}
          onToggleExpand={(id) => setExpanded((current) =>
            current.includes(id) ? current.filter((item) => item !== id) : [...current, id])} />
      ) : <p className="text-sm text-text-muted">No decoded entries in this capture.</p>}
    </section>
  )
}
