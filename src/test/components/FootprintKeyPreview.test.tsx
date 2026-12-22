import { render, screen } from '@testing-library/react'
import { expect, it, vi } from 'vitest'
import { FootprintKeyPreview } from '../../components/discovery/FootprintKeyPreview'
import { decodeScVal } from '../../lib/decoder'
import { makeAccountFixture, makeContractDataFixture } from '../network/ledgerEntryFixtures'

vi.mock('../../lib/decoder', () => ({ decodeScVal: vi.fn() }))

it('shows a storage name and keeps unsupported keys readable', async () => {
  vi.mocked(decodeScVal).mockResolvedValue({ kind: 'primitive', scType: 'symbol', value: 'counter', path: [], raw: { switch: 'ScvSymbol' } })
  const storage = makeContractDataFixture('counter')
  const account = makeAccountFixture()
  render(<><FootprintKeyPreview keyPath={storage.keyXdr} /><FootprintKeyPreview keyPath={account.keyXdr} /></>)
  expect(await screen.findByText('counter')).toBeTruthy()
  expect(screen.getByText(account.keyXdr)).toBeTruthy()
  expect(screen.getByText(storage.keyXdr)).toBeTruthy()
})
