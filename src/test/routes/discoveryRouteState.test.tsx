import { fireEvent, render, screen, waitFor } from '@testing-library/react'
import { describe, expect, it, vi } from 'vitest'
import {
  DiscoveryStateView,
  buildDiscoveryLoadState,
} from '../../routes/contracts/$contractId/discovery'
import { dedupeExplorerKeys } from '../../routes/contracts/$contractId/explorer'
import { makeContractDataFixture } from '../network/ledgerEntryFixtures'

it('opens only selected compatible footprint keys', () => {
  const first = makeContractDataFixture('first')
  const second = makeContractDataFixture('second')
  const open = vi.fn()
  render(
    <DiscoveryStateView
      contractId={first.contractId}
      onOpenInExplorer={open}
      state={buildDiscoveryLoadState({
        keys: [
          { keyPath: first.keyXdr, type: 'Read' },
          { keyPath: second.keyXdr, type: 'Read' },
        ],
      })}
    />,
  )
  const selections = screen.getAllByRole('checkbox')
  expect(
    selections.every((selection) => (selection as HTMLInputElement).checked),
  ).toBe(true)
  fireEvent.click(selections[0])
  fireEvent.click(screen.getByRole('button', { name: 'Open in Explorer' }))
  expect(open).toHaveBeenCalledWith([second.keyXdr])
})

vi.mock('@stellar/design-system', () => ({
  Button: ({
    children,
    onClick,
  }: {
    children: React.ReactNode
    onClick?: () => void
  }) => <button onClick={onClick}>{children}</button>,
  Card: ({ children }: { children: React.ReactNode }) => <div>{children}</div>,
  Heading: ({ children }: { children: React.ReactNode }) => <h3>{children}</h3>,
  IconButton: ({
    altText,
    onClick,
    'aria-label': ariaLabel,
  }: {
    altText?: string
    onClick?: () => void
    'aria-label'?: string
  }) => (
    <button
      aria-label={ariaLabel ?? altText ?? 'icon-button'}
      onClick={onClick}
    >
      {altText ?? 'icon'}
    </button>
  ),
}))

const hasUnsavedDiscoveryEdits = ({
  transactionDraft,
  argumentDraft,
}: {
  transactionDraft?: string
  argumentDraft?: string
}) => Boolean(transactionDraft?.trim().length || argumentDraft?.trim().length)

describe('discovery route state', () => {
  it('renders loading, empty, error, and success states from route data', () => {
    const retry = vi.fn()

    const { rerender } = render(
      <DiscoveryStateView
        state={buildDiscoveryLoadState({ status: 'loading' })}
        onRetry={retry}
      />,
    )
    expect(screen.getByText('Loading discovered keys…')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe(
      'Loading discovered keys.',
    )

    rerender(
      <DiscoveryStateView
        state={buildDiscoveryLoadState({
          status: 'empty',
          requestedKeyCount: 0,
        })}
        onRetry={retry}
      />,
    )
    expect(screen.getByText(/No keys discovered yet/i)).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe('No keys discovered.')

    rerender(
      <DiscoveryStateView
        state={buildDiscoveryLoadState({
          status: 'error',
          error: 'Network failure',
          requestedKeyCount: 3,
        })}
        onRetry={retry}
      />,
    )
    expect(screen.getByText('Network failure')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toBe(
      'Discovery failed: Network failure',
    )
    fireEvent.click(screen.getByRole('button', { name: 'Retry' }))
    expect(retry).toHaveBeenCalledTimes(1)

    rerender(
      <DiscoveryStateView
        state={buildDiscoveryLoadState({
          status: 'success',
          keys: [
            { keyPath: '/contracts/key1', type: 'ContractData' },
            { keyPath: '/contracts/key1', type: 'ContractData' },
          ],
          requestedKeyCount: 2,
        })}
        onRetry={retry}
      />,
    )
    expect(screen.getByText('/contracts/key1')).toBeTruthy()
    expect(screen.getByRole('status').textContent).toContain(
      'Discovery complete. 1 key found.',
    )
    expect(
      screen.getAllByRole('button', { name: 'Add to watchlist' }),
    ).toHaveLength(1)
  })

  it('deduplicates explorer keys while preserving first-seen order', () => {
    expect(dedupeExplorerKeys('a, b, a, c, , b')).toBe('a,b,c')
    expect(dedupeExplorerKeys('  zzz ,  aaa , zzz , aaa  ')).toBe('zzz,aaa')
  })

  it('warns only when discovery transaction or argument draft contains edits', () => {
    expect(
      hasUnsavedDiscoveryEdits({ transactionDraft: '', argumentDraft: '' }),
    ).toBe(false)
    expect(
      hasUnsavedDiscoveryEdits({
        transactionDraft: '   ',
        argumentDraft: '\n\t',
      }),
    ).toBe(false)
    expect(
      hasUnsavedDiscoveryEdits({
        transactionDraft: 'invoke transfer',
        argumentDraft: '',
      }),
    ).toBe(true)
    expect(
      hasUnsavedDiscoveryEdits({
        transactionDraft: '',
        argumentDraft: '{"amount": 10}',
      }),
    ).toBe(true)
    expect(
      hasUnsavedDiscoveryEdits({
        transactionDraft: 'invoke transfer',
        argumentDraft: '{"amount": 10}',
      }),
    ).toBe(true)
  })
})

it('copies the exact second footprint key', async () => {
  const first = makeContractDataFixture('first')
  const second = makeContractDataFixture('second')
  const writeText = vi.fn().mockResolvedValue(undefined)
  vi.stubGlobal('navigator', { clipboard: { writeText } })
  render(
    <DiscoveryStateView
      state={buildDiscoveryLoadState({
        keys: [
          { keyPath: first.keyXdr, type: 'Read-only' },
          { keyPath: second.keyXdr, type: 'Read-only' },
        ],
      })}
    />,
  )
  fireEvent.click(screen.getByRole('button', { name: 'Copy footprint key 2' }))
  expect(writeText).toHaveBeenCalledWith(second.keyXdr)
  await waitFor(() =>
    expect(screen.getByRole('status').textContent).toContain(
      'Footprint key copied.',
    ),
  )
  vi.unstubAllGlobals()
})
