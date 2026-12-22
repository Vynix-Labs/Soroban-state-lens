import { useEffect, useMemo, useState } from 'react'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { Button, Card, Heading } from '@stellar/design-system'
import { VirtualizedTreeList } from '../../../components/explorer/VirtualizedTreeList'
import { LoadingSkeleton } from '../../../components/explorer/LoadingSkeleton'
import { LocalDemoNotice } from '../../../components/explorer/LocalDemoNotice'
import {
  collectExpandableNodeIds,
  flattenTree,
} from '../../../lib/tree/flattenTree'
import { buildExplorerShareUrl } from '../../../lib/network/buildExplorerShareUrl'
import { filterTreeRoots } from '../../../lib/tree/filterTreeRoots'
import { MAX_LEDGER_ENTRY_KEYS } from '../../../lib/network/getLedgerEntries'
import { findMissingLedgerKeys } from '../../../lib/network/findMissingLedgerKeys'
import { useContractLedgerPolling } from '../../../lib/network/useContractLedgerPolling'
import {
  DEMO_COUNTER_ENTRY_KEY,
  DEMO_COUNTER_NEXT_VALUE,
  readDemoCounterValue,
} from '../../../lib/demo/demoLedgerEntries'
import { isSampleContractId } from '../../../lib/demoContract'
import { resolveContractDataLedgerKey } from '../../../lib/validation/resolveLedgerKey'
import { ContractLoadStatus } from '../../../store/types'
import { useLensStore, useSnapshots } from '../../../store/lensStore'
import { validateContractRouteParam } from './-validateContractRouteParam'
import { addExplorerKey, dedupeExplorerKeys, removeExplorerKey, validateExplorerSearch } from './-validateExplorerSearch'
import type { DurabilityFilter } from '../../../lib/tree/filterTreeRoots'
import type { LedgerEntry } from '../../../store/types'
import type { FlattenTreeRoot } from '../../../lib/tree/flatTreeRow'
import type { Node } from '../../../types/node'

export { dedupeExplorerKeys } from './-validateExplorerSearch'

const EMPTY_EXPANDED_NODES: Array<string> = []
export const DEMO_COUNTER_HINT_STORAGE_KEY =
  'ssl.demo-counter-hint-dismissed.v1'

export function ContractLoadStatusAnnouncement({
  status,
  error,
  ledgerEntryCount,
}: {
  status: ContractLoadStatus
  error: string | null
  ledgerEntryCount: number
}) {
  const announcement =
    status === ContractLoadStatus.LOADING
      ? 'Loading contract data.'
      : status === ContractLoadStatus.EMPTY
        ? 'No contract data found.'
        : status === ContractLoadStatus.ERROR
          ? `Failed to load contract data. ${error || 'Unknown error.'}`
          : status === ContractLoadStatus.SUCCESS
            ? `Contract data loaded. ${ledgerEntryCount} ledger entr${ledgerEntryCount === 1 ? 'y' : 'ies'} found.`
            : ''

  return (
    <p role="status" aria-live="polite" aria-atomic="true" className="sr-only">
      {announcement}
    </p>
  )
}

export function resolveSelectedKeyPath(
  selectedKeyPath: string | null,
  rows: Array<{ id?: string; keyPath?: string }>,
): string | null {
  if (!selectedKeyPath) {
    return null
  }

  return rows.some(
    (row) => row.id === selectedKeyPath || row.keyPath === selectedKeyPath,
  )
    ? selectedKeyPath
    : null
}

function isNodeLike(value: unknown): value is Node {
  return (
    typeof value === 'object' &&
    value !== null &&
    'kind' in value &&
    typeof (value as { kind: unknown }).kind === 'string'
  )
}

export function DecodeFallbackList({
  entries,
}: {
  entries: Array<LedgerEntry>
}) {
  if (entries.length === 0) {
    return null
  }

  return (
    <Card>
      <section
        aria-label="Undecoded entries"
        className="space-y-4 border-t border-border-dark pt-4"
      >
        <Heading
          size="sm"
          as="h3"
          className="text-text-muted uppercase tracking-widest text-[11px] font-bold"
        >
          Entries not decoded
        </Heading>
        <ul className="space-y-3">
          {entries.map((entry) => (
            <li key={entry.key} className="space-y-2">
              <p className="text-sm text-text-muted break-words">
                {entry.decodeErrorReason || 'Decoder worker failed'}
              </p>
              <code className="block rounded bg-surface-dark p-3 text-xs font-mono text-text-secondary break-all">
                {entry.rawXdr || 'Raw XDR is not available for this entry.'}
              </code>
            </li>
          ))}
        </ul>
      </section>
    </Card>
  )
}

export const Route = createFileRoute('/contracts/$contractId/explorer')({
  component: ContractExplorer,
  validateSearch: (search: Record<string, unknown>) => {
    const validated = validateExplorerSearch(search)
    return { ...validated, keys: dedupeExplorerKeys(validated.keys) }
  },
  beforeLoad: ({ params }) => {
    const result = validateContractRouteParam(params.contractId)
    if (!result.ok) {
      throw redirect({ to: '/' })
    }
    return {
      normalizedContractId: result.contractId,
    }
  },
})

function ContractExplorer() {
  const { contractId } = Route.useParams()
  const { normalizedContractId } = Route.useRouteContext()
  const search = Route.useSearch()
  const navigate = Route.useNavigate()
  const isDemoExplorer =
    search.mode === 'demo' && isSampleContractId(contractId)

  const setActiveContractId = useLensStore((state) => state.setActiveContractId)
  const setContractLoadStatus = useLensStore(
    (state) => state.setContractLoadStatus,
  )
  const setContractLoadError = useLensStore(
    (state) => state.setContractLoadError,
  )
  const loadContract = useLensStore((state) => state.loadContract)
  const loadDemoContract = useLensStore((state) => state.loadDemoContract)
  const advanceDemoCounter = useLensStore((state) => state.advanceDemoCounter)
  const refreshActiveKeys = useLensStore((state) => state.refreshActiveKeys)
  const contractLoadStatus = useLensStore((state) => state.contractLoadStatus)
  const contractLoadError = useLensStore((state) => state.contractLoadError)
  const contractLoadErrorCode = useLensStore(
    (state) => state.contractLoadErrorCode,
  )
  const contractLoadAttemptCount = useLensStore(
    (state) => state.contractLoadAttemptCount,
  )
  const rpcUrl = useLensStore((state) => state.networkConfig.rpcUrl)
  const expandedNodes = useLensStore(
    (state) =>
      state.expandedNodesByContract[normalizedContractId] ??
      EMPTY_EXPANDED_NODES,
  )
  const toggleExpandedForContract = useLensStore(
    (state) => state.toggleExpandedForContract,
  )
  const expandAllForContract = useLensStore(
    (state) => state.expandAllForContract,
  )
  const collapseAllForContract = useLensStore(
    (state) => state.collapseAllForContract,
  )
  const selectedKeyPath = useLensStore((state) => state.selectedKeyPath)
  const setSelectedKeyPath = useLensStore((state) => state.setSelectedKeyPath)
  const clearSelectedKeyPath = useLensStore(
    (state) => state.clearSelectedKeyPath,
  )

  const ledgerData = useLensStore((state) => state.ledgerData)
  const currentLedgerSequence = useLensStore(
    (state) => state.currentLedgerSequence,
  )
  const connectionHead = useLensStore((state) => state.latestLedgerSequence)
  const ledgerEntries = useMemo(() => {
    const entries = Object.values(ledgerData).filter(
      (entry) => entry.contractId === contractId,
    )
    return entries.sort((a, b) => a.key.localeCompare(b.key))
  }, [ledgerData, contractId])
  const decodeFallbackEntries = useMemo(
    () => ledgerEntries.filter((entry) => entry.decodeErrorReason),
    [ledgerEntries],
  )

  const snapshots = useSnapshots(contractId)
  const addSnapshot = useLensStore((state) => state.addSnapshot)
  const [shareStatus, setShareStatus] = useState('')
  const [captureStatus, setCaptureStatus] = useState<string | null>(null)
  const [durabilityFilter, setDurabilityFilter] = useState<DurabilityFilter>('All')
  const [refreshPaused, setRefreshPaused] = useState(false)
  const [manualKeyInput, setManualKeyInput] = useState('')
  const [manualKeyError, setManualKeyError] = useState<string | null>(null)
  const [showDemoCounterHint, setShowDemoCounterHint] = useState(false)

  const handleCaptureSnapshot = () => {
    if (ledgerEntries.length === 0) {
      setCaptureStatus(
        'No snapshot captured: the current contract query returned no entries.',
      )
      return
    }
    const entriesDict: Record<string, (typeof ledgerEntries)[0]> = {}
    ledgerEntries.forEach((entry) => {
      entriesDict[entry.key] = entry
    })
    const label = `Snapshot #${snapshots.length + 1}`
    addSnapshot(contractId, entriesDict, currentLedgerSequence, label)
    setCaptureStatus(`Captured ${label}.`)
  }

  const isDemoMode = search.mode === 'demo' && isSampleContractId(contractId)

  useEffect(() => {
    if (!isDemoMode) {
      setShowDemoCounterHint(false)
      return
    }

    try {
      setShowDemoCounterHint(
        window.localStorage.getItem(DEMO_COUNTER_HINT_STORAGE_KEY) !== 'true',
      )
    } catch {
      setShowDemoCounterHint(true)
    }
  }, [isDemoMode])

  const demoCounterEntry = ledgerEntries.find(
    (entry) => entry.key === DEMO_COUNTER_ENTRY_KEY,
  )
  const demoCounterAdvanced =
    readDemoCounterValue(demoCounterEntry) === DEMO_COUNTER_NEXT_VALUE

  const handleAdvanceDemoCounter = () => {
    const advanced = advanceDemoCounter(contractId)
    setCaptureStatus(
      advanced
        ? 'Demo counter advanced from 42 to 43. Capture another snapshot to compare.'
        : 'Demo counter is already at 43.',
    )
  }

  const keys = useMemo(
    () => dedupeExplorerKeys(search.keys).split(',').filter(Boolean),
    [search.keys],
  )

  const handleCopyShareLink = async () => {
    try {
      const link = buildExplorerShareUrl(window.location.origin, window.location.pathname, search)
      await navigator.clipboard.writeText(link)
      setShareStatus('Explorer link copied.')
    } catch {
      setShareStatus('Could not copy the Explorer link.')
    }
  }
  const missingKeys = useMemo(
    () => findMissingLedgerKeys(keys, ledgerEntries),
    [keys, ledgerEntries],
  )

  const handleAddManualKey = (event: React.FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    setManualKeyError(null)

    const resolution = resolveContractDataLedgerKey(manualKeyInput)
    if (!resolution.ok) {
      setManualKeyError(
        'Enter a valid base64 contract-data ledger key for this contract.',
      )
      return
    }

    if (resolution.contractId !== normalizedContractId) {
      setManualKeyError(
        'This key belongs to a different contract. Enter a key for the contract shown above.',
      )
      return
    }

    const nextKeys = addExplorerKey(keys, resolution.canonicalKey, MAX_LEDGER_ENTRY_KEYS)
    if (nextKeys === null) {
      setManualKeyError('The requested key limit has been reached. Remove a key first.')
      return
    }
    setManualKeyInput('')
    void navigate({
      to: '/contracts/$contractId/explorer',
      params: { contractId },
      search: { keys: nextKeys, mode: 'live' },
    })
  }

  useContractLedgerPolling({ contractId, keys, rpcUrl, refreshActiveKeys, paused: refreshPaused })

  const treeRoots = useMemo<Array<FlattenTreeRoot>>(
    () =>
      ledgerEntries.flatMap((entry) => {
        if (!isNodeLike(entry.value)) {
          return []
        }

        return [
          {
            id: entry.key,
            label: entry.displayKey ?? entry.displayName ?? entry.key,
            canonicalKey: entry.canonicalKey,
            durability: entry.durability,
            ledgerType: entry.type,
            node: entry.value,
            expired: entry.expired,
          },
        ]
      }),
    [ledgerEntries],
  )

  const visibleRoots = useMemo(
    () => filterTreeRoots(treeRoots, isDemoMode ? 'All' : durabilityFilter),
    [treeRoots, isDemoMode, durabilityFilter],
  )

  const flatRows = useMemo(
    () => flattenTree(visibleRoots, expandedNodes),
    [expandedNodes, visibleRoots],
  )

  const expandableNodeIds = useMemo(
    () => collectExpandableNodeIds(visibleRoots),
    [visibleRoots],
  )

  const handleExpandAll = () => {
    expandAllForContract(normalizedContractId, expandableNodeIds)
  }

  const handleCollapseAll = () => {
    collapseAllForContract(normalizedContractId)
  }

  useEffect(() => {
    const nextSelection = resolveSelectedKeyPath(selectedKeyPath, flatRows)
    if (selectedKeyPath !== nextSelection) {
      clearSelectedKeyPath()
    }
  }, [clearSelectedKeyPath, flatRows, selectedKeyPath])

  useEffect(() => {
    setActiveContractId(contractId)

    // Demo mode hydrates the local counter fixture instead of reading RPC.
    if (isDemoMode) {
      loadDemoContract(contractId)
      return
    }

    if (keys.length === 0) {
      setContractLoadError(null)
      setContractLoadStatus(ContractLoadStatus.EMPTY)
      return
    }

    void loadContract(contractId, keys, search.mode)
  }, [
    contractId,
    isDemoMode,
    keys,
    search.mode,
    loadContract,
    loadDemoContract,
    setActiveContractId,
    setContractLoadError,
    setContractLoadStatus,
  ])

  const errorRetryButtonId = 'contract-explorer-retry'

  useEffect(() => {
    if (contractLoadStatus === ContractLoadStatus.ERROR) {
      document.getElementById(errorRetryButtonId)?.focus()
    }
  }, [contractLoadStatus, errorRetryButtonId])

  const handleRetry = () => {
    if (keys.length === 0) {
      setContractLoadError(null)
      setContractLoadStatus(ContractLoadStatus.EMPTY)
      return
    }

    void loadContract(contractId, keys, search.mode)
  }

  const handleReturnToSearch = () => {
    void navigate({ to: '/' })
  }

  const handleActivateRow = (keyPath: string) => {
    setSelectedKeyPath(keyPath)
    void navigate({
      to: '/contracts/$contractId/inspect/$keyPath',
      params: { contractId, keyPath },
      search: { keys: search.keys, mode: search.mode },
    })
  }

  const handleDismissDemoCounterHint = () => {
    setShowDemoCounterHint(false)
    try {
      window.localStorage.setItem(DEMO_COUNTER_HINT_STORAGE_KEY, 'true')
    } catch {
      // The hint remains dismissed for this session even if storage is unavailable.
    }
  }

  const handleInspectDemoCounter = () => {
    handleDismissDemoCounterHint()
    handleActivateRow(DEMO_COUNTER_ENTRY_KEY)
  }

  return (
    <div className="flex flex-col gap-6 p-6 lg:p-10 max-w-6xl mx-auto w-full">
      <ContractLoadStatusAnnouncement
        status={contractLoadStatus}
        error={contractLoadError}
        ledgerEntryCount={ledgerEntries.length}
      />
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border-dark pb-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <span className="px-2 py-0.5 rounded bg-primary/20 text-primary text-[10px] font-bold uppercase tracking-wider font-mono">
              Contract
            </span>
          </div>
          <Heading size="lg" as="h1" className="font-mono break-all text-white">
            {normalizedContractId || contractId}
          </Heading>
        </div>

        <div className="flex items-center gap-3 shrink-0">
          {contractLoadStatus === ContractLoadStatus.SUCCESS && (
            <Button
              variant="primary"
              size="sm"
              onClick={handleCaptureSnapshot}
              disabled={ledgerEntries.length === 0}
            >
              Capture Snapshot
            </Button>
          )}
          {isDemoMode && (
            <Button
              variant="secondary"
              size="sm"
              onClick={handleAdvanceDemoCounter}
              disabled={demoCounterAdvanced}
            >
              Demo: counter 42 → 43
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={() => void handleCopyShareLink()}>
            Copy share link
          </Button>
          {!isDemoMode && (
            <Button
              variant="secondary"
              size="sm"
              aria-pressed={refreshPaused}
              onClick={() => setRefreshPaused((paused) => !paused)}
            >
              {refreshPaused ? 'Resume auto refresh' : 'Pause auto refresh'}
            </Button>
          )}
          <Button variant="secondary" size="sm" onClick={handleRetry}>
            Retry Load
          </Button>
        </div>
      </header>

      {shareStatus && <p role="status">{shareStatus}</p>}
      {search.mode === 'live' && keys.length > 0 && (
        <section aria-label="Requested ledger keys" className="space-y-2">
          <Heading size="sm" as="h2">Requested keys</Heading>
          <p>{keys.length} of {MAX_LEDGER_ENTRY_KEYS} unique keys requested.</p>
          <ul className="space-y-1">
            {keys.map((key, index) => (
              <li key={key} className="flex items-center gap-3">
                <code className="min-w-0 break-all text-xs">{key}</code>
                <button
                  type="button"
                  aria-label={`Remove requested key ${index + 1}`}
                  className="text-sm text-primary hover:underline"
                  onClick={() => {
                    void navigate({
                      to: '/contracts/$contractId/explorer',
                      params: { contractId },
                      search: { keys: removeExplorerKey(search.keys, key), mode: search.mode },
                    })
                  }}
                >
                  Remove
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {!isDemoMode &&
        (contractLoadStatus === ContractLoadStatus.SUCCESS ||
          contractLoadStatus === ContractLoadStatus.EMPTY) &&
        missingKeys.length > 0 && (
          <section aria-label="Keys missing from RPC response" className="space-y-2">
            <Heading size="sm" as="h2">Keys missing from RPC response</Heading>
            <ul className="space-y-1">
              {missingKeys.map((key) => <li key={key}><code className="break-all text-xs">{key}</code></li>)}
            </ul>
          </section>
        )}

            {!isDemoMode && (
              <form onSubmit={handleAddManualKey} className="space-y-2">
                <label
                  htmlFor="manual-contract-data-key"
                  className="block text-text-muted text-xs"
                >
                  Add one contract-data ledger key
                </label>
                <p className="text-xs text-text-muted">{keys.length} of {MAX_LEDGER_ENTRY_KEYS} unique keys requested. Remove a key to add another at the limit.</p>
                <div className="flex gap-2">
                  <input
                    id="manual-contract-data-key"
                    aria-label="Contract-data ledger key"
                    value={manualKeyInput}
                    onChange={(event) => {
                      setManualKeyInput(event.target.value)
                      if (manualKeyError) setManualKeyError(null)
                    }}
                    className="min-w-0 flex-1 rounded-md border border-border-dark bg-background-dark px-3 py-2 text-xs font-mono text-white"
                    placeholder="Base64 ledger key XDR"
                    type="text"
                  />
                  <Button type="submit" variant="primary" size="sm">
                    Load key
                  </Button>
                </div>
                {manualKeyError && (
                  <p role="alert" className="text-red-400 text-xs">
                    {manualKeyError}
                  </p>
                )}
              </form>
            )}
      {captureStatus && (
        <p role="status" aria-live="polite" className="text-text-muted text-sm">
          {captureStatus}
        </p>
      )}

      {isSampleContractId(contractId) && <LocalDemoNotice />}

      {contractLoadStatus === ContractLoadStatus.LOADING && <LoadingSkeleton />}

      {contractLoadStatus === ContractLoadStatus.EMPTY && (
        <Card>
          <div className="p-6 space-y-3">
            <Heading size="sm" as="h3" className="text-white">
              {isDemoExplorer
                ? 'Demo Data Unavailable'
                : 'No Contract Data Found'}
            </Heading>
            <p className="text-text-muted text-sm">
              {isDemoExplorer
                ? 'The local demo dataset returned no entries for the requested keys. Retry the sample or return to search.'
                : `The current contract query completed, but no ledger entries were returned for ${keys.length} requested key${keys.length === 1 ? '' : 's'}.`}
            </p>
            {isDemoExplorer && (
              <Button
                variant="secondary"
                size="sm"
                onClick={handleReturnToSearch}
              >
                Return to search
              </Button>
            )}
          </div>
        </Card>
      )}

      {contractLoadStatus === ContractLoadStatus.ERROR && (
        <Card>
          <div className="p-6 space-y-4 border border-red-500/20 bg-red-500/5 rounded-xl">
            <Heading size="sm" as="h3" className="text-red-300">
              {isDemoExplorer
                ? 'Unable to Load Demo Data'
                : 'Failed To Load Contract Data'}
            </Heading>
            <p className="text-text-muted text-sm">
              {isDemoExplorer
                ? `The local demo dataset is missing or invalid. ${contractLoadError || 'Try again or return to search.'}`
                : contractLoadError ||
                  'An unknown error occurred while loading.'}
            </p>
            {contractLoadErrorCode !== null && (
              <p className="text-text-muted text-xs">
                RPC error code: {contractLoadErrorCode}
              </p>
            )}
            {contractLoadAttemptCount !== null && (
              <p className="text-text-muted text-xs">
                Request attempts: {contractLoadAttemptCount}
              </p>
            )}
            <div>
              <Button
                id={errorRetryButtonId}
                variant="secondary"
                size="sm"
                onClick={handleRetry}
              >
                Retry
              </Button>
              {isDemoExplorer && (
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleReturnToSearch}
                  className="ml-2"
                >
                  Return to search
                </Button>
              )}
            </div>
          </div>
        </Card>
      )}

      {contractLoadStatus === ContractLoadStatus.SUCCESS &&
        showDemoCounterHint && (
          <Card>
            <div className="p-6 space-y-4">
              <Heading size="sm" as="h3">
                Try the counter row
              </Heading>
              <p className="text-sm text-text-muted">
                Find the counter row, then inspect it to see the demo value.
              </p>
              <div className="flex gap-2">
                <Button
                  variant="secondary"
                  size="sm"
                  onClick={handleInspectDemoCounter}
                >
                  Inspect counter
                </Button>
                <Button
                  variant="tertiary"
                  size="sm"
                  onClick={handleDismissDemoCounterHint}
                >
                  Dismiss hint
                </Button>
              </div>
            </div>
          </Card>
        )}

      {contractLoadStatus === ContractLoadStatus.SUCCESS && (
        <Card>
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-4 flex-wrap">
              <Heading
                size="sm"
                as="h3"
                className="text-text-muted uppercase tracking-widest text-[11px] font-bold"
              >
                Explorer Rows ({flatRows.length})
              </Heading>

              {expandableNodeIds.length > 0 ? (
                <div className="flex items-center gap-2">
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleExpandAll}
                  >
                    Expand all
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={handleCollapseAll}
                  >
                    Collapse all
                  </Button>
                </div>
              ) : null}
            </div>

            {!isDemoMode && (
              <label className="flex items-center gap-2 text-sm">
                Durability
                <select
                  value={durabilityFilter}
                  onChange={(event) => setDurabilityFilter(event.currentTarget.value as DurabilityFilter)}
                  className="rounded border border-border-dark bg-surface-dark px-2 py-1"
                >
                  <option value="All">All</option>
                  <option value="Persistent">Persistent</option>
                  <option value="Temporary">Temporary</option>
                </select>
              </label>
            )}
            {!isDemoMode && (
              <p className="text-sm text-text-muted">
                Entry read ledger: {currentLedgerSequence > 0 ? currentLedgerSequence : 'Unavailable'}
                {' · '}Connection head: {connectionHead ?? 'Unavailable'}
              </p>
            )}

            {flatRows.length === 0 ? (
              <p className="text-text-muted text-sm">
                {treeRoots.length > 0 && durabilityFilter !== 'All' && !isDemoMode
                  ? 'No tree rows match this durability filter.'
                  : 'No decodable tree rows are available for this contract response.'}
              </p>
            ) : (
              <VirtualizedTreeList
                rows={flatRows}
                expandedNodeIds={expandedNodes}
                onToggleExpand={(nodeId) =>
                  toggleExpandedForContract(normalizedContractId, nodeId)
                }
                selectedRowId={selectedKeyPath}
                onActivateRow={(row) => handleActivateRow(row.keyPath)}
              />
            )}

            <DecodeFallbackList entries={decodeFallbackEntries} />
          </div>
        </Card>
      )}
    </div>
  )
}
