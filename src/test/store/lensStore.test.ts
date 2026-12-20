import { beforeEach, describe, expect, it } from 'vitest'

import { getStoreState, resetStore, useLensStore } from '../../store/lensStore'
import { DEFAULT_NETWORKS } from '../../store/types'

import type { LedgerEntry } from '../../store/types'

describe('lensStore', () => {
  beforeEach(() => {
    resetStore()
  })

  describe('initial state', () => {
    it('initializes with futurenet as default network', () => {
      const state = getStoreState()
      expect(state.networkConfig.networkId).toBe('futurenet')
      expect(state.networkConfig.rpcUrl).toBe(DEFAULT_NETWORKS.futurenet.rpcUrl)
    })

    it('initializes with empty ledger data', () => {
      const state = getStoreState()
      expect(state.ledgerData).toEqual({})
    })

    it('initializes with no expanded nodes', () => {
      const state = getStoreState()
      expect(state.expandedNodes).toEqual([])
      expect(state.expandedNodesByContract).toEqual({})
    })

    it('initializes with no selected key path', () => {
      const state = getStoreState()
      expect(state.selectedKeyPath).toBeNull()
    })
  })

  describe('networkConfig slice', () => {
    it('setNetworkConfig updates network configuration', () => {
      const { setNetworkConfig } = useLensStore.getState()

      setNetworkConfig({ networkId: 'testnet', rpcUrl: 'https://test.rpc.url' })

      const state = getStoreState()
      expect(state.networkConfig.networkId).toBe('testnet')
      expect(state.networkConfig.rpcUrl).toBe('https://test.rpc.url')
      // Original fields should be preserved
      expect(state.networkConfig.networkPassphrase).toBe(
        DEFAULT_NETWORKS.futurenet.networkPassphrase,
      )
    })

    it('setNetworkConfig merges partial updates', () => {
      const { setNetworkConfig } = useLensStore.getState()

      setNetworkConfig({ networkId: 'mainnet' })
      setNetworkConfig({ rpcUrl: 'https://custom.rpc.url' })

      const state = getStoreState()
      expect(state.networkConfig.networkId).toBe('mainnet')
      expect(state.networkConfig.rpcUrl).toBe('https://custom.rpc.url')
    })

    it('resetNetworkConfig restores default network', () => {
      const { setNetworkConfig, resetNetworkConfig } = useLensStore.getState()

      setNetworkConfig({ networkId: 'mainnet', rpcUrl: 'https://custom.url' })
      resetNetworkConfig()

      const state = getStoreState()
      expect(state.networkConfig).toEqual(DEFAULT_NETWORKS.futurenet)
    })
  })

  describe('ledgerData slice', () => {
    const mockEntry: LedgerEntry = {
      key: 'contract:ABC123:Balance',
      contractId: 'ABC123',
      type: 'ContractData',
      durability: 'Persistent',
      value: { balance: 1000 },
      lastModifiedLedger: 12345,
    }

    it('upsertLedgerEntry adds a new entry', () => {
      const { upsertLedgerEntry } = useLensStore.getState()

      upsertLedgerEntry(mockEntry)

      const state = getStoreState()
      expect(state.ledgerData[mockEntry.key]).toEqual(mockEntry)
    })

    it('upsertLedgerEntry updates existing entry', () => {
      const { upsertLedgerEntry } = useLensStore.getState()

      upsertLedgerEntry(mockEntry)
      upsertLedgerEntry({ ...mockEntry, value: { balance: 2000 } })

      const state = getStoreState()
      expect(state.ledgerData[mockEntry.key].value).toEqual({ balance: 2000 })
    })

    it('upsertLedgerEntries adds multiple entries', () => {
      const { upsertLedgerEntries } = useLensStore.getState()

      const entries: Array<LedgerEntry> = [
        mockEntry,
        { ...mockEntry, key: 'contract:DEF456:Balance', contractId: 'DEF456' },
      ]

      upsertLedgerEntries(entries)

      const state = getStoreState()
      expect(Object.keys(state.ledgerData)).toHaveLength(2)
    })

    it('removeLedgerEntry removes an entry', () => {
      const { upsertLedgerEntry, removeLedgerEntry } = useLensStore.getState()

      upsertLedgerEntry(mockEntry)
      removeLedgerEntry(mockEntry.key)

      const state = getStoreState()
      expect(state.ledgerData[mockEntry.key]).toBeUndefined()
    })

    it('clearLedgerData removes all entries', () => {
      const { upsertLedgerEntries, clearLedgerData } = useLensStore.getState()

      upsertLedgerEntries([
        mockEntry,
        { ...mockEntry, key: 'contract:DEF456:Balance' },
      ])
      clearLedgerData()

      const state = getStoreState()
      expect(state.ledgerData).toEqual({})
    })

    it('ledgerData changes do not affect other slices', () => {
      const { upsertLedgerEntry, setNetworkConfig } = useLensStore.getState()

      setNetworkConfig({ networkId: 'testnet' })
      upsertLedgerEntry(mockEntry)

      const state = getStoreState()
      expect(state.networkConfig.networkId).toBe('testnet')
      expect(state.expandedNodes).toEqual([])
    })
  })

  describe('expandedNodes slice', () => {
    it('keeps expansion state independent for normalized contract IDs', () => {
      const {
        toggleExpandedForContract,
        setExpandedForContract,
        collapseAllForContract,
      } = useLensStore.getState()

      toggleExpandedForContract(' cabc ', 'root.child')
      setExpandedForContract('CDEF', 'root.child', true)
      expect(getStoreState().expandedNodesByContract).toEqual({
        CABC: ['root.child'],
        CDEF: ['root.child'],
      })

      collapseAllForContract('cabc')
      expect(getStoreState().expandedNodesByContract).toEqual({
        CDEF: ['root.child'],
      })
    })

    it('setExpanded adds node to expanded list', () => {
      const { setExpanded } = useLensStore.getState()

      setExpanded('node-1', true)

      const state = getStoreState()
      expect(state.expandedNodes).toContain('node-1')
    })

    it('setExpanded removes node from expanded list', () => {
      const { setExpanded } = useLensStore.getState()

      setExpanded('node-1', true)
      setExpanded('node-1', false)

      const state = getStoreState()
      expect(state.expandedNodes).not.toContain('node-1')
    })

    it('setExpanded does not duplicate nodes', () => {
      const { setExpanded } = useLensStore.getState()

      setExpanded('node-1', true)
      setExpanded('node-1', true)

      const state = getStoreState()
      expect(state.expandedNodes.filter((n) => n === 'node-1')).toHaveLength(1)
    })

    it('toggleExpanded toggles node state', () => {
      const { toggleExpanded } = useLensStore.getState()

      toggleExpanded('node-1')
      expect(getStoreState().expandedNodes).toContain('node-1')

      toggleExpanded('node-1')
      expect(getStoreState().expandedNodes).not.toContain('node-1')
    })

    it('expandAll adds multiple nodes', () => {
      const { expandAll } = useLensStore.getState()

      expandAll(['node-1', 'node-2', 'node-3'])

      const state = getStoreState()
      expect(state.expandedNodes).toContain('node-1')
      expect(state.expandedNodes).toContain('node-2')
      expect(state.expandedNodes).toContain('node-3')
    })

    it('ignores blank node ids in setExpanded, toggleExpanded, and expandAll', () => {
      const { setExpanded, toggleExpanded, expandAll } = useLensStore.getState()

      setExpanded('   ', true)
      toggleExpanded('\n')
      expandAll(['node-1', '   ', 'node-2', '  \t  '])

      const state = getStoreState()
      expect(state.expandedNodes).toEqual(['node-1', 'node-2'])
    })

    it('expandAll does not duplicate existing nodes', () => {
      const { setExpanded, expandAll } = useLensStore.getState()

      setExpanded('node-1', true)
      expandAll(['node-1', 'node-2'])

      const state = getStoreState()
      expect(state.expandedNodes.filter((n) => n === 'node-1')).toHaveLength(1)
    })

    it('collapseAll removes all expanded nodes', () => {
      const { expandAll, collapseAll } = useLensStore.getState()

      expandAll(['node-1', 'node-2', 'node-3'])
      collapseAll()

      const state = getStoreState()
      expect(state.expandedNodes).toEqual([])
    })

    it('expandedNodes changes do not affect other slices', () => {
      const { toggleExpanded, upsertLedgerEntry } = useLensStore.getState()

      const mockEntry: LedgerEntry = {
        key: 'test-key',
        contractId: 'ABC',
        type: 'ContractData',
        value: {},
        lastModifiedLedger: 1,
      }

      upsertLedgerEntry(mockEntry)
      toggleExpanded('node-1')

      const state = getStoreState()
      expect(state.ledgerData['test-key']).toBeDefined()
      expect(state.networkConfig.networkId).toBe('futurenet')
    })
  })

  describe('watchlist actions', () => {
    it('ignores blank contract ids and key paths', () => {
      const { addToWatchlist, getWatchlistForContract } =
        useLensStore.getState()

      addToWatchlist('   ', ' /path/to/key ')
      addToWatchlist('contract-1', '   ')
      addToWatchlist('contract-1', '   ')

      const watchlist = getWatchlistForContract('contract-1')
      expect(watchlist).toEqual([])
    })

    it('trims values before duplicate checks and storage', () => {
      const { addToWatchlist, getWatchlistForContract } =
        useLensStore.getState()

      addToWatchlist('contract-1', '  /path/to/key  ')
      addToWatchlist('contract-1', '/path/to/key')

      const watchlist = getWatchlistForContract('contract-1')
      expect(watchlist).toHaveLength(1)
      expect(watchlist[0].keyPath).toBe('/path/to/key')
    })

    it('stores a trimmed, size-capped label and can rename or clear it', () => {
      const { addToWatchlist, setWatchlistLabel, getWatchlistForContract } =
        useLensStore.getState()

      addToWatchlist('contract-1', '/a', '  Main counter  ')
      addToWatchlist('contract-1', '/b', 'x'.repeat(60))
      let watchlist = getWatchlistForContract('contract-1')
      expect(watchlist.find((i) => i.keyPath === '/a')?.label).toBe(
        'Main counter',
      )
      expect(watchlist.find((i) => i.keyPath === '/b')?.label).toHaveLength(40)

      expect(setWatchlistLabel('contract-1', '/a', '  Renamed ')).toBe(true)
      expect(setWatchlistLabel('contract-1', '/missing', 'Nope')).toBe(false)
      watchlist = getWatchlistForContract('contract-1')
      expect(watchlist.find((i) => i.keyPath === '/a')?.label).toBe('Renamed')

      setWatchlistLabel('contract-1', '/a', '   ')
      watchlist = getWatchlistForContract('contract-1')
      expect(watchlist.find((i) => i.keyPath === '/a')?.label).toBeUndefined()
    })
  })

  describe('selectedKeyPath slice', () => {
    it('setSelectedKeyPath sets selected path', () => {
      const { setSelectedKeyPath } = useLensStore.getState()

      setSelectedKeyPath('contract.entry-0-value')
      expect(getStoreState().selectedKeyPath).toBe('contract.entry-0-value')
    })

    it('setActiveContractId clears selection while retaining prior snapshots', () => {
      const { addSnapshot, setSelectedKeyPath, setActiveContractId } =
        useLensStore.getState()

      addSnapshot(
        'old-contract',
        {
          a: {
            key: 'a',
            contractId: 'old-contract',
            type: 'ContractData',
            value: { ok: true },
            lastModifiedLedger: 1,
          },
        },
        0,
      )
      setSelectedKeyPath('contract.entry-0-value')
      setActiveContractId('new-contract')

      expect(getStoreState().selectedKeyPath).toBeNull()
      expect(
        getStoreState().snapshots.futurenet?.['old-contract'],
      ).toHaveLength(1)
      expect(getStoreState().activeContractId).toBe('new-contract')
    })

    it('setSelectedKeyPath replaces existing selected path', () => {
      const { setSelectedKeyPath } = useLensStore.getState()

      setSelectedKeyPath('first.path')
      setSelectedKeyPath('second.path')
      expect(getStoreState().selectedKeyPath).toBe('second.path')
    })

    it('clearSelectedKeyPath clears selected path', () => {
      const { setSelectedKeyPath, clearSelectedKeyPath } =
        useLensStore.getState()

      setSelectedKeyPath('first.path')
      clearSelectedKeyPath()
      expect(getStoreState().selectedKeyPath).toBeNull()
    })
  })
})
