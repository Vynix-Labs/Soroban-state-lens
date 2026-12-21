import { describe, expect, it } from 'vitest'
import { buildExplorerShareUrl } from '../../lib/network/buildExplorerShareUrl'

describe('buildExplorerShareUrl', () => {
  it('includes only the Explorer query', () => {
    const url = new URL(buildExplorerShareUrl('https://app.example', '/contracts/C/explorer', {
      keys: 'a,b', mode: 'live',
    }))
    expect(url.origin).toBe('https://app.example')
    expect(url.searchParams.toString()).toBe('keys=a%2Cb&mode=live')
  })
})
