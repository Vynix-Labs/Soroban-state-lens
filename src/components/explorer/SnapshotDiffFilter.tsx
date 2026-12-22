import { useMemo, useState } from 'react'
import { diffSnapshotEntries } from '../../lib/diff/diffSnapshotEntries'
import type { SnapshotEntryDiffStatus } from '../../lib/diff/diffSnapshotEntries'
import type { ContractSnapshot } from '../../store/types'

export function SnapshotDiffFilter({ from, to }: { from: ContractSnapshot; to: ContractSnapshot }) {
  const [status, setStatus] = useState<SnapshotEntryDiffStatus | 'all'>('all')
  const rows = useMemo(() => diffSnapshotEntries(from.ledgerData, to.ledgerData), [from, to])
  const visible = status === 'all' ? rows : rows.filter((row) => row.status === status)
  return (
    <section aria-label="Snapshot diff rows" className="space-y-2">
      <label className="text-xs">Change type{' '}
        <select value={status} onChange={(event) => setStatus(event.target.value as typeof status)}>
          {['all', 'created', 'deleted', 'modified', 'unchanged'].map((value) => <option key={value}>{value}</option>)}
        </select>
      </label>
      <ul className="max-h-48 overflow-y-auto text-xs">
        {visible.map((row) => <li key={row.key}>{row.status} <code className="break-all">{row.key}</code></li>)}
      </ul>
    </section>
  )
}
