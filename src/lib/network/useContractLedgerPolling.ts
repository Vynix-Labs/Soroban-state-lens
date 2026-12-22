import { useEffect, useRef } from 'react'
import { isSampleContractId } from '../demoContract'
import { startLedgerHeadPoll } from './ledgerPoller'

interface UseContractLedgerPollingParams {
  contractId: string
  keys: Array<string>
  rpcUrl: string
  refreshActiveKeys: () => Promise<void>
  paused?: boolean
}

export function useContractLedgerPolling({
  contractId,
  keys,
  rpcUrl,
  refreshActiveKeys,
  paused = false,
}: UseContractLedgerPollingParams): void {
  const pausedRef = useRef(paused)
  useEffect(() => {
    pausedRef.current = paused
  }, [paused])

  useEffect(() => {
    if (isSampleContractId(contractId)) {
      return
    }

    let hasObservedInitialLedger = false
    const stop = startLedgerHeadPoll({
      rpcConfig: { url: rpcUrl, timeout: 10000 },
      onLedgerChange: () => {
        if (!hasObservedInitialLedger) {
          hasObservedInitialLedger = true
          return
        }

        if (!pausedRef.current && keys.length > 0) {
          void refreshActiveKeys()
        }
      },
    })

    return stop
  }, [contractId, keys, refreshActiveKeys, rpcUrl])
}
