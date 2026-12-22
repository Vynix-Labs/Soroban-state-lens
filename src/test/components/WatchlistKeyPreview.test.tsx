import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { WatchlistKeyPreview } from '../../components/global/WatchlistKeyPreview'
import { decodeScVal } from '../../lib/decoder'
import { makeContractDataFixture } from '../network/ledgerEntryFixtures'

vi.mock('../../lib/decoder', () => ({ decodeScVal: vi.fn() }))

it('shows a formatted symbol beside the raw key', async () => {
  vi.mocked(decodeScVal).mockResolvedValue({ kind: 'primitive', scType: 'symbol', value: 'counter', path: [], raw: { switch: 'ScvSymbol' } })
  const { keyXdr } = makeContractDataFixture('counter')
  render(<WatchlistKeyPreview keyPath={keyXdr} />)
  expect(await screen.findByText('counter')).toBeTruthy()
  expect(screen.getByText(keyXdr)).toBeTruthy()
})

it('keeps an unparseable legacy key visible', () => {
  render(<WatchlistKeyPreview keyPath="legacy key" />)
  expect(screen.getByText('legacy key')).toBeTruthy()
})
