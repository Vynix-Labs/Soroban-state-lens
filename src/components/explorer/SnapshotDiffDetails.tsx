import { diffSnapshotEntries } from '../../lib/diff/diffSnapshotEntries'
import { formatStorageKeyPreview } from '../../lib/format/formatStorageKeyPreview'
import type { ContractSnapshot } from '../../store/types'
import type { Node } from '../../types/node'

function preview(value: unknown): string {
  if (value === null || typeof value !== 'object' || !('kind' in value)) return String(value)
  const kinds = ['primitive', 'address', 'vec', 'map', 'error', 'unsupported', 'truncated', 'cycle']
  if (typeof value.kind !== 'string' || !kinds.includes(value.kind)) return 'Value unavailable'
  try {
    return formatStorageKeyPreview(value as Node)
  } catch {
    return 'Value unavailable'
  }
}

export function SnapshotDiffDetails({ from, to }: { from: ContractSnapshot; to: ContractSnapshot }) {
  const rows = diffSnapshotEntries(from.ledgerData, to.ledgerData).filter((row) => row.status !== 'unchanged')
  return (
    <section aria-label="Changed snapshot values" className="max-h-48 overflow-y-auto space-y-2">
      {rows.map((row) => (
        <details key={row.key} className="text-xs">
          <summary className="cursor-pointer">{row.status} <code className="break-all">{row.key}</code></summary>
          <dl className="pl-3 space-y-1">
            <dt>Before</dt>
            <dd>{Object.hasOwn(from.ledgerData, row.key) ? preview(from.ledgerData[row.key].value) : 'Absent'}</dd>
            <dt>After</dt>
            <dd>{Object.hasOwn(to.ledgerData, row.key) ? preview(to.ledgerData[row.key].value) : 'Absent'}</dd>
          </dl>
        </details>
      ))}
    </section>
  )
}
