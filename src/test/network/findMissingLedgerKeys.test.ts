import { describe, expect, it } from 'vitest'
import { findMissingLedgerKeys } from '../../lib/network/findMissingLedgerKeys'

describe('findMissingLedgerKeys', () => {
  it('compares requested XDR with returned canonical keys', () => {
    expect(findMissingLedgerKeys(['a', 'b'], [{ key: 'stored-a', canonicalKey: 'a' }])).toEqual(['b'])
  })
})
