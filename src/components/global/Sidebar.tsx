import {
  ChevronDown,
  ChevronRight,
  ChevronUp,
  Download,
  Filter,
  GitCompare,
  History as HistoryIcon,
  PlusCircle,
  Trash2,
  X,
} from 'lucide-react'
import {
  useEffect,
  useMemo,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import { SnapshotDiffDetails } from '../explorer/SnapshotDiffDetails'
import { SnapshotDiffFilter } from '../explorer/SnapshotDiffFilter'
import { SnapshotDetail } from '../explorer/SnapshotDetail'
import { downloadSnapshotDiffExport, exportSnapshotDiff } from '../../lib/diff/exportSnapshotDiff'
import { formatContractIdShort } from '../../lib/format/formatContractIdShort'
import { formatLedgerSequence } from '../../lib/format/formatLedgerSequence'
import { useLensStore, useSnapshots } from '../../store/lensStore'
import {
  getSnapshotPersistenceFailed,
  subscribeToSnapshotPersistence,
} from '../../store/persistenceStatus'
import type { LedgerEntry } from '../../store/types'

interface SidebarProps {
  open: boolean
  onClose: () => void
  variant?: 'overlay' | 'pinned'
  activeNavItem?: string
}

const EMPTY_LEDGER_ENTRIES: Array<LedgerEntry> = []

function isEditableTarget(target: EventTarget | null): boolean {
  if (!(target instanceof HTMLElement)) return false
  return (
    target.isContentEditable ||
    target.closest('[contenteditable="true"], [role="textbox"]') !== null ||
    ['INPUT', 'TEXTAREA', 'SELECT'].includes(target.tagName)
  )
}

function SnapshotLabelEditor({
  label, onRename,
}: { label: string; onRename: (label: string) => void }) {
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState(label)
  if (!editing) {
    return <button type="button" className="text-text-muted text-xs" onClick={() => {
      setValue(label)
      setEditing(true)
    }}>Rename</button>
  }
  return (
    <form onSubmit={(event) => {
      event.preventDefault()
      const trimmed = value.trim()
      if (!trimmed || trimmed.length > 80) return
      onRename(trimmed)
      setEditing(false)
    }} className="flex flex-wrap gap-2">
      <input aria-label="Snapshot label" value={value} maxLength={80}
        onChange={(event) => setValue(event.currentTarget.value)} />
      <button type="submit" disabled={!value.trim()}>Save</button>
      <button type="button" onClick={() => setEditing(false)}>Cancel</button>
    </form>
  )
}

function captureActiveSnapshot(): void {
  const state = useLensStore.getState()
  const contractId = state.activeContractId
  if (!contractId) return

  const entries = Object.values(state.ledgerData)
    .filter((entry) => entry.contractId === contractId)
    .sort((left, right) => left.key.localeCompare(right.key))
  if (entries.length === 0) return

  const ledgerData = Object.fromEntries(
    entries.map((entry) => [entry.key, entry]),
  )
  state.addSnapshot(
    contractId,
    ledgerData,
    state.currentLedgerSequence,
    `Snapshot #${state.getSnapshots(contractId).length + 1}`,
  )
}

export default function Sidebar({
  open,
  onClose,
  variant = 'overlay',
  activeNavItem = 'watchlist',
}: SidebarProps) {
  const isPinned = variant === 'pinned'
  const isHistory = activeNavItem === 'history'
  const activeContractId = useLensStore((state) => state.activeContractId)
  const activeContractLabel = activeContractId
    ? formatContractIdShort(activeContractId)
    : null
  const [filterOpen, setFilterOpen] = useState(false)
  const [filterText, setFilterText] = useState('')
  const collapseAll = useLensStore((state) => state.collapseAll)

  useEffect(() => {
    if (isPinned) return

    const handleShortcut = (event: KeyboardEvent) => {
      if (
        event.key.toLowerCase() !== 's' ||
        !event.shiftKey ||
        (!event.ctrlKey && !event.metaKey) ||
        event.altKey ||
        isEditableTarget(event.target)
      ) {
        return
      }

      event.preventDefault()
      captureActiveSnapshot()
    }

    document.addEventListener('keydown', handleShortcut)
    return () => document.removeEventListener('keydown', handleShortcut)
  }, [isPinned])

  // Pinned variant: inline panel
  if (isPinned) {
    return (
      <aside
        className={`hidden lg:flex flex-col bg-background-dark border-r border-border-dark transition-all duration-300 ease-in-out ${
          open ? 'w-100 min-w-75' : 'w-0 min-w-0'
        } overflow-hidden shrink-0`}
        aria-label="Ledger State Explorer"
      >
        <div className="w-100 flex flex-col h-full">
          {/* Panel Header */}
          <div className="h-10 border-b border-border-dark flex items-center justify-between px-4 bg-surface-dark/50 shrink-0">
            <div className="min-w-0 flex flex-col">
              <span className="text-xs font-bold text-text-muted uppercase tracking-wider font-mono">
                {isHistory ? 'Compare History' : 'Ledger State'}
              </span>
              {!isHistory && activeContractLabel ? (
                <span
                  className="text-[11px] font-mono text-white truncate max-w-[14rem]"
                  title={activeContractId ?? undefined}
                >
                  {activeContractLabel}
                </span>
              ) : null}
            </div>
            {!isHistory && (
              <div className="flex gap-2">
                <button
                  className="text-text-muted hover:text-white"
                  aria-label="Collapse all"
                  onClick={collapseAll}
                >
                  <ChevronUp size={18} />
                </button>
                <button
                  className="text-text-muted hover:text-white"
                  aria-label="Filter"
                  aria-expanded={filterOpen}
                  onClick={() => setFilterOpen((value) => !value)}
                >
                  <Filter size={18} />
                </button>
              </div>
            )}
          </div>

          {/* Panel Body */}
          <div className="flex-1 overflow-y-auto p-4 font-mono text-sm">
            {isHistory ? (
              <HistoryPanel />
            ) : (
              <>
                {filterOpen && (
                  <input
                    type="search"
                    aria-label="Filter ledger entries"
                    placeholder="Filter ledger entries"
                    value={filterText}
                    onChange={(event) =>
                      setFilterText(event.currentTarget.value)
                    }
                    className="mb-3 w-full rounded border border-border-dark bg-background-dark px-2 py-1 text-xs text-white"
                  />
                )}
                <TreePlaceholder filterText={filterText} />
              </>
            )}
          </div>
        </div>
      </aside>
    )
  }

  // For focus inside the sidebar
  const sidebarRef = useRef<HTMLElement | null>(null)

  // For focusing the opener button when the sidebar closes
  const openerRef = useRef<HTMLElement | null>(null)

  // When sidebar opens, save the focus, so when it closes we can return it
  useEffect(() => {
    if (open) {
      openerRef.current = document.activeElement as HTMLElement
    }
  }, [open])

  useEffect(() => {
    // store focus only when sidebar opens
    if (!open) return

    // Get all focusable elements inside the sidebar
    const container = sidebarRef.current
    if (!container) return

    const focusable = container.querySelectorAll(
      'a, button, input, textarea, select, [tabindex]:not([tabindex="-1"])',
    )

    if (focusable.length === 0) return

    // get first and last focusable elements
    const first = focusable[0] as HTMLElement
    const last = focusable[focusable.length - 1] as HTMLElement

    // Focus first element when opened
    first.focus()

    // Handle keydown events for focus trapping and closing
    const handleKeyDown = (e: KeyboardEvent) => {
      // Escape closes sidebar
      if (e.key === 'Escape') {
        e.preventDefault()
        onClose()
        return
      }

      // Trap focus (keyboard control)
      if (e.key === 'Tab') {
        if (e.shiftKey) {
          // Shift + Tab (backward)
          if (document.activeElement === first) {
            e.preventDefault()
            last.focus()
          }
        } else {
          // Tab (forward)
          if (document.activeElement === last) {
            e.preventDefault()
            first.focus()
          }
        }
      }
    }

    // Attach event listener
    document.addEventListener('keydown', handleKeyDown)

    // cleanup or remove event listener when sidebar closes
    return () => {
      document.removeEventListener('keydown', handleKeyDown)
    }
  }, [open, onClose])

  // Return focus to opener when sidebar closes
  useEffect(() => {
    if (!open && openerRef.current) {
      openerRef.current.focus()
    }
  }, [open])

  // Overlay variant: mobile drawer
  return (
    <>
      {/* Backdrop */}
      {open && (
        <div
          className="fixed inset-0 bg-black/50 z-40 lg:hidden"
          onClick={onClose}
          aria-hidden="true"
        />
      )}

      {/* Drawer */}
      <aside
        ref={sidebarRef}
        className={`fixed top-0 left-0 h-full w-100 max-w-[85vw] bg-background-dark border-r border-border-dark shadow-2xl z-50 transform transition-transform duration-300 ease-in-out flex flex-col lg:hidden ${
          open ? 'translate-x-0' : '-translate-x-full'
        }`}
        aria-label="Ledger State Explorer"
      >
        {/* Panel Header */}
        <div className="h-10 border-b border-border-dark flex items-center justify-between px-4 bg-surface-dark/50 shrink-0">
          <div className="min-w-0 flex flex-col">
            <span className="text-xs font-bold text-text-muted uppercase tracking-wider font-mono">
              {isHistory ? 'Compare History' : 'Ledger State'}
            </span>
            {!isHistory && activeContractLabel ? (
              <span
                className="text-[11px] font-mono text-white truncate max-w-[14rem]"
                title={activeContractId ?? undefined}
              >
                {activeContractLabel}
              </span>
            ) : null}
          </div>
          <div className="flex gap-2">
            {!isHistory && (
              <button
                className="text-text-muted hover:text-white"
                aria-label="Filter"
                aria-expanded={filterOpen}
                onClick={() => setFilterOpen((value) => !value)}
              >
                <Filter size={18} />
              </button>
            )}
            <button
              onClick={onClose}
              className="text-text-muted hover:text-white"
              aria-label="Close menu"
            >
              <X size={18} />
            </button>
            {!isHistory && (
              <button
                className="text-text-muted hover:text-white"
                aria-label="Collapse all"
                onClick={collapseAll}
              >
                <ChevronUp size={18} />
              </button>
            )}
          </div>
        </div>
        <div className="flex-1 overflow-y-auto p-4 font-mono text-sm">
          {filterOpen && (
            <input
              type="search"
              aria-label="Filter ledger entries"
              placeholder="Filter ledger entries"
              value={filterText}
              onChange={(event) => setFilterText(event.currentTarget.value)}
              className="mb-3 w-full rounded border border-border-dark bg-background-dark px-2 py-1 text-xs text-white"
            />
          )}
          {isHistory ? (
            <HistoryPanel />
          ) : (
            <TreePlaceholder filterText={filterText} />
          )}
        </div>
      </aside>
    </>
  )
}

/**
 * History panel displaying snapshot history and latest compare diff counts
 */
function HistoryPanel() {
  const activeContractId = useLensStore((state) => state.activeContractId)
  const networkId = useLensStore((state) => state.networkConfig.networkId)
  const snapshots = useSnapshots(activeContractId ?? '')
  const snapshotPersistenceFailed = useSyncExternalStore(
    subscribeToSnapshotPersistence,
    getSnapshotPersistenceFailed,
    getSnapshotPersistenceFailed,
  )

  const addSnapshot = useLensStore((state) => state.addSnapshot)
  const renameSnapshot = useLensStore((state) => state.renameSnapshot)
  const removeSnapshot = useLensStore((state) => state.removeSnapshot)
  const clearSnapshots = useLensStore((state) => state.clearSnapshots)
  const [viewSnapshotId, setViewSnapshotId] = useState<string | null>(null)
  const viewedSnapshot = snapshots.find((snapshot) => snapshot.id === viewSnapshotId)
  const [previousSnapshotId, setPreviousSnapshotId] = useState<string | null>(
    null,
  )
  const [nextSnapshotId, setNextSnapshotId] = useState<string | null>(null)
  useEffect(() => {
    setPreviousSnapshotId(null)
    setNextSnapshotId(null)
  }, [activeContractId, networkId])
  const [captureStatus, setCaptureStatus] = useState<string | null>(null)

  const ledgerData = useLensStore((state) => state.ledgerData)
  const currentLedgerSequence = useLensStore(
    (state) => state.currentLedgerSequence,
  )
  const ledgerEntries = useMemo(() => {
    if (!activeContractId) return EMPTY_LEDGER_ENTRIES
    const entries = Object.values(ledgerData).filter(
      (entry) => entry.contractId === activeContractId,
    )
    return entries.sort((a, b) => a.key.localeCompare(b.key))
  }, [ledgerData, activeContractId])

  const handleCapture = () => {
    if (!activeContractId) {
      setCaptureStatus('No snapshot captured: load a contract first.')
      return
    }
    if (ledgerEntries.length === 0) {
      setCaptureStatus(
        'No snapshot captured: query keys and load contract entries successfully to enable capturing.',
      )
      return
    }
    const entriesDict: Record<string, (typeof ledgerEntries)[0]> = {}
    ledgerEntries.forEach((entry) => {
      entriesDict[entry.key] = entry
    })
    const label = `Snapshot #${snapshots.length + 1}`
    addSnapshot(activeContractId, entriesDict, currentLedgerSequence, label)
    setCaptureStatus(`Captured ${label}.`)
  }

  const handleClearSnapshots = () => {
    if (!activeContractId) return

    if (
      !window.confirm(
        `Clear all snapshots for ${activeContractId}? This action cannot be undone.`,
      )
    ) {
      return
    }

    clearSnapshots(activeContractId)
  }

  const hasInsufficient = snapshots.length < 2
  const latestPreviousSnapshot = snapshots.at(-2)
  const latestNextSnapshot = snapshots.at(-1)
  const requestedPreviousSnapshot = snapshots.find(
    (snapshot) => snapshot.id === previousSnapshotId,
  )
  const requestedNextSnapshot = snapshots.find(
    (snapshot) => snapshot.id === nextSnapshotId,
  )
  const previousSnapshot = requestedPreviousSnapshot ?? latestPreviousSnapshot
  const nextSnapshot = requestedNextSnapshot ?? latestNextSnapshot
  const selectedSnapshotsMatch = previousSnapshot?.id === nextSnapshot?.id
  const comparisonPreviousSnapshot = selectedSnapshotsMatch
    ? latestPreviousSnapshot
    : previousSnapshot
  const comparisonNextSnapshot = selectedSnapshotsMatch
    ? latestNextSnapshot
    : nextSnapshot
  const incompleteSnapshot = comparisonPreviousSnapshot?.incomplete
    ? comparisonPreviousSnapshot
    : comparisonNextSnapshot?.incomplete
      ? comparisonNextSnapshot
      : undefined

  const handleDownloadDiff = () => {
    if (
      comparisonPreviousSnapshot &&
      comparisonNextSnapshot &&
      !incompleteSnapshot
    ) {
      if (comparison) downloadSnapshotDiffExport(comparison)
    }
  }

  const handleRemoveSnapshot = (snapshotId: string, label: string) => {
    if (!activeContractId) return
    if (
      !window.confirm(
        `Delete ${label} for ${activeContractId}? This action cannot be undone.`,
      )
    ) {
      return
    }

    removeSnapshot(activeContractId, snapshotId)
  }

  const comparison = useMemo(() => {
    if (
      !comparisonPreviousSnapshot ||
      !comparisonNextSnapshot ||
      incompleteSnapshot
    ) {
      return null
    }
    return exportSnapshotDiff(comparisonPreviousSnapshot, comparisonNextSnapshot, networkId)
  }, [comparisonPreviousSnapshot, comparisonNextSnapshot, incompleteSnapshot, networkId])

  const diffSummary = useMemo(() => {
    if (!comparison || !comparisonPreviousSnapshot || !comparisonNextSnapshot) return null
    const prev = comparisonPreviousSnapshot
    const next = comparisonNextSnapshot
    return {
      prevLabel: prev.label || `Snapshot #${snapshots.indexOf(prev) + 1}`,
      nextLabel: next.label || `Snapshot #${snapshots.indexOf(next) + 1}`,
      ...comparison.summary,
    }
  }, [
    comparison,
    comparisonNextSnapshot,
    comparisonPreviousSnapshot,
    incompleteSnapshot,
    snapshots,
  ])

  if (!activeContractId) {
    return (
      <div className="flex flex-col items-center justify-center py-16 text-center px-4 font-mono select-none">
        <HistoryIcon size={36} className="text-text-muted mb-4 opacity-40 animate-pulse" />
        <div className="text-white text-xs font-semibold uppercase tracking-wider mb-2">
          No Active Contract
        </div>
        <p className="text-[11px] text-text-muted max-w-[200px] leading-relaxed">
          Load a contract in the explorer first to inspect and track history.
        </p>
      </div>
    )
  }

  return (
    <div className="flex flex-col gap-5 font-mono select-none">
      <p
        role="status"
        aria-live="polite"
        className="text-[10px] text-text-muted text-center"
      >
        {captureStatus ?? ''}
      </p>
      {snapshotPersistenceFailed && snapshots.length > 0 && (
        <p
          role="alert"
          className="rounded-lg border border-amber-500/30 bg-amber-500/10 p-3 text-[11px] leading-relaxed text-amber-200"
        >
          Snapshot changes are in memory, but browser storage failed. Reloading
          will discard them.
        </p>
      )}
      {hasInsufficient ? (
        // Empty State / Capture First View
        <div className="flex flex-col gap-4 p-4 bg-surface-dark/45 border border-border-dark/60 rounded-xl relative overflow-hidden group">
          <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl -mr-16 -mt-16 pointer-events-none"></div>

          <div className="flex items-center gap-2 text-primary font-semibold text-xs uppercase tracking-wider">
            <HistoryIcon size={16} className="animate-spin-slow" />
            <span>Capture First</span>
          </div>

          <p className="text-[11px] text-text-muted leading-relaxed">
            No history comparison available. Capture at least{' '}
            <strong>two</strong> snapshots of the contract state to compare and
            view changes.
          </p>

          <div className="flex items-center justify-between text-xs border-t border-border-dark/30 pt-3">
            <span className="text-text-muted">Snapshots captured:</span>
            <span className="text-white font-bold bg-white/5 border border-border-dark/60 px-2 py-0.5 rounded font-mono">
              {snapshots.length} / 2
            </span>
          </div>

          <button
            onClick={handleCapture}
            aria-keyshortcuts="Control+Shift+S Meta+Shift+S"
            title="Keyboard shortcut: Ctrl+Shift+S or Command+Shift+S"
            className={`w-full py-2.5 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-2 cursor-pointer ${
              ledgerEntries.length === 0
                ? 'bg-white/5 border border-border-dark/40 text-text-muted hover:bg-white/10'
                : 'bg-primary text-white hover:bg-primary-hover hover:scale-[1.01] active:scale-[0.99] shadow-[0_0_15px_rgba(165,87,255,0.25)]'
            }`}
          >
            <PlusCircle size={14} />
            Capture Snapshot
          </button>
          <p className="text-[10px] text-text-muted text-center">
            Shortcut: Ctrl/⌘ + Shift + S
          </p>
          {ledgerEntries.length === 0 && (
            <p className="text-[10px] text-amber-500/80 text-center leading-relaxed">
              * Query keys and load contract entries successfully to enable
              capturing.
            </p>
          )}
        </div>
      ) : (
        // Diff Summary Card (2 or more snapshots)
        <div className="flex flex-col gap-4">
          <div className="p-4 bg-surface-dark border border-border-dark rounded-xl space-y-4 relative overflow-hidden">
            <div className="absolute top-0 right-0 w-32 h-32 bg-primary/5 rounded-full blur-2xl -mr-16 -mt-16 pointer-events-none"></div>

            <div className="flex items-center justify-between border-b border-border-dark/50 pb-2">
              <span className="text-xs font-bold text-white uppercase tracking-wider flex items-center gap-1.5">
                <GitCompare size={14} className="text-primary" />
                Diff Summary
              </span>
              <span className="text-[10px] text-text-muted font-bold px-1.5 py-0.5 rounded bg-white/5 border border-border-dark/40">
                Compare
              </span>
            </div>

            <div className="text-xs text-text-muted flex items-center justify-between bg-background-dark/50 p-2 rounded-lg border border-border-dark/30">
              <span
                className="text-white font-semibold truncate max-w-[80px]"
                title={diffSummary?.prevLabel}
              >
                {diffSummary?.prevLabel}
              </span>
              <span className="text-text-muted font-bold">➔</span>
              <span
                className="text-white font-semibold truncate max-w-[80px]"
                title={diffSummary?.nextLabel}
              >
                {diffSummary?.nextLabel}
              </span>
            </div>

            {incompleteSnapshot && (
              <p role="alert" className="text-xs text-amber-400">
                {incompleteSnapshot.label ||
                  `Snapshot #${snapshots.indexOf(incompleteSnapshot) + 1}`}{' '}
                has rejected entries. Recapture this snapshot before comparing.
              </p>
            )}

            <div className="grid grid-cols-2 gap-2 text-[10px]">
              <label className="flex flex-col gap-1 text-text-muted">
                From snapshot
                <select
                  aria-label="Compare from snapshot"
                  value={comparisonPreviousSnapshot?.id ?? ''}
                  onChange={(event) =>
                    setPreviousSnapshotId(event.target.value)
                  }
                  className="min-w-0 rounded border border-border-dark bg-background-dark px-2 py-1.5 text-white"
                >
                  {snapshots.map((snapshot, index) => (
                    <option
                      key={snapshot.id}
                      value={snapshot.id}
                      disabled={
                        snapshot.incomplete ||
                        snapshot.id === comparisonNextSnapshot?.id
                      }
                    >
                      {snapshot.label || `Snapshot #${index + 1}`}
                    </option>
                  ))}
                </select>
              </label>
              <label className="flex flex-col gap-1 text-text-muted">
                To snapshot
                <select
                  aria-label="Compare to snapshot"
                  value={comparisonNextSnapshot?.id ?? ''}
                  onChange={(event) => setNextSnapshotId(event.target.value)}
                  className="min-w-0 rounded border border-border-dark bg-background-dark px-2 py-1.5 text-white"
                >
                  {snapshots.map((snapshot, index) => (
                    <option
                      key={snapshot.id}
                      value={snapshot.id}
                      disabled={
                        snapshot.incomplete ||
                        snapshot.id === comparisonPreviousSnapshot?.id
                      }
                    >
                      {snapshot.label || `Snapshot #${index + 1}`}
                    </option>
                  ))}
                </select>
              </label>
            </div>

            <button type="button" disabled={!comparisonPreviousSnapshot || !comparisonNextSnapshot}
              onClick={() => {
                if (!comparisonPreviousSnapshot || !comparisonNextSnapshot) return
                setPreviousSnapshotId(comparisonNextSnapshot.id)
                setNextSnapshotId(comparisonPreviousSnapshot.id)
              }}
              className="text-sm text-primary">
              Swap comparison direction
            </button>

            {/* Counts Grid */}
            {!incompleteSnapshot && (
              <div className="grid grid-cols-2 gap-2 text-xs">
                <div className="p-2.5 rounded-lg bg-green-500/10 border border-green-500/20 flex flex-col gap-0.5 hover:bg-green-500/15 transition-colors">
                  <span className="text-green-400 font-bold text-base font-mono">
                    +{diffSummary?.created}
                  </span>
                  <span className="text-[9px] text-green-300/80 uppercase font-bold tracking-wider">
                    Created
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-red-500/10 border border-red-500/20 flex flex-col gap-0.5 hover:bg-red-500/15 transition-colors">
                  <span className="text-red-400 font-bold text-base font-mono">
                    -{diffSummary?.deleted}
                  </span>
                  <span className="text-[9px] text-red-300/80 uppercase font-bold tracking-wider">
                    Deleted
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-amber-500/10 border border-amber-500/20 flex flex-col gap-0.5 hover:bg-amber-500/15 transition-colors">
                  <span className="text-amber-400 font-bold text-base font-mono">
                    ~{diffSummary?.modified}
                  </span>
                  <span className="text-[9px] text-amber-300/80 uppercase font-bold tracking-wider">
                    Modified
                  </span>
                </div>
                <div className="p-2.5 rounded-lg bg-white/5 border border-border-dark/50 flex flex-col gap-0.5 hover:bg-white/10 transition-colors">
                  <span className="text-text-muted font-bold text-base font-mono">
                    {diffSummary?.unchanged}
                  </span>
                  <span className="text-[9px] text-text-muted uppercase font-bold tracking-wider">
                    Unchanged
                  </span>
                </div>
              </div>
            )}

            {!incompleteSnapshot && comparisonPreviousSnapshot && comparisonNextSnapshot && (
              <SnapshotDiffDetails from={comparisonPreviousSnapshot} to={comparisonNextSnapshot} />
            )}
            {!incompleteSnapshot && comparisonPreviousSnapshot && comparisonNextSnapshot && (
              <SnapshotDiffFilter from={comparisonPreviousSnapshot} to={comparisonNextSnapshot} />
            )}
            {!incompleteSnapshot && comparison?.diff.some((row) => row.status !== 'unchanged') && (
              <section aria-label="Changed keys">
                <h3 className="text-sm font-medium">Changed keys</h3>
                <ul className="max-h-48 overflow-y-auto space-y-1 text-xs">
                  {comparison.diff.filter((row) => row.status !== 'unchanged').map((row) => (
                    <li key={row.key}><span className="text-text-muted">{row.status}</span>{' '}
                      <code className="break-all">{row.key}</code>
                    </li>
                  ))}
                </ul>
              </section>
            )}

            <div className="pt-2 flex gap-2">
              <button
                onClick={handleCapture}
                aria-keyshortcuts="Control+Shift+S Meta+Shift+S"
                title="Keyboard shortcut: Ctrl+Shift+S or Command+Shift+S"
                className={`flex-1 py-2 px-3 rounded-lg text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer ${
                  ledgerEntries.length === 0
                    ? 'bg-white/5 border border-border-dark/40 text-text-muted hover:bg-white/10'
                    : 'bg-primary text-white hover:bg-primary-hover shadow-[0_0_15px_rgba(165,87,255,0.2)]'
                }`}
              >
                <PlusCircle size={12} />
                Capture
              </button>
              <button
                onClick={handleDownloadDiff}
                aria-label="Download snapshot diff as JSON"
                disabled={Boolean(incompleteSnapshot)}
                className="py-2 px-3 rounded-lg bg-blue-500/10 border border-blue-500/20 hover:bg-blue-500/20 text-blue-400 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                title="Download snapshot diff as JSON"
              >
                <Download size={12} />
                Export
              </button>
              <button
                onClick={handleClearSnapshots}
                aria-label={`Clear all snapshots for ${activeContractId}`}
                className="py-2 px-3 rounded-lg bg-red-500/10 border border-red-500/20 hover:bg-red-500/20 text-red-400 text-xs font-bold transition-all flex items-center justify-center gap-1.5 cursor-pointer"
                title="Clear all snapshot history"
              >
                <Trash2 size={12} />
                Clear
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Snapshot List */}
      {snapshots.length > 0 && (
        <div className="mt-2 flex flex-col gap-2">
          <div className="text-[10px] font-bold text-text-muted uppercase tracking-wider px-1 flex justify-between">
            <span>Captured History</span>
            <span className="text-primary font-bold">({snapshots.length})</span>
          </div>
          <div className="max-h-60 overflow-y-auto space-y-1.5 pr-1 border border-border-dark/30 rounded-lg p-1.5 bg-background-dark/30">
            {snapshots.map((snap, idx) => (
              <div
                key={snap.id}
                className="p-2.5 bg-surface-dark border border-border-dark/60 rounded-lg flex items-center justify-between text-xs hover:border-border-dark hover:bg-surface-dark/80 transition-all"
              >
                <div className="flex flex-col min-w-0 gap-0.5">
                  <span
                    className="text-white font-medium truncate"
                    title={snap.label}
                  >
                    {snap.label || `Snapshot #${idx + 1}`}
                  </span>
                  {Boolean(snap.rejectedEntryCount) && (
                    <span className="text-amber-400">
                      {snap.rejectedEntryCount} entries discarded during restore
                    </span>
                  )}
                  <span className="text-[9px] text-text-muted flex gap-1.5 font-mono">
                    <span>L {formatLedgerSequence(snap.ledgerSequence)}</span>
                    <span>•</span>
                    <span>{Object.keys(snap.ledgerData).length} keys</span>
                  </span>
                </div>
                <button type="button" onClick={() => setViewSnapshotId(snap.id)}
                  aria-label={`View snapshot ${snap.label || `Snapshot #${idx + 1}`}`}
                  className="text-primary text-xs">
                  View
                </button>
                <SnapshotLabelEditor
                  label={snap.label || `Snapshot #${idx + 1}`}
                  onRename={(label) => renameSnapshot(activeContractId, snap.id, label)}
                />
                <button
                  onClick={() =>
                    handleRemoveSnapshot(
                      snap.id,
                      snap.label || `Snapshot #${idx + 1}`,
                    )
                  }
                  aria-label={`Delete snapshot ${snap.label || `Snapshot #${idx + 1}`} for ${activeContractId}`}
                  className="text-text-muted hover:text-red-400 p-1.5 rounded-md hover:bg-red-500/10 transition-all cursor-pointer shrink-0"
                  title="Delete snapshot"
                >
                  <Trash2 size={12} />
                </button>
              </div>
            ))}
          </div>
          {viewedSnapshot && <SnapshotDetail key={viewedSnapshot.id} snapshot={viewedSnapshot} />}
        </div>
      )}
    </div>
  )
}

/**
 * Placeholder tree content - will be replaced with actual tree component
 */
function TreePlaceholder({ filterText }: { filterText: string }) {
  const expandedNodes = useLensStore((state) => state.expandedNodes)
  const toggleExpanded = useLensStore((state) => state.toggleExpanded)
  const normalizedFilter = filterText.trim().toLowerCase()
  const roots = [
    {
      id: 'sidebar:contract-registry',
      label: 'Contract_Registry',
      child: 'Registry_Config',
      type: 'Data',
    },
    {
      id: 'sidebar:system-contracts',
      label: 'System_Contracts',
      child: 'System_Contract_Data',
      type: 'Data',
    },
    {
      id: 'sidebar:wasm-cache',
      label: 'WASM_Cache',
      child: 'Contract_WASM',
      type: 'Code',
    },
  ]
  const visibleRoots = roots.filter((root) =>
    `${root.label} ${root.child} ${root.type}`
      .toLowerCase()
      .includes(normalizedFilter),
  )

  return (
    <div className="space-y-1">
      {visibleRoots.map((root) => {
        const isExpanded = expandedNodes.includes(root.id)
        const childMatches = root.child.toLowerCase().includes(normalizedFilter)

        return (
          <div className="group" key={root.id}>
            <button
              type="button"
              aria-label={`Toggle ${root.label}`}
              aria-expanded={isExpanded}
              onClick={() => toggleExpanded(root.id)}
              className="w-full flex items-center gap-2 py-1.5 px-2 hover:bg-white/5 rounded text-left text-white"
            >
              {isExpanded ? (
                <ChevronDown size={16} className="text-text-muted" />
              ) : (
                <ChevronRight size={16} className="text-text-muted" />
              )}
              <span className="text-amber-500">📁</span>
              <span className="truncate">{root.label}</span>
            </button>
            {(isExpanded || (normalizedFilter && childMatches)) && (
              <div className="pl-4 ml-2 border-l border-border-dark">
                {childMatches && (
                  <div className="flex items-center gap-2 py-1.5 px-2 text-text-muted">
                    <span className="w-4" />
                    <span className="text-blue-400">📄</span>
                    <span className="flex-1 truncate">{root.child}</span>
                    <span className="text-[10px] px-1.5 py-0.5 rounded bg-surface-dark border border-border-dark">
                      {root.type}
                    </span>
                  </div>
                )}
              </div>
            )}
          </div>
        )
      })}
      {visibleRoots.length === 0 && (
        <p className="px-2 py-1.5 text-xs text-text-muted">
          No matching ledger entries
        </p>
      )}
    </div>
  )
}
