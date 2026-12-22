import { act, renderHook } from '@testing-library/react'
import { afterEach, describe, expect, it, vi } from 'vitest'
import * as ledgerPoller from '../../lib/network/ledgerPoller'
import { useContractLedgerPolling } from '../../lib/network/useContractLedgerPolling'
import { SAMPLE_CONTRACT_ID } from '../../lib/demoContract'

describe('useContractLedgerPolling', () => {
  afterEach(() => {
    vi.restoreAllMocks()
  })

  it('reloads keys on ledger advances and cleans up across contract/network changes', () => {
    const stop = vi.fn()
    const start = vi
      .spyOn(ledgerPoller, 'startLedgerHeadPoll')
      .mockReturnValue(stop)
    const refreshActiveKeys = vi.fn().mockResolvedValue(undefined)
    const keys = ['encoded-key']
    const initialProps = {
      contractId: 'C123',
      keys,
      rpcUrl: 'https://rpc-one.example',
      refreshActiveKeys,
    }

    const { rerender, unmount } = renderHook(
      (props) => useContractLedgerPolling(props),
      { initialProps },
    )

    expect(start).toHaveBeenCalledWith({
      rpcConfig: { url: initialProps.rpcUrl, timeout: 10000 },
      onLedgerChange: expect.any(Function),
    })

    const onLedgerChange = start.mock.calls[0][0].onLedgerChange
    act(() => onLedgerChange(100))
    expect(refreshActiveKeys).not.toHaveBeenCalled()
    act(() => onLedgerChange(101))
    expect(refreshActiveKeys).toHaveBeenCalledTimes(1)

    rerender({ ...initialProps, contractId: 'C456' })
    expect(stop).toHaveBeenCalledTimes(1)
    expect(start).toHaveBeenCalledTimes(2)

    rerender({ ...initialProps, rpcUrl: 'https://rpc-two.example' })
    expect(stop).toHaveBeenCalledTimes(2)
    expect(start).toHaveBeenCalledTimes(3)

    unmount()
    expect(stop).toHaveBeenCalledTimes(3)
  })

  it('keeps polling the head while entry refresh is paused', () => {
    const start = vi.spyOn(ledgerPoller, 'startLedgerHeadPoll').mockReturnValue(vi.fn())
    const refreshActiveKeys = vi.fn().mockResolvedValue(undefined)
    const initialProps = {
      contractId: 'C123', keys: ['key'], rpcUrl: 'https://rpc.example',
      refreshActiveKeys, paused: true,
    }
    const { rerender } = renderHook((props) => useContractLedgerPolling(props), { initialProps })
    const onLedgerChange = start.mock.calls[0][0].onLedgerChange
    act(() => onLedgerChange(100))
    act(() => onLedgerChange(101))
    expect(refreshActiveKeys).not.toHaveBeenCalled()
    rerender({ ...initialProps, paused: false })
    act(() => onLedgerChange(102))
    expect(refreshActiveKeys).toHaveBeenCalledTimes(1)
    expect(start).toHaveBeenCalledTimes(1)
  })

  it('does not start live RPC polling for the local demo contract', () => {
    const start = vi.spyOn(ledgerPoller, 'startLedgerHeadPoll')
    const refreshActiveKeys = vi.fn().mockResolvedValue(undefined)

    const { unmount } = renderHook(() =>
      useContractLedgerPolling({
        contractId: SAMPLE_CONTRACT_ID,
        keys: ['demo-key'],
        rpcUrl: 'https://rpc-one.example',
        refreshActiveKeys,
      }),
    )

    expect(start).not.toHaveBeenCalled()
    expect(refreshActiveKeys).not.toHaveBeenCalled()
    unmount()
    expect(start).not.toHaveBeenCalled()
  })
})
