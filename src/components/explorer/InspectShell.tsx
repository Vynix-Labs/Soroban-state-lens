import { useEffect, useMemo, useRef, useState } from 'react'
import { Button, Card, Heading, IconButton } from '@stellar/design-system'
import { Link } from '@tanstack/react-router'
import { formatStorageKeyPreview } from '../../lib/format/formatStorageKeyPreview'
import { isSampleContractId } from '../../lib/demoContract'
import { rawInspectorFields } from '../../lib/spec/rawInspectorFields'
import { structSchemaFields } from '../../lib/spec/structSchemaFields'
import { resolveStructFieldRows } from '../../lib/spec/resolveStructFieldRows'
import { findCompatibleStructs } from '../../lib/spec/findCompatibleStructs'
import { selectedScValXdr } from '../../lib/network/selectedScValXdr'
import { resolveNodeAtPath } from '../../lib/tree/resolveNodeAtPath'
import { isContractId } from '../../lib/validation/isContractId'
import { useLensStore } from '../../store/lensStore'
import { ContractSpecLoadStatus } from '../../store/types'
import { contractSpecKey } from '../../store/contractSpecSlice'
import {
  buildInspectBreadcrumb,
  inspectAncestorPaths,
} from './buildInspectBreadcrumb'
import { InspectorEnum } from './InspectorEnum'
import { LocalDemoNotice } from './LocalDemoNotice'
import type { LedgerEntry } from '../../store/types'
import type { Node } from '../../types/node'
import type { ContractSpecFunction } from '../../types/contract-spec'

interface InspectShellProps {
  contractId: string
  normalizedContractId: string
  keyPath: string
  keyPathError?: string
  explorerSearch?: { keys?: string; mode?: 'demo' | 'live' }
}

function isNodeLike(value: unknown): value is Node {
  return (
    typeof value === 'object' &&
    value !== null &&
    'kind' in value &&
    typeof value.kind === 'string'
  )
}

function decodeXdrString(value: string | Uint8Array): string {
  return typeof value === 'string'
    ? value
    : new TextDecoder('utf-8', { fatal: true }).decode(value)
}

function formatSpecType(type: ContractSpecFunction['outputs'][number]): string {
  return type
    .switch()
    .name.replace(/^scSpecType/, '')
    .toLowerCase()
}

function formatFunctionSignature(fn: ContractSpecFunction): string {
  const inputs = fn.inputs
    .map((input) => {
      const name = decodeXdrString(input.name())
      return `${name}: ${formatSpecType(input.type())}`
    })
    .join(', ')
  const outputs = fn.outputs.map(formatSpecType).join(', ')
  return `${fn.name}(${inputs}) -> ${outputs || 'void'}`
}

export function InspectShell({
  contractId,
  normalizedContractId,
  keyPath,
  keyPathError,
  explorerSearch,
}: InspectShellProps) {
  const addToWatchlist = useLensStore((state) => state.addToWatchlist)
  const autoLoadSpec = useLensStore((state) => state.preferences.autoLoadSpec)
  const networkId = useLensStore((state) => state.networkConfig.networkId)
  const networkPassphrase = useLensStore(
    (state) => state.networkConfig.networkPassphrase,
  )
  const rpcUrl = useLensStore((state) => state.networkConfig.rpcUrl)
  const loadContractSpec = useLensStore((state) => state.loadContractSpec)
  const uploadContractSpec = useLensStore(
    (state) => state.loadContractSpecFromUpload,
  )
  const specLoadStatus = useLensStore((state) =>
    state.getContractSpecLoadStatus(normalizedContractId || contractId),
  )
  const specLoadError = useLensStore((state) =>
    state.getContractSpecError(normalizedContractId || contractId),
  )
  const hasSpec = useLensStore(
    (state) =>
      state.getContractSpec(normalizedContractId || contractId) !== undefined,
  )
  const specSource = useLensStore(
    (state) =>
      state.contractSpecSources[
        contractSpecKey(
          state.networkConfig,
          normalizedContractId || contractId,
        ) ?? ''
      ],
  )
  const contractSpec = useLensStore((state) =>
    state.getContractSpec(normalizedContractId || contractId),
  )
  const selectedStructName = useLensStore((state) =>
    state.getCollectionStructInterpretation(
      normalizedContractId || contractId,
      keyPath,
    ),
  )
  const setCollectionStructInterpretation = useLensStore(
    (state) => state.setCollectionStructInterpretation,
  )
  const clearKeyInterpretation = useLensStore(
    (state) => state.clearKeyInterpretation,
  )
  const interpretationScope = useLensStore((state) =>
    contractSpecKey(state.networkConfig, normalizedContractId || contractId),
  )
  const compareContractSpec = useLensStore((state) => state.compareContractSpec)
  const schemaMismatch = useLensStore((state) =>
    (
      state.contractSpecMismatches[
        contractSpecKey(state.networkConfig, normalizedContractId) ?? ''
      ] ?? []
    ).find(
      (mismatch) =>
        mismatch.keyPath === keyPath ||
        mismatch.keyPath.startsWith(`${keyPath}.`),
    ),
  )
  const entry = useLensStore((state) =>
    Object.values(state.ledgerData).reduce<LedgerEntry | undefined>(
      (selected, candidate) => {
        const matchesPath =
          keyPath === candidate.key || keyPath.startsWith(`${candidate.key}.`)
        if (
          candidate.contractId !== (normalizedContractId || contractId) ||
          !matchesPath
        ) {
          return selected
        }
        return !selected || candidate.key.length > selected.key.length
          ? candidate
          : selected
      },
      undefined,
    ),
  )
  const isPinned = useLensStore((state) =>
    state
      .getWatchlistForContract(normalizedContractId || contractId)
      .some((item) => item.keyPath === entry?.key),
  )
  const [valueCopyStatus, setValueCopyStatus] = useState('')
  const selectedXdr = entry?.rawXdr ? selectedScValXdr(entry.rawXdr, entry.key, keyPath) : undefined
  const copySelected = async () => {
    if (!selectedXdr) return
    try {
      await navigator.clipboard.writeText(selectedXdr)
      setValueCopyStatus('Selected ScVal copied.')
    } catch {
      setValueCopyStatus('Could not copy selected ScVal.')
    }
  }
  const [copied, setCopied] = useState(false)
  const [copyError, setCopyError] = useState(false)
  const [watchlistFeedback, setWatchlistFeedback] = useState('')
  const copiedResetTimeout = useRef<ReturnType<typeof setTimeout> | null>(null)
  const inspectedContractId = normalizedContractId || contractId
  const inspectedNode =
    entry && isNodeLike(entry.value)
      ? resolveNodeAtPath(entry.value, entry.key, keyPath)
      : undefined
  const compatibleStructs = useMemo(
    () =>
      inspectedNode?.kind === 'vec'
        ? findCompatibleStructs(
            inspectedNode,
            contractSpec?.entries.filter((item) => item.kind === 'struct') ??
              [],
          )
        : [],
    [contractSpec, inspectedNode],
  )
  const selectedStruct = compatibleStructs.find(
    (struct) => struct.name === selectedStructName,
  )
  const interpretedFields =
    inspectedNode && selectedStruct
      ? resolveStructFieldRows(inspectedNode, selectedStruct, keyPath)
      : undefined
  const rawFields = useMemo(
    () => (inspectedNode ? rawInspectorFields(inspectedNode, keyPath) : []),
    [inspectedNode, keyPath],
  )
  const displayedFields = interpretedFields ?? rawFields
  const [functionFilter, setFunctionFilter] = useState('')
  const callableFunctions =
    contractSpec?.entries.filter(
      (specEntry) => specEntry.kind === 'function',
    ) ?? []

  const filteredFunctions = callableFunctions.filter((fn) =>
    fn.name.toLowerCase().includes(functionFilter.trim().toLowerCase()),
  )

  useEffect(() => {
    if (!selectedStructName) return
    const fields =
      selectedStruct && inspectedNode
        ? structSchemaFields(inspectedNode, selectedStruct, keyPath)
        : { expected: [], actual: [] }
    compareContractSpec(
      inspectedContractId,
      fields.expected,
      fields.actual,
      keyPath,
    )
  }, [
    selectedStructName,
    selectedStruct,
    inspectedNode,
    inspectedContractId,
    keyPath,
    compareContractSpec,
    networkId,
    networkPassphrase,
    rpcUrl,
  ])

  useEffect(
    () => () => {
      if (interpretationScope)
        clearKeyInterpretation(interpretationScope, keyPath)
    },
    [interpretationScope, keyPath, clearKeyInterpretation],
  )

  // Opt-in, route-scoped automatic metadata load. The action itself skips
  // cached specs/errors and de-duplicates concurrent loads, so re-opening the
  // same contract never issues a second WASM request.
  useEffect(() => {
    if (!autoLoadSpec || !isContractId(inspectedContractId)) return
    const controller = new AbortController()
    void loadContractSpec(inspectedContractId, { signal: controller.signal })
    return () => controller.abort()
  }, [
    autoLoadSpec,
    inspectedContractId,
    loadContractSpec,
    networkId,
    networkPassphrase,
    rpcUrl,
  ])

  useEffect(() => {
    return () => {
      if (copiedResetTimeout.current !== null) {
        clearTimeout(copiedResetTimeout.current)
      }
    }
  }, [])

  const handlePinKey = () => {
    if (entry && keyPath) {
      const added = addToWatchlist(
        normalizedContractId || contractId,
        entry.key,
      )
      setWatchlistFeedback(
        added ? 'Added to watchlist.' : 'Already in watchlist.',
      )
    }
  }

  const handleCopyXDR = async () => {
    if (!entry?.rawXdr) {
      return
    }

    setCopyError(false)
    try {
      await navigator.clipboard.writeText(entry.rawXdr)
    } catch {
      setCopied(false)
      setCopyError(true)
      return
    }
    setCopied(true)

    if (copiedResetTimeout.current !== null) {
      clearTimeout(copiedResetTimeout.current)
    }

    copiedResetTimeout.current = setTimeout(() => {
      setCopied(false)
      copiedResetTimeout.current = null
    }, 1500)
  }

  const breadcrumb = buildInspectBreadcrumb(contractId, keyPath)
  const ancestorPaths =
    entry && isNodeLike(entry.value)
      ? inspectAncestorPaths(entry.key, keyPath).filter((path) =>
          Boolean(resolveNodeAtPath(entry.value as Node, entry.key, path)),
        )
      : []

  return (
    <div className="flex flex-col gap-6 p-6 lg:p-10 max-w-6xl mx-auto w-full">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border-dark pb-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <span className="px-2 py-0.5 rounded bg-primary/20 text-primary text-[10px] font-bold uppercase tracking-wider font-mono">
              Inspector
            </span>
          </div>
          <Heading size="lg" as="h1" className="font-mono break-all text-white">
            {normalizedContractId || contractId}
          </Heading>
        </div>
        <div className="flex items-center gap-2 shrink-0">
          <Link
            to="/contracts/$contractId/explorer"
            params={{ contractId }}
            search={{
              keys: explorerSearch?.keys ?? '',
              mode:
                explorerSearch?.mode ??
                (isSampleContractId(normalizedContractId || contractId)
                  ? 'demo'
                  : 'live'),
            }}
            aria-label="Back to explorer"
            className="text-sm text-primary hover:underline font-mono whitespace-nowrap"
          >
            ← Explorer
          </Link>
          <IconButton
            icon="pin"
            altText={isPinned ? 'Pinned to watchlist' : 'Add to watchlist'}
            onClick={handlePinKey}
            disabled={isPinned || !entry || !keyPath || Boolean(keyPathError)}
            aria-label={isPinned ? 'Pinned to watchlist' : 'Add to watchlist'}
          />
          {isPinned && <span role="status">Pinned</span>}
        </div>
      </header>

      {isSampleContractId(normalizedContractId || contractId) && (
        <LocalDemoNotice />
      )}

      {watchlistFeedback ? (
        <p role="status" aria-live="polite" className="text-sm text-text-muted">
          {watchlistFeedback}
        </p>
      ) : null}

      <Card>
        <div className="p-6 space-y-3" aria-live="polite">
          <div className="flex items-center justify-between gap-4">
            <Heading size="sm" as="h2" className="text-white">
              Contract spec
            </Heading>
            <Button
              variant="secondary"
              size="sm"
              onClick={() =>
                void loadContractSpec(inspectedContractId, {
                  force: true,
                })
              }
              disabled={
                !isContractId(inspectedContractId) ||
                specLoadStatus === ContractSpecLoadStatus.LOADING
              }
            >
              {specLoadStatus === ContractSpecLoadStatus.LOADING
                ? 'Loading spec…'
                : specLoadStatus === ContractSpecLoadStatus.ERROR
                  ? 'Retry spec load'
                  : hasSpec
                    ? specSource?.kind === 'upload'
                      ? 'Reload from network'
                      : 'Reload spec'
                    : 'Load contract spec'}
            </Button>
          </div>
          <label className="block text-sm text-text-muted">
            Upload contract WASM
            <input
              type="file"
              accept=".wasm,application/wasm"
              disabled={
                !isContractId(inspectedContractId) ||
                specLoadStatus === ContractSpecLoadStatus.LOADING
              }
              onChange={(event) => {
                const file = event.currentTarget.files?.[0]
                event.currentTarget.value = ''
                if (file) void uploadContractSpec(inspectedContractId, file)
              }}
            />
          </label>
          {specLoadStatus === ContractSpecLoadStatus.NO_SPEC ? (
            <p role="status" className="text-sm text-text-muted">
              This WASM file has no contractspecv0 section. Raw values remain
              available; schema labels are unavailable.
            </p>
          ) : null}
          {specLoadStatus === ContractSpecLoadStatus.LOADING ? (
            <p role="status" className="text-sm text-text-muted">
              Loading contract spec…
            </p>
          ) : null}
          {specLoadStatus === ContractSpecLoadStatus.ERROR && specLoadError ? (
            <p role="alert" className="text-sm text-red-400">
              Spec load failed: {specLoadError}
            </p>
          ) : null}
          {specSource?.kind === 'upload' && specLoadError && (
            <p role="alert" className="text-sm text-red-400">
              Network reload failed: {specLoadError}. The uploaded spec is still
              active.
            </p>
          )}
          {specLoadStatus === ContractSpecLoadStatus.SUCCESS && hasSpec ? (
            <div className="space-y-2 text-sm text-text-muted">
              <p>Contract spec loaded.</p>
              {specSource?.kind === 'upload' ? (
                <>
                  <p>
                    Metadata source: uploaded file{' '}
                    <code>{specSource.filename}</code>
                  </p>
                  <p>
                    This file has not been verified against on-chain contract
                    code.
                  </p>
                </>
              ) : specSource?.kind === 'rpc' ? (
                <>
                  <p>Metadata source: Stellar RPC</p>
                  <p>
                    Network: <code>{specSource.networkId}</code>
                  </p>
                  <p>
                    Contract: <code>{specSource.contractId}</code>
                  </p>
                  <p>
                    RPC endpoint: <code>{specSource.rpcUrl}</code>
                  </p>
                  {specSource.wasmHash ? (
                    <p>
                      Code hash: <code>{specSource.wasmHash}</code>
                    </p>
                  ) : null}
                </>
              ) : (
                <p>Metadata source was not recorded.</p>
              )}
            </div>
          ) : null}
          {callableFunctions.length > 0 ? (
            <div className="space-y-2">
              <Heading size="sm" as="h3" className="text-white">
                Callable functions
              </Heading>
              <label>
                Filter functions{' '}
                <input
                  value={functionFilter}
                  onChange={(event) => setFunctionFilter(event.target.value)}
                />
              </label>
              {filteredFunctions.length === 0 && (
                <p role="status">No functions match this filter.</p>
              )}
              <ul aria-label="Callable functions" className="space-y-2 text-sm">
                {filteredFunctions.map((fn) => (
                  <li key={fn.name} className="rounded bg-surface-dark p-3">
                    <code className="text-white font-mono break-all">
                      {formatFunctionSignature(fn)}
                    </code>
                    {decodeXdrString(fn.wire.doc()).trim() && (
                      <p className="text-text-muted whitespace-pre-wrap">
                        {decodeXdrString(fn.wire.doc())}
                      </p>
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ) : null}
          {!isContractId(inspectedContractId) ? (
            <p className="text-sm text-text-muted">
              A valid contract ID is required to load its spec.
            </p>
          ) : null}
        </div>
      </Card>

      {entry && !keyPathError ? (
        <InspectorEnum
          contractId={inspectedContractId}
          keyPath={keyPath}
          entry={entry}
        />
      ) : null}

      <nav
        aria-label="Inspect breadcrumb"
        className="flex flex-wrap items-center gap-1 text-sm text-text-muted font-mono overflow-hidden"
      >
        {ancestorPaths.length > 0 ? (
          <>
            <Link
              to="/contracts/$contractId/explorer"
              params={{ contractId }}
              search={{
                keys: '',
                mode: isSampleContractId(contractId) ? 'demo' : 'live',
              }}
              className="text-primary"
            >
              {breadcrumb.segments[0].label}
            </Link>
            {ancestorPaths.map((path, index) => {
              const current = index === ancestorPaths.length - 1
              const label =
                index === 0
                  ? (buildInspectBreadcrumb('', path).segments.at(-1)?.label ??
                    path)
                  : path.slice(path.lastIndexOf('.') + 1)
              return (
                <span key={path} className="flex items-center gap-1">
                  <span aria-hidden="true">/</span>
                  {current ? (
                    <span aria-current="page" title={path}>
                      {label}
                    </span>
                  ) : (
                    <Link
                      to="/contracts/$contractId/inspect/$keyPath"
                      params={{ contractId, keyPath: path }}
                      title={path}
                      className="text-primary"
                    >
                      {label}
                    </Link>
                  )}
                </span>
              )
            })}
          </>
        ) : (
          <>
            {breadcrumb.segments.map((segment, index) => (
              <span key={`${index}-${segment.label}`}>
                {index > 0 ? ' / ' : ''}
                <span
                  aria-current={
                    index === breadcrumb.segments.length - 1
                      ? 'page'
                      : undefined
                  }
                  title={segment.title ?? segment.label}
                >
                  {segment.label}
                </span>
              </span>
            ))}
          </>
        )}
      </nav>

      {keyPathError ? (
        <Card>
          <div className="p-6 space-y-2">
            <Heading size="sm" as="h2" className="text-white">
              Invalid key path
            </Heading>
            <p className="text-sm text-text-muted">{keyPathError}</p>
          </div>
        </Card>
      ) : null}

      {schemaMismatch ? (
        <Card>
          <div className="p-6 space-y-2" role="alert">
            <Heading size="sm" as="h2" className="text-white">
              Schema mismatch
            </Heading>
            <p className="text-sm text-text-muted font-mono break-all">
              Key path: {schemaMismatch.keyPath}
            </p>
            <p className="text-sm text-text-muted">
              Expected type:{' '}
              <span className="font-mono text-white">
                {schemaMismatch.expectedType}
              </span>
            </p>
            <p className="text-sm text-text-muted">
              Actual type:{' '}
              <span className="font-mono text-white">
                {schemaMismatch.actualType}
              </span>
            </p>
          </div>
        </Card>
      ) : null}

      {!keyPathError && !entry ? (
        <Card>
          <div className="p-6 space-y-2" role="status">
            <Heading size="sm" as="h2" className="text-white">
              Entry not found
            </Heading>
            <p className="text-sm text-text-muted">
              This key path does not match a stored ledger entry.
            </p>
          </div>
        </Card>
      ) : null}

      {inspectedNode && entry && keyPath !== entry.key ? (
        <Card>
          <section aria-label="Selected value" className="p-6 space-y-2">
            <Heading size="sm" as="h2">
              Selected value
            </Heading>
            <p className="text-sm text-text-muted">
              Type:{' '}
              {inspectedNode.kind === 'primitive'
                ? inspectedNode.scType
                : inspectedNode.kind}
            </p>
            <code className="text-white break-all">
              {formatStorageKeyPreview(inspectedNode)}
            </code>
          </section>
        </Card>
      ) : null}

      {entry ? (
        <Card>
          <div className="p-6 space-y-4">
            <Heading
              size="sm"
              as="h3"
              className="text-text-muted uppercase tracking-widest text-[11px] font-bold"
            >
              Metadata
            </Heading>
            <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-text-muted mb-1">
                  Durability
                </div>
                <div className="text-white font-mono">
                  {entry.durability ?? 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-text-muted mb-1">
                  Last Modified Ledger
                </div>
                <div className="text-white font-mono">
                  {entry.lastModifiedLedger > 0
                    ? entry.lastModifiedLedger
                    : 'N/A'}
                </div>
              </div>
              <div>
                <div className="text-[10px] font-bold uppercase tracking-widest text-text-muted mb-1">
                  Expiration Ledger
                </div>
                <div className="text-white font-mono">
                  {entry.expirationLedger ?? 'N/A'}
                </div>
              </div>
            </div>
          </div>
        </Card>
      ) : null}

      {inspectedNode?.kind === 'vec' ? (
        <Card>
          <div className="p-6 space-y-3">
            <Heading
              size="sm"
              as="h3"
              className="text-text-muted uppercase tracking-widest text-[11px] font-bold"
            >
              Struct interpretation
            </Heading>
            {!hasSpec ? (
              <p className="text-sm text-text-muted">
                Load this contract’s spec to choose a matching struct.
              </p>
            ) : compatibleStructs.length === 0 ? (
              <p role="status" className="text-sm text-text-muted">
                No parsed struct matches this collection shape.
              </p>
            ) : (
              <>
                <label
                  htmlFor="collection-struct-interpretation"
                  className="block text-sm text-text-muted"
                >
                  Choose field labels for named map items or scalar values in
                  traversal order.
                </label>
                <select
                  id="collection-struct-interpretation"
                  aria-label="Struct interpretation"
                  className="w-full rounded border border-white/15 bg-surface-dark px-3 py-2 text-sm text-white"
                  value={selectedStruct?.name ?? ''}
                  onChange={(event) => {
                    if (!event.currentTarget.value)
                      compareContractSpec(inspectedContractId, [], [], keyPath)
                    setCollectionStructInterpretation(
                      inspectedContractId,
                      keyPath,
                      event.currentTarget.value,
                    )
                  }}
                >
                  <option value="">No interpretation selected</option>
                  {compatibleStructs.map((struct) => (
                    <option key={struct.name} value={struct.name}>
                      {struct.name}
                    </option>
                  ))}
                </select>
                {selectedStruct ? (
                  <div role="status" className="space-y-2 text-sm">
                    <p className="text-text-muted">
                      This collection is explicitly interpreted as{' '}
                      <span className="font-mono text-white">
                        {selectedStruct.name}
                      </span>
                      .
                    </p>
                    <p className="text-text-muted">
                      Fields:{' '}
                      <span className="font-mono text-white">
                        {selectedStruct.fields
                          .map((field) => {
                            const name = field.name()
                            return typeof name === 'string'
                              ? name
                              : new TextDecoder().decode(name)
                          })
                          .join(', ')}
                      </span>
                    </p>
                  </div>
                ) : null}
              </>
            )}
            <dl
              aria-label={selectedStruct ? 'Interpreted fields' : 'Raw fields'}
              className="space-y-2"
            >
              {displayedFields.map((field) => (
                <div
                  key={field.keyPath}
                  className="rounded bg-surface-dark p-3"
                >
                  <dt className="font-mono text-white">{field.label}</dt>
                  <dd>
                    <code>{field.keyPath}</code>
                    <span className="ml-3">
                      {field.node.kind === 'primitive' ||
                      field.node.kind === 'address'
                        ? String(field.node.value)
                        : field.node.kind}
                    </span>
                  </dd>
                </div>
              ))}
            </dl>
            {!selectedStruct && rawFields.length === 100 ? (
              <p className="text-sm text-text-muted">
                Showing the first 100 raw fields.
              </p>
            ) : null}
          </div>
        </Card>
      ) : null}

      {entry ? (
        <Card>
          <div className="p-6 space-y-4">
            <div className="flex items-center justify-between gap-4">
              <Heading
                size="sm"
                as="h3"
                className="text-text-muted uppercase tracking-widest text-[11px] font-bold"
              >
                Raw XDR
              </Heading>
              <Button
                variant="secondary"
                size="sm"
                onClick={handleCopyXDR}
                disabled={!entry.rawXdr}
              >
                {copied ? 'Copied!' : 'Copy'}
              </Button>
            </div>
            {selectedXdr && <button type="button" onClick={() => void copySelected()}>Copy selected ScVal XDR</button>}
            {valueCopyStatus && <p role="status">{valueCopyStatus}</p>}
            {copyError && (
              <p role="alert">
                Could not copy XDR. Select the raw text below to copy it
                manually.
              </p>
            )}
            <div className="bg-surface-dark rounded p-3 max-h-48 overflow-auto select-text">
              <code className="text-xs text-text-secondary font-mono break-words">
                {entry.rawXdr || 'Raw XDR is not available for this entry.'}
              </code>
            </div>
          </div>
        </Card>
      ) : null}
    </div>
  )
}
