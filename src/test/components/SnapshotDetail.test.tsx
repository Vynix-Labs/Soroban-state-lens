import { render, screen } from '@testing-library/react'
import { describe, expect, it } from 'vitest'
import { SnapshotDetail } from '../../components/explorer/SnapshotDetail'
import type { ContractSnapshot } from '../../store/types'

describe('SnapshotDetail', () => {
  it('renders the saved capture', () => {
    const snapshot: ContractSnapshot = {
      id: 'capture', contractId: 'C1', timestamp: 1, ledgerSequence: 42, label: 'Saved',
      ledgerData: {
        key: {
          key: 'key', contractId: 'C1', type: 'ContractData', lastModifiedLedger: 1,
          displayKey: 'Captured key',
          value: { kind: 'primitive', path: [], scType: 'u32', value: 7, raw: { switch: 'ScvU32' } },
        },
      },
    }
    render(<SnapshotDetail snapshot={snapshot} />)
    expect(screen.getByText('Captured key')).toBeTruthy()
    expect(screen.getByText('Read-only capture at ledger 42')).toBeTruthy()
  })
})
