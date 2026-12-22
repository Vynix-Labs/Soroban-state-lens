import { Button, Card, Heading } from '@stellar/design-system'
import { createFileRoute, redirect } from '@tanstack/react-router'
import { useEffect, useLayoutEffect, useRef, useState } from 'react'
import { filterWatchlist } from '../../../store/filterWatchlist'
import { useLensStore, useWatchlist } from '../../../store/lensStore'
import { MAX_WATCHLIST_LABEL_LENGTH } from '../../../store/watchlistLabel'
import { PinnedTime } from '../../../components/global/PinnedTime'
import { WatchlistKeyPreview } from '../../../components/global/WatchlistKeyPreview'
import { validateContractRouteParam } from './-validateContractRouteParam'
import { watchlistQuery } from './-watchlistQuery'
import { watchlistExplorerTarget } from './-watchlistExplorerTarget'
import { nextWatchlistFocusKey } from './-watchlistFocus'
import { canonicalWatchlistKey } from './-canonicalWatchlistKey'
import type { WatchlistItem } from '../../../store/types'

export const Route = createFileRoute('/contracts/$contractId/watchlist')({
  component: WatchlistRoute,
  beforeLoad: ({ params }) => {
    const result = validateContractRouteParam(params.contractId)
    if (!result.ok) {
      console.error(`Invalid contract ID: ${result.reason}`)
      throw redirect({ to: '/' })
    }

    return {
      normalizedContractId: result.contractId,
    }
  },
})

function WatchlistRoute() {
  const { contractId } = Route.useParams()
  const { normalizedContractId } = Route.useRouteContext()
  const navigate = Route.useNavigate()
  const watchlistItems = useWatchlist(normalizedContractId)
  const [search, setSearch] = useState('')
  const filteredItems = filterWatchlist(watchlistItems, search)
  const removeFromWatchlist = useLensStore((state) => state.removeFromWatchlist)
  const setWatchlistLabel = useLensStore((state) => state.setWatchlistLabel)
  const query = watchlistQuery(normalizedContractId, watchlistItems.map((item) => item.keyPath))
  const openAll = () => {
    if (!query.keys.length) return
    void navigate({ to: '/contracts/$contractId/explorer', params: { contractId: normalizedContractId },
      search: { keys: query.keys.join(','), mode: 'live' } })
  }
  const restoreWatchlistItem = useLensStore((state) => state.restoreWatchlistItem)
  const networkId = useLensStore((state) => state.networkConfig.networkId)
  const [undo, setUndo] = useState<{ item: WatchlistItem; networkId: string } | null>(null)
  useEffect(() => { setUndo(null) }, [normalizedContractId, networkId])
  useEffect(() => {
    if (!undo) return
    const timer = setTimeout(() => setUndo(null), 8000)
    return () => clearTimeout(timer)
  }, [undo])
  const actions = useRef(new Map<string, HTMLSpanElement>())
  const emptyHeading = useRef<HTMLDivElement>(null)
  const pendingFocus = useRef<{ key: string | null } | null>(null)
  useLayoutEffect(() => {
    if (!pendingFocus.current) return
    const { key } = pendingFocus.current
    pendingFocus.current = null
    if (key) actions.current.get(key)?.querySelector('button')?.focus()
    else emptyHeading.current?.focus()
  })
  const [copyStatus, setCopyStatus] = useState('')
  const copyKey = async (key: string) => {
    try {
      await navigator.clipboard.writeText(key)
      setCopyStatus('Key copied.')
    } catch {
      setCopyStatus('Could not copy the key.')
    }
  }

  const handleInspect = (keyPath: string) => {
    void navigate({
      to: '/contracts/$contractId/inspect/$keyPath',
      params: { contractId: normalizedContractId, keyPath },
    })
  }

  const handleRemove = (item: WatchlistItem) => {
    pendingFocus.current = { key: nextWatchlistFocusKey(filteredItems.map((entry) => entry.keyPath), item.keyPath) }
    removeFromWatchlist(normalizedContractId, item.keyPath)
    setUndo({ item, networkId })
  }

  const openExplorer = (keyPath: string) => {
    const target = watchlistExplorerTarget(normalizedContractId, keyPath)
    if (target) void navigate({ to: '/contracts/$contractId/explorer', ...target })
  }

  return (
    <div className="flex flex-col gap-6 p-6 lg:p-10 max-w-6xl mx-auto w-full">
      <header className="flex flex-col md:flex-row md:items-end justify-between gap-4 border-b border-border-dark pb-6">
        <div className="flex flex-col gap-2">
          <div className="flex items-center gap-3">
            <span className="px-2 py-0.5 rounded bg-primary/20 text-primary text-[10px] font-bold uppercase tracking-wider font-mono">
              Watchlist
            </span>
          </div>
          <Heading size="lg" as="h1" className="font-mono break-all text-white">
            {normalizedContractId || contractId}
          </Heading>
        </div>
      </header>
      <input aria-label="Search saved pins" placeholder="Search labels or keys" value={search}
        onChange={(event) => setSearch(event.target.value)} />
      {watchlistItems.length > 0 && filteredItems.length === 0 && <p role="status">No matching pins.</p>}
      {watchlistItems.length > 0 && <div>
        {query.skipped > 0 && <p role="status">{query.skipped} incompatible or excess pins will be skipped.</p>}
        <Button variant="secondary" size="sm" disabled={!query.keys.length} onClick={openAll}>
          Open valid keys in Explorer
        </Button>
      </div>}
      {undo && undo.item.contractId === normalizedContractId && undo.networkId === networkId && (
        <div role="status">Pin removed. <Button variant="secondary" size="sm" onClick={() => {
          restoreWatchlistItem(undo.item)
          setUndo(null)
        }}>Undo</Button></div>
      )}
      <div role="status">{copyStatus}</div>

      {watchlistItems.length === 0 ? (
        <Card>
          <div className="p-6 space-y-4">
            <div ref={emptyHeading} tabIndex={-1}>
              <Heading size="sm" as="h2" className="text-white font-bold">No saved watchlist items</Heading>
            </div>
            <p className="text-text-muted text-sm">
              You do not have any pinned keys for this contract yet. Navigate
              from discovery or inspect a key to add items to the watchlist.
            </p>
          </div>
        </Card>
      ) : (
        <div className="space-y-4">
          {filteredItems.map((item) => (
            <Card key={item.keyPath}>
              <div className="p-4 flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
                <div className="min-w-0">
                  <WatchlistKeyPreview keyPath={item.keyPath} />
                  {item.label && <div>{item.label}</div>}
                  <form key={item.label || ''} onSubmit={(event) => {
                    event.preventDefault()
                    const label = new FormData(event.currentTarget).get('label')
                    if (typeof label === 'string') setWatchlistLabel(normalizedContractId, item.keyPath, label)
                  }}>
                    <input aria-label="Pin label" name="label" defaultValue={item.label || ''} maxLength={MAX_WATCHLIST_LABEL_LENGTH} />
                    <button type="submit">Save label</button>
                  </form>
                  <div className="text-xs text-text-muted mt-1">
                    Pinned <PinnedTime timestamp={item.timestamp} />
                  </div>
                </div>

                <div className="flex flex-col gap-2 sm:flex-row sm:items-center">
                  {canonicalWatchlistKey(normalizedContractId, item.keyPath) && (
                    <Button variant="secondary" size="sm" onClick={() => {
                      const key = canonicalWatchlistKey(normalizedContractId, item.keyPath)
                      if (key) void copyKey(key)
                    }}>Copy key XDR</Button>
                  )}
                  <Button
                    variant="secondary"
                    size="sm"
                    disabled={!watchlistExplorerTarget(normalizedContractId, item.keyPath)}
                    onClick={() => openExplorer(item.keyPath)}
                  >
                    Open in Explorer
                  </Button>
                  <Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleInspect(item.keyPath)}
                  >
                    Inspect
                  </Button>
                  <span ref={(element) => {
                    if (element) actions.current.set(item.keyPath, element)
                    else actions.current.delete(item.keyPath)
                  }}><Button
                    variant="secondary"
                    size="sm"
                    onClick={() => handleRemove(item)}
                  >
                    Remove
                  </Button></span>
                </div>
              </div>
            </Card>
          ))}
        </div>
      )}
    </div>
  )
}
