import { describe, expect, it } from 'vitest'
import { exportSnapshotDiff } from '../lib/diff/exportSnapshotDiff'
import { hydrateSnapshots, serializeSnapshots } from '../store/snapshotPersistence'
import type { ContractSnapshot } from '../store/types'

describe('snapshot source', () => {
  it('preserves fixture and live labels in exports after reload', () => {
    const base: ContractSnapshot = {
      id: 'a', contractId: 'contract', timestamp: 1, ledgerSequence: 2, ledgerData: {},
    }
    const snapshots: Array<ContractSnapshot> = [
      { ...base, source: 'fixture' }, { ...base, id: 'b', source: 'live' }, base,
    ]
    const serialized = serializeSnapshots({ testnet: { contract: snapshots } })
    const restored = hydrateSnapshots(serialized.testnet).contract
    expect(restored.map((snapshot) => snapshot.source)).toEqual(['fixture', 'live', undefined])
    const exported = exportSnapshotDiff(restored[0], restored[1])
    expect(exported.prevSnapshot.source).toBe('fixture')
    expect(exported.nextSnapshot.source).toBe('live')
  })
})
