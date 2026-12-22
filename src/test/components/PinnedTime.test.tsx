import { render } from '@testing-library/react'
import { expect, it } from 'vitest'
import { PinnedTime } from '../../components/global/PinnedTime'

it('exposes the same instant as the localized pin date', () => {
  const timestamp = Date.parse('2026-01-02T03:04:05.000Z')
  const { container } = render(<PinnedTime timestamp={timestamp} />)
  const time = container.querySelector('time')
  expect(time?.dateTime).toBe('2026-01-02T03:04:05.000Z')
  expect(time?.textContent).toBe(new Date(timestamp).toLocaleString())
})
