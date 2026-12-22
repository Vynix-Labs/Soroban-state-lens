import { useCallback, useEffect, useMemo, useRef, useState } from 'react'
import { createFileRoute, redirect, useBlocker } from '@tanstack/react-router'
import { Button, Card, Heading, IconButton } from '@stellar/design-system'
import { buildFootprintExport } from '../../../lib/network/buildFootprintExport'
import { InvocationArguments } from '../../../components/discovery/InvocationArguments'
import { FootprintKeyPreview } from '../../../components/discovery/FootprintKeyPreview'
import { decodeInvocationPreview } from '../../../lib/network/decodeInvocationPreview'
import { normalizeFootprintKeys } from '../../../lib/network/normalizeFootprintKeys'
import { MAX_LEDGER_ENTRY_KEYS } from '../../../lib/network/getLedgerEntries'
import { simulateTransaction } from '../../../lib/network/simulateTransaction'
import { isFunctionName } from '../../../lib/validation/isFunctionName'
import { resolveContractDataLedgerKey } from '../../../lib/validation/resolveLedgerKey'
import { classifyExplorerKey } from '../../../lib/validation/classifyExplorerKey'
import { useLensStore } from '../../../store/lensStore'
import { validateContractRouteParam } from './-validateContractRouteParam'

export type DiscoveryLoadStatus = 'loading' | 'empty' | 'error' | 'success'

export interface DiscoveredKey {
  keyPath: string
  type: string
}

export interface DiscoveryLoadState {
  status: DiscoveryLoadStatus
  keys: Array<DiscoveredKey>
  error: string | null
  requestedKeyCount: number
}

export interface DiscoveryInputState {
  transaction: string
  arguments: string
}

export function hasUnsavedDiscoveryInput(
  inputState: DiscoveryInputState,
  functionName: string,
): boolean {
  return (
    functionName.trim() !== '' ||
    inputState.transaction.trim() !== '' ||
    inputState.arguments.trim() !== ''
  )
}

export function dedupeDiscoveryKeys(
  keys: Array<DiscoveredKey> | undefined,
): Array<DiscoveredKey> {
  const seen = new Set<string>()
  return (keys ?? []).filter((item) => {
    if (typeof item.keyPath !== 'string' || item.keyPath.length === 0) {
      return false
    }
    if (seen.has(item.keyPath)) {
      return false
    }
    seen.add(item.keyPath)
    return true
  })
}

export function buildDiscoveryLoadState(
  partial: Partial<DiscoveryLoadState> = {},
): DiscoveryLoadState {
  const keys = dedupeDiscoveryKeys(partial.keys)
  const requestedKeyCount =
    typeof partial.requestedKeyCount === 'number'
      ? partial.requestedKeyCount
      : keys.length

  return {
    status: partial.status ?? (keys.length === 0 ? 'empty' : 'success'),
    keys,
    error: partial.error ?? null,
    requestedKeyCount,
  }
}

export function DiscoveryStateView({
  state,
  onRetry,
  onPinKey,
  onOpenInExplorer,
  contractId,
  emptyMessage,
}: {
  state: DiscoveryLoadState
  onRetry?: () => void
  onPinKey?: (keyPath: string) => void
  onOpenInExplorer?: (keys: Array<string>) => void
  contractId?: string
  emptyMessage?: string
}) {
  const handleRetry = useCallback(() => {
    onRetry?.()
  }, [onRetry])

  const [copyFeedback, setCopyFeedback] = useState('')
  const copyKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key)
      setCopyFeedback('Footprint key copied.')
    } catch {
      setCopyFeedback('Could not copy the footprint key.')
    }
  }
  const keys = useMemo(() => dedupeDiscoveryKeys(state.keys), [state.keys])
  const [excluded, setExcluded] = useState<Set<string>>(() => new Set())
  useEffect(() => {
    setExcluded(new Set())
  }, [state.keys])
  const compatible = useMemo(
    () =>
      keys.filter(({ keyPath }) => {
        return !contractId
          ? resolveContractDataLedgerKey(keyPath).ok
          : classifyExplorerKey(keyPath, contractId).eligible
      }),
    [keys, contractId],
  )
  const selected = compatible.filter(({ keyPath }) => !excluded.has(keyPath))
  const eligibility = useMemo(
    () =>
      new Map(
        keys.map(({ keyPath }) => [
          keyPath,
          contractId ? classifyExplorerKey(keyPath, contractId) : null,
        ]),
      ),
    [keys, contractId],
  )

  if (state.status === 'loading') {
    return (
      <>
        <p
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
        >
          Loading discovered keys.
        </p>
        <Card>
          <div className="p-6 space-y-4">
            <Heading
              size="sm"
              as="h3"
              className="text-text-muted uppercase tracking-widest text-[11px] font-bold"
            >
              Loading discovered keys…
            </Heading>
            <div className="space-y-3">
              {Array.from({ length: 4 }).map((_, idx) => (
                <div
                  key={idx}
                  className="h-10 rounded bg-white/5 border border-border-dark animate-pulse"
                />
              ))}
            </div>
          </div>
        </Card>
      </>
    )
  }

  if (state.status === 'empty') {
    const requestCount = state.requestedKeyCount
    return (
      <>
        <p
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
        >
          No keys discovered.
        </p>
        <Card>
          <div className="p-6 space-y-3">
            <Heading size="sm" as="h3" className="text-white">
              No keys discovered yet
            </Heading>
            <p className="text-text-muted text-sm">
              {emptyMessage ??
                (requestCount === 0
                  ? 'No keys were requested for discovery.'
                  : `${requestCount} requested key${requestCount === 1 ? '' : 's'} produced no discoverable results.`)}
            </p>
          </div>
        </Card>
      </>
    )
  }

  if (state.status === 'error') {
    return (
      <>
        <p
          role="status"
          aria-live="polite"
          aria-atomic="true"
          className="sr-only"
        >
          Discovery failed:{' '}
          {state.error ?? 'An unknown error occurred while discovering keys.'}
        </p>
        <Card>
          <div className="p-6 space-y-4 border border-red-500/20 bg-red-500/5 rounded-xl">
            <Heading size="sm" as="h3" className="text-red-300">
              Discovery failed
            </Heading>
            <p className="text-text-muted text-sm">
              {state.error ??
                'An unknown error occurred while discovering keys.'}
            </p>
            {onRetry && (
              <div>
                <Button variant="secondary" size="sm" onClick={handleRetry}>
                  Retry
                </Button>
              </div>
            )}
          </div>
        </Card>
      </>
    )
  }

  return (
    <>
      <p
        role="status"
        aria-live="polite"
        aria-atomic="true"
        className="sr-only"
      >
        Discovery complete. {keys.length} key{keys.length === 1 ? '' : 's'}{' '}
        found. {copyFeedback}
      </p>
      <div className="space-y-4">
        <Heading
          size="sm"
          as="h2"
          className="text-text-muted uppercase tracking-widest text-[11px] font-bold"
        >
          Discovered Keys
        </Heading>

        {keys.length > 0 && onOpenInExplorer ? (
          <Button
            variant="secondary"
            size="sm"
            disabled={
              !selected.length || selected.length > MAX_LEDGER_ENTRY_KEYS
            }
            onClick={() =>
              onOpenInExplorer(selected.map(({ keyPath }) => keyPath))
            }
          >
            Open in Explorer
          </Button>
        ) : null}
        {selected.length > MAX_LEDGER_ENTRY_KEYS && (
          <p role="status">Select at most {MAX_LEDGER_ENTRY_KEYS} keys.</p>
        )}

        <div className="grid gap-3">
          {keys.length > 0 ? (
            keys.map((item, idx) => (
              <Card key={`${item.keyPath}-${idx}`}>
                <div className="p-4 flex items-center justify-between gap-4">
                  <div className="flex-1 min-w-0">
                    {compatible.some((key) => key.keyPath === item.keyPath) && (
                      <label>
                        <input
                          type="checkbox"
                          checked={!excluded.has(item.keyPath)}
                          onChange={(event) => {
                            const checked = event.target.checked
                            setExcluded((previous) => {
                              const next = new Set(previous)
                              if (checked) next.delete(item.keyPath)
                              else next.add(item.keyPath)
                              return next
                            })
                          }}
                        />{' '}
                        Open in Explorer
                      </label>
                    )}
                    <FootprintKeyPreview keyPath={item.keyPath} />
                    <div className="text-xs text-text-muted mt-1">
                      {item.type}
                    </div>
                    {eligibility.get(item.keyPath)?.eligible === false && (
                      <p className="text-xs text-text-muted">
                        {
                          (eligibility.get(item.keyPath) as { reason: string })
                            .reason
                        }
                      </p>
                    )}
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <IconButton
                      icon="pin"
                      altText="Add to watchlist"
                      onClick={() => onPinKey?.(item.keyPath)}
                      aria-label="Add to watchlist"
                    />
                  </div>
                  <button
                    type="button"
                    aria-label={'Copy footprint key ' + (idx + 1)}
                    onClick={() => void copyKey(item.keyPath)}
                  >
                    Copy key
                  </button>
                </div>
              </Card>
            ))
          ) : (
            <div className="text-center py-8 text-text-muted">
              No keys discovered yet
            </div>
          )}
        </div>
      </div>
    </>
  )
}

export const Route = createFileRoute('/contracts/$contractId/discovery')({
  beforeLoad({ params }) {
    const result = validateContractRouteParam(params.contractId)
    if (!result.ok) {
      throw redirect({ to: '/' })
    }

    return {
      normalizedContractId: result.contractId,
    }
  },
  component: DiscoveryRoute,
})

export function DiscoveryRoute() {
  const { contractId } = Route.useParams()
  const { normalizedContractId } = Route.useRouteContext()
  const navigate = Route.useNavigate()
  const addToWatchlist = useLensStore((state) => state.addToWatchlist)
  const [functionName, setFunctionName] = useState('')
  const [submittedDraft, setSubmittedDraft] = useState<{
    functionName: string
    transaction: string
    arguments: string
  } | null>(null)
  const [inputState, setInputState] = useState<DiscoveryInputState>({
    transaction: '',
    arguments: '',
  })
  const { transaction } = inputState
  const decodedInvocation = useMemo(
    () => decodeInvocationPreview(transaction),
    [transaction],
  )
  const [attemptedSubmit, setAttemptedSubmit] = useState(false)
  const [watchlistFeedback, setWatchlistFeedback] = useState('')
  const [simulatedFunction, setSimulatedFunction] = useState('')
  const [simulatedLedger, setSimulatedLedger] = useState<number | null>(null)
  const [resourceFee, setResourceFee] = useState<string | null>(null)
  const activeRequest = useRef<AbortController | null>(null)
  const [state, setState] = useState(() =>
    buildDiscoveryLoadState({ status: 'empty', requestedKeyCount: 0 }),
  )
  const isSubmitting = state.status === 'loading'

  const matchesSubmittedDraft =
    submittedDraft?.functionName === functionName &&
    submittedDraft.transaction === inputState.transaction &&
    submittedDraft.arguments === inputState.arguments
  const hasUnsavedInput =
    hasUnsavedDiscoveryInput(inputState, functionName) && !matchesSubmittedDraft

  useBlocker({
    shouldBlockFn: () =>
      hasUnsavedInput &&
      !window.confirm('You have unsaved discovery input. Leave this page?'),
    enableBeforeUnload: () => hasUnsavedInput,
  })

  useEffect(
    () => () => {
      activeRequest.current?.abort()
      activeRequest.current = null
    },
    [],
  )

  useEffect(
    () =>
      useLensStore.subscribe((next, previous) => {
        const current = next.networkConfig
        const prior = previous.networkConfig
        if (
          current.networkId === prior.networkId &&
          current.networkPassphrase === prior.networkPassphrase &&
          current.rpcUrl === prior.rpcUrl
        )
          return

        activeRequest.current?.abort()
        activeRequest.current = null
        setSimulatedFunction('')
        setSimulatedLedger(null)
        setWatchlistFeedback('')
        setState(
          buildDiscoveryLoadState({ status: 'empty', requestedKeyCount: 0 }),
        )
      }),
    [],
  )

  const resolvedFunctionName = functionName.trim()
    ? functionName.trim()
    : decodedInvocation.ok
      ? decodedInvocation.preview.functionName
      : ''
  const functionNameMismatch =
    functionName.trim().length > 0 &&
    decodedInvocation.ok &&
    functionName.trim() !== decodedInvocation.preview.functionName
  const functionNameIsValid =
    resolvedFunctionName.length > 0 &&
    isFunctionName(resolvedFunctionName) &&
    !functionNameMismatch
  const functionNameError =
    !functionNameIsValid && (functionName.length > 0 || attemptedSubmit)
      ? functionName.trim()
        ? functionNameMismatch && isFunctionName(functionName.trim())
          ? 'Function name must match the invocation in transaction XDR.'
          : 'Enter a valid Soroban function name (lowercase letters, numbers, and underscores).'
        : 'Enter transaction XDR with a decodable contract function.'
      : null
  const transactionError = attemptedSubmit
    ? transaction.trim() === ''
      ? 'Transaction XDR is required.'
      : !decodedInvocation.ok && decodedInvocation.error === 'invalid_xdr'
        ? 'Enter a valid transaction XDR.'
        : null
    : null

  const handleTransactionChange = (value: string) => {
    if (value !== transaction) {
      activeRequest.current?.abort()
      activeRequest.current = null
      setSimulatedFunction('')
      setSimulatedLedger(null)
      setState(
        buildDiscoveryLoadState({ status: 'empty', requestedKeyCount: 0 }),
      )
    }
    setInputState((previous) => ({ ...previous, transaction: value }))
  }

  const handleArgumentsChange = (value: string) => {
    setInputState((previous) => ({ ...previous, arguments: value }))
  }

  const handlePinKey = (keyPath: string) => {
    const added = addToWatchlist(contractId, keyPath)
    setWatchlistFeedback(
      added ? 'Added to watchlist.' : 'Already in watchlist.',
    )
  }

  const downloadFootprint = () => {
    const network = useLensStore.getState().networkConfig
    const payload = buildFootprintExport(
      normalizedContractId,
      simulatedFunction,
      network.networkId,
      simulatedLedger,
      state.keys,
    )
    const url = URL.createObjectURL(
      new Blob([JSON.stringify(payload, null, 2)], {
        type: 'application/json',
      }),
    )
    const link = document.createElement('a')
    link.href = url
    link.download = 'simulation-footprint.json'
    link.click()
    setTimeout(() => URL.revokeObjectURL(url), 0)
  }

  const handleOpenInExplorer = (keys: Array<string>) => {
    if (state.status !== 'success' || keys.length === 0) return

    void navigate({
      to: '/contracts/$contractId/explorer',
      params: { contractId: normalizedContractId },
      search: {
        keys: [...new Set(keys)].join(','),
        mode: 'live',
      },
    })
  }

  const runSimulation = async (
    requestedFunctionName: string,
    requestedTransaction: string,
  ) => {
    activeRequest.current?.abort()
    activeRequest.current = null
    const invocation = decodeInvocationPreview(requestedTransaction.trim())
    if (!invocation.ok && invocation.error === 'invalid_xdr') {
      setSimulatedFunction('')
      setSimulatedLedger(null)
      setState(
        buildDiscoveryLoadState({
          status: 'error',
          error: 'Enter a valid transaction XDR.',
        }),
      )
      return
    }
    if (
      invocation.ok &&
      invocation.preview.contractId !== normalizedContractId
    ) {
      setSimulatedFunction('')
      setSimulatedLedger(null)
      setState(
        buildDiscoveryLoadState({
          status: 'error',
          error: `Transaction invokes ${invocation.preview.contractId}, but this page is for ${normalizedContractId}.`,
        }),
      )
      return
    }
    if (!invocation.ok && invocation.error === 'unsupported_transaction') {
      setSimulatedFunction('')
      setSimulatedLedger(null)
      setState(
        buildDiscoveryLoadState({
          status: 'error',
          error:
            'Unsupported transaction operation. Discovery requires a single invoke-contract operation.',
        }),
      )
      return
    }

    const controller = new AbortController()
    const network = useLensStore.getState().networkConfig
    activeRequest.current = controller
    setSimulatedFunction('')
    setSimulatedLedger(null)
    setState(buildDiscoveryLoadState({ status: 'loading' }))

    try {
      const result = await simulateTransaction({
        rpcUrl: network.rpcUrl,
        transaction: requestedTransaction.trim(),
        signal: controller.signal,
      })
      const currentNetwork = useLensStore.getState().networkConfig
      if (
        controller.signal.aborted ||
        activeRequest.current !== controller ||
        currentNetwork.networkId !== network.networkId ||
        currentNetwork.networkPassphrase !== network.networkPassphrase ||
        currentNetwork.rpcUrl !== network.rpcUrl
      )
        return

      if (!result.success) {
        setState(
          buildDiscoveryLoadState({
            status: 'error',
            error: result.error ?? 'Simulation failed.',
          }),
        )
        return
      }

      const keys = normalizeFootprintKeys(result).keys.map(
        ({ id, access }) => ({
          keyPath: id,
          type: access === 'read' ? 'Read-only' : 'Read-write',
        }),
      )
      setSubmittedDraft({
        functionName,
        transaction: inputState.transaction,
        arguments: inputState.arguments,
      })
      setSimulatedFunction(requestedFunctionName.trim())
      setSimulatedLedger(result.latestLedger ?? null)
      setResourceFee(result.minResourceFee ?? null)
      setState(
        buildDiscoveryLoadState({
          status: keys.length > 0 ? 'success' : 'empty',
          keys,
          requestedKeyCount: keys.length,
        }),
      )
    } finally {
      if (activeRequest.current === controller) {
        activeRequest.current = null
      }
    }
  }

  const cancelSimulation = () => {
    activeRequest.current?.abort()
    activeRequest.current = null
    setSimulatedFunction('')
    setSimulatedLedger(null)
    setState(buildDiscoveryLoadState({ status: 'empty', requestedKeyCount: 0 }))
  }

  const handleSubmit = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setAttemptedSubmit(true)
    if (!functionNameIsValid || transaction.trim() === '') return
    void runSimulation(resolvedFunctionName, transaction)
  }

  const handleRetry = () => {
    if (functionNameIsValid && transaction.trim() !== '') {
      void runSimulation(resolvedFunctionName, transaction)
    }
  }

  return (
    <div className="flex flex-col gap-6 p-6 lg:p-10 max-w-6xl mx-auto w-full">
      {watchlistFeedback ? (
        <p role="status" aria-live="polite" className="text-sm text-text-muted">
          {watchlistFeedback}
        </p>
      ) : null}
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border-dark pb-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <span className="px-2 py-0.5 rounded bg-primary/20 text-primary text-[10px] font-bold uppercase tracking-wider font-mono">
              Discovery
            </span>
          </div>
          <Heading size="lg" as="h1" className="font-mono break-all text-white">
            {normalizedContractId || contractId}
          </Heading>
          <p className="text-text-secondary leading-relaxed text-sm max-w-2xl">
            Simulate a transaction to discover the contract ledger keys it reads
            and writes.
          </p>
        </div>
      </header>

      <form
        className="space-y-4 border-b border-border-dark pb-6"
        onSubmit={handleSubmit}
      >
        <div className="grid gap-4 md:grid-cols-2">
          <div className="space-y-2">
            <label
              htmlFor="discovery-function-name"
              className="text-sm text-white"
            >
              Function name (optional)
            </label>
            <input
              id="discovery-function-name"
              name="functionName"
              aria-label="Function name"
              value={functionName}
              onChange={(event) => setFunctionName(event.target.value)}
              aria-invalid={functionNameError !== null}
              aria-describedby={
                functionNameError ? 'function-name-error' : undefined
              }
              className="w-full rounded border border-border-dark bg-surface-dark px-3 py-2 text-sm text-white"
              autoComplete="off"
              placeholder="Inferred from transaction XDR when blank"
            />
            {functionNameError && (
              <p
                id="function-name-error"
                className="text-sm text-red-400"
                role="alert"
              >
                {functionNameError}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <label
              htmlFor="discovery-transaction"
              className="text-sm text-white"
            >
              Transaction XDR
            </label>
            <textarea
              id="discovery-transaction"
              name="transaction"
              value={transaction}
              onChange={(event) => handleTransactionChange(event.target.value)}
              aria-invalid={transactionError !== null}
              aria-describedby={
                transactionError ? 'transaction-error' : undefined
              }
              rows={3}
              spellCheck={false}
              className="w-full resize-y rounded border border-border-dark bg-surface-dark px-3 py-2 font-mono text-sm text-white"
            />
            {decodedInvocation.ok ? (
              <div
                className="rounded border border-border-dark bg-surface-dark px-3 py-2 text-xs text-text-muted"
                aria-live="polite"
                data-testid="invocation-preview"
              >
                <span className="font-semibold text-white">Invocation</span>
                <span className="ml-2 font-mono break-all">
                  {decodedInvocation.preview.contractId} ·{' '}
                  {decodedInvocation.preview.functionName}
                </span>
                <InvocationArguments
                  argumentXdr={decodedInvocation.preview.argumentXdr}
                />
              </div>
            ) : null}
            {transactionError && (
              <p
                id="transaction-error"
                className="text-sm text-red-400"
                role="alert"
              >
                {transactionError}
              </p>
            )}
          </div>
          <div className="space-y-2">
            <label htmlFor="discovery-arguments" className="text-sm text-white">
              Arguments (JSON reference)
            </label>
            <textarea
              id="discovery-arguments"
              name="arguments"
              value={inputState.arguments}
              onChange={(event) => handleArgumentsChange(event.target.value)}
              rows={3}
              spellCheck={false}
              aria-describedby="discovery-arguments-help"
              className="w-full resize-y rounded border border-border-dark bg-surface-dark px-3 py-2 font-mono text-sm text-white"
            />
            <p
              id="discovery-arguments-help"
              className="text-xs text-text-muted"
            >
              The simulation reads arguments from the transaction XDR.
            </p>
          </div>
        </div>
        <div className="flex items-center gap-3">
          <Button
            type="submit"
            variant="primary"
            size="sm"
            disabled={isSubmitting}
          >
            {isSubmitting ? 'Simulating…' : 'Simulate transaction'}
          </Button>
          {isSubmitting && (
            <Button
              type="button"
              variant="secondary"
              size="sm"
              onClick={cancelSimulation}
            >
              Cancel
            </Button>
          )}
        </div>
      </form>

      {simulatedFunction &&
      (state.status === 'success' || state.status === 'empty') ? (
        <div className="flex flex-wrap items-center gap-3">
          <Heading size="sm" as="h2" className="font-mono text-white">
            {simulatedFunction}
          </Heading>
          {resourceFee !== null && (
            <span>Minimum resource fee: {resourceFee} stroops</span>
          )}
          {simulatedLedger !== null ? (
            <span
              data-testid="simulation-ledger"
              className="text-sm text-text-muted"
            >
              Ledger{' '}
              <span className="font-mono text-white">#{simulatedLedger}</span>
            </span>
          ) : null}
        </div>
      ) : null}

      {simulatedFunction &&
        (state.status === 'success' || state.status === 'empty') && (
          <Button
            type="button"
            variant="secondary"
            size="sm"
            onClick={downloadFootprint}
          >
            Download footprint JSON
          </Button>
        )}

      <DiscoveryStateView
        contractId={normalizedContractId}
        state={state}
        onRetry={handleRetry}
        onPinKey={handlePinKey}
        onOpenInExplorer={handleOpenInExplorer}
        emptyMessage={
          simulatedFunction
            ? 'No keys found in the transaction footprint.'
            : undefined
        }
      />
    </div>
  )
}
