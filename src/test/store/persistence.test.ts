import { beforeEach, describe, expect, it, vi } from 'vitest'
import {
  DEFAULT_NETWORK_CONFIG,
  NETWORK_CONFIG_STORAGE_KEY,
  clearPersistedNetworkConfig,
  isValidNetworkConfig,
  mergeNetworkConfig,
  sanitizeNetworkSnapshots,
  sanitizeNetworkWatchlist,
  sanitizeSnapshots,
  sanitizeWatchlist,
  serializeNetworkConfigForStorage,
} from '../../store/persistence'
import {
  DEFAULT_NETWORKS,
  DEFAULT_SNAPSHOT_RETENTION_LIMIT,
} from '../../store/types'
import { useLensStore } from '@/store/lensStore'

// Simple localStorage mock for node environment
const localStorageMock = (function () {
  let store: Record<string, string> = {}
  return {
    getItem: vi.fn((key: string) => store[key] || null),
    setItem: vi.fn((key: string, value: string) => {
      store[key] = value.toString()
    }),
    removeItem: vi.fn((key: string) => {
      delete store[key]
    }),
    clear: vi.fn(() => {
      store = {}
    }),
  }
})()

const corruptHydrationFixtures: Array<unknown> = [
  '{"networkConfig":',
  [],
  { networkConfig: { kind: 'custom', rpcUrl: 42 } },
  { networkConfig: { kind: 'preset', networkId: 'unknown' }, watchlist: null },
]

// Mock window and localStorage globally for this test
Object.defineProperty(global, 'window', { value: global, writable: true })
Object.defineProperty(global, 'localStorage', {
  value: localStorageMock,
  writable: true,
})

describe('persistence', () => {
  beforeEach(() => {
    // Clear localStorage before each test
    clearPersistedNetworkConfig()
    vi.clearAllMocks()
  })

  describe('NETWORK_CONFIG_STORAGE_KEY', () => {
    it('has correct storage key format', () => {
      expect(NETWORK_CONFIG_STORAGE_KEY).toBe('ssl.network-config.v1')
    })
  })

  describe('DEFAULT_NETWORK_CONFIG', () => {
    it('defaults to futurenet', () => {
      expect(DEFAULT_NETWORK_CONFIG).toEqual(DEFAULT_NETWORKS.futurenet)
    })

    it('has valid network config structure', () => {
      expect(isValidNetworkConfig(DEFAULT_NETWORK_CONFIG)).toBe(true)
    })
  })

  describe('isValidNetworkConfig', () => {
    it('returns true for valid network config', () => {
      const validConfig = {
        networkId: 'testnet',
        networkPassphrase: 'Test Network',
        rpcUrl: 'https://rpc.test.com',
      }
      expect(isValidNetworkConfig(validConfig)).toBe(true)
    })

    it('returns true for config with optional horizonUrl', () => {
      const validConfig = {
        networkId: 'mainnet',
        networkPassphrase: 'Public Network',
        rpcUrl: 'https://rpc.main.com',
        horizonUrl: 'https://horizon.main.com',
      }
      expect(isValidNetworkConfig(validConfig)).toBe(true)
    })

    it('returns false for null', () => {
      expect(isValidNetworkConfig(null)).toBe(false)
    })

    it('returns false for undefined', () => {
      expect(isValidNetworkConfig(undefined)).toBe(false)
    })

    it('returns false for non-object', () => {
      expect(isValidNetworkConfig('string')).toBe(false)
      expect(isValidNetworkConfig(123)).toBe(false)
      expect(isValidNetworkConfig(true)).toBe(false)
    })

    it('returns false when networkId is missing', () => {
      const config = {
        networkPassphrase: 'Test Network',
        rpcUrl: 'https://rpc.test.com',
      }
      expect(isValidNetworkConfig(config)).toBe(false)
    })

    it('returns false when networkPassphrase is missing', () => {
      const config = {
        networkId: 'testnet',
        rpcUrl: 'https://rpc.test.com',
      }
      expect(isValidNetworkConfig(config)).toBe(false)
    })

    it('returns false when rpcUrl is missing', () => {
      const config = {
        networkId: 'testnet',
        networkPassphrase: 'Test Network',
      }
      expect(isValidNetworkConfig(config)).toBe(false)
    })

    it('returns false when networkId is empty string', () => {
      const config = {
        networkId: '',
        networkPassphrase: 'Test Network',
        rpcUrl: 'https://rpc.test.com',
      }
      expect(isValidNetworkConfig(config)).toBe(false)
    })

    it('returns false when values are wrong type', () => {
      const config = {
        networkId: 123,
        networkPassphrase: 'Test Network',
        rpcUrl: 'https://rpc.test.com',
      }
      expect(isValidNetworkConfig(config)).toBe(false)
    })
  })

  describe('mergeNetworkConfig', () => {
    const currentState = { networkConfig: DEFAULT_NETWORK_CONFIG }

    it('returns persisted preset config when valid', () => {
      const persistedState = {
        networkConfig: {
          kind: 'preset',
          networkId: 'testnet',
        },
      }
      const result = mergeNetworkConfig(persistedState, currentState)
      expect(result.networkConfig).toEqual(DEFAULT_NETWORKS.testnet)
    })

    it('returns persisted custom config when valid', () => {
      const persistedState = {
        networkConfig: {
          kind: 'custom',
          rpcUrl: 'https://rpc.custom.example.com/',
        },
      }
      const result = mergeNetworkConfig(persistedState, currentState)
      expect(result.networkConfig).toEqual({
        networkId: 'custom',
        networkPassphrase: 'Custom Network',
        rpcUrl: 'https://rpc.custom.example.com',
        horizonUrl: DEFAULT_NETWORKS.futurenet.horizonUrl,
      })
    })

    it('returns current state when persisted state is null', () => {
      const result = mergeNetworkConfig(null, currentState)
      expect(result.networkConfig).toEqual(DEFAULT_NETWORK_CONFIG)
    })

    it('returns current state when persisted state is undefined', () => {
      const result = mergeNetworkConfig(undefined, currentState)
      expect(result.networkConfig).toEqual(DEFAULT_NETWORK_CONFIG)
    })

    it('returns current state when persisted networkConfig is invalid', () => {
      const persistedState = {
        networkConfig: { invalid: 'data' },
      }
      const result = mergeNetworkConfig(persistedState, currentState)
      expect(result.networkConfig).toEqual(DEFAULT_NETWORK_CONFIG)
    })

    it('returns current state when persisted state has no networkConfig', () => {
      const persistedState = {
        someOtherData: 'value',
      }
      const result = mergeNetworkConfig(persistedState, currentState)
      expect(result.networkConfig).toEqual(DEFAULT_NETWORK_CONFIG)
    })

    it('returns current state when persisted state is corrupt JSON', () => {
      const persistedState = 'not an object'
      const result = mergeNetworkConfig(persistedState, currentState)
      expect(result.networkConfig).toEqual(DEFAULT_NETWORK_CONFIG)
    })

    it.each(corruptHydrationFixtures)(
      'falls back safely for corrupt hydration fixture %#',
      (persistedState) => {
        expect(() =>
          mergeNetworkConfig(persistedState, currentState),
        ).not.toThrow()
        expect(
          mergeNetworkConfig(persistedState, currentState).networkConfig,
        ).toEqual(DEFAULT_NETWORK_CONFIG)
      },
    )

    it('hydrates a sanitized watchlist alongside a valid networkConfig', () => {
      const watchlist = {
        C1: [
          {
            contractId: 'C1',
            keyPath: 'counter',
            timestamp: 1,
          },
        ],
      }
      const persistedState = {
        networkConfig: {
          kind: 'preset',
          networkId: 'testnet',
        },
        watchlist,
      }
      const result = mergeNetworkConfig(persistedState, currentState)
      expect(result.networkConfig).toEqual(DEFAULT_NETWORKS.testnet)
      expect(result.watchlist).toEqual({ testnet: watchlist })
    })

    it('keeps a saved label on reload and loads legacy pins without one', () => {
      const persistedState = {
        networkConfig: { kind: 'preset', networkId: 'testnet' },
        watchlist: {
          C1: [
            {
              contractId: 'C1',
              keyPath: 'counter',
              timestamp: 2,
              label: '  Main counter  ',
            },
            { contractId: 'C1', keyPath: 'legacy', timestamp: 1 },
            {
              contractId: 'C1',
              keyPath: 'bad-label',
              timestamp: 1,
              label: 42,
            },
          ],
        },
      }
      const result = mergeNetworkConfig(persistedState, currentState)
      expect(result.watchlist).toEqual({
        testnet: {
          C1: [
            {
              contractId: 'C1',
              keyPath: 'counter',
              timestamp: 2,
              label: 'Main counter',
            },
            { contractId: 'C1', keyPath: 'bad-label', timestamp: 1 },
            { contractId: 'C1', keyPath: 'legacy', timestamp: 1 },
          ],
        },
      })
    })

    it('drops invalid watchlist entries on hydration without crashing', () => {
      const persistedState = {
        networkConfig: {
          kind: 'preset',
          networkId: 'testnet',
        },
        watchlist: {
          C1: [
            { contractId: 'C1', keyPath: 'ok', timestamp: 1 },
            { contractId: 'C1', keyPath: 'bad' },
            'not-an-item',
            null,
            { contractId: 2, keyPath: 'bad', timestamp: 1 },
          ],
          '': [{ contractId: 'C1', keyPath: 'x', timestamp: 1 }],
          C2: 'not-an-array',
        },
      }
      const result = mergeNetworkConfig(persistedState, currentState)
      expect(result.watchlist).toEqual({
        testnet: {
          C1: [{ contractId: 'C1', keyPath: 'ok', timestamp: 1 }],
        },
      })
    })
  })

  describe('sanitizeWatchlist', () => {
    it('returns an empty record for non-object input', () => {
      expect(sanitizeWatchlist(null)).toEqual({})
      expect(sanitizeWatchlist('x')).toEqual({})
      expect(sanitizeWatchlist(undefined)).toEqual({})
    })

    it('drops contracts with empty keys or non-array items', () => {
      const result = sanitizeWatchlist({
        C1: [{ contractId: 'C1', keyPath: 'k', timestamp: 1 }],
        '': [{ contractId: 'C1', keyPath: 'k', timestamp: 1 }],
        C2: 'nope',
      })
      expect(result).toEqual({
        C1: [{ contractId: 'C1', keyPath: 'k', timestamp: 1 }],
      })
    })

    it('drops individual malformed items and keeps valid ones', () => {
      const result = sanitizeWatchlist({
        C1: [
          { contractId: 'C1', keyPath: 'k', timestamp: 1 },
          { contractId: 'C1', keyPath: 'k', timestamp: NaN },
          { contractId: 'C1' },
          { keyPath: 'k', timestamp: 1 },
          { contractId: 'C1', keyPath: 1, timestamp: 1 },
        ],
      })
      expect(result.C1).toHaveLength(1)
      expect(result.C1[0].keyPath).toBe('k')
    })

    it('sorts hydrated pins newest first with a key-path tie break', () => {
      const result = sanitizeWatchlist({
        C1: [
          { contractId: 'C1', keyPath: '/z', timestamp: 2 },
          { contractId: 'C1', keyPath: '/b', timestamp: 3 },
          { contractId: 'C1', keyPath: '/a', timestamp: 3 },
        ],
      })

      expect(result.C1.map(({ keyPath }) => keyPath)).toEqual([
        '/a',
        '/b',
        '/z',
      ])
    })

    it('drops future-dated items while preserving present and past items', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-07-27T12:00:00.000Z'))

      try {
        const now = Date.now()

        const result = sanitizeWatchlist({
          C1: [
            {
              contractId: 'C1',
              keyPath: 'present',
              timestamp: now,
            },
            {
              contractId: 'C1',
              keyPath: 'past',
              timestamp: now - 1,
            },
            {
              contractId: 'C1',
              keyPath: 'future',
              timestamp: now + 1,
            },
          ],
        })

        expect(result).toEqual({
          C1: [
            {
              contractId: 'C1',
              keyPath: 'present',
              timestamp: now,
            },
            {
              contractId: 'C1',
              keyPath: 'past',
              timestamp: now - 1,
            },
          ],
        })
      } finally {
        vi.useRealTimers()
      }
    })

    it('omits the contract entirely when every item is future-dated', () => {
      const now = Date.now()
      const result = sanitizeWatchlist({
        C1: [{ contractId: 'C1', keyPath: 'a', timestamp: now + 1000 }],
      })
      expect(result).toEqual({})
    })

    it('handles valid, future-dated, and malformed items together', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-07-27T12:00:00.000Z'))

      try {
        const now = Date.now()

        const result = sanitizeWatchlist({
          C1: [
            { contractId: 'C1', keyPath: 'valid', timestamp: now - 100 },
            { contractId: 'C1', keyPath: 'future', timestamp: now + 100 },
            {
              contractId: 'C1',
              keyPath: 'bad-type',
              timestamp: 'not-a-number',
            },
            null,
          ],
        })

        expect(result).toEqual({
          C1: [
            {
              contractId: 'C1',
              keyPath: 'valid',
              timestamp: now - 100,
            },
          ],
        })
      } finally {
        vi.useRealTimers()
      }
    })

    it('preserves an item added immediately before hydration', () => {
      vi.useFakeTimers()
      vi.setSystemTime(new Date('2026-07-27T12:00:00.000Z'))

      try {
        useLensStore.setState({ watchlist: {} })

        useLensStore.getState().addToWatchlist('C1', '/some/key')

        const result = sanitizeNetworkWatchlist(
          useLensStore.getState().watchlist,
          useLensStore.getState().networkConfig.networkId,
        )

        expect(result.futurenet?.C1).toEqual([
          {
            contractId: 'C1',
            keyPath: '/some/key',
            timestamp: Date.now(),
          },
        ])
      } finally {
        useLensStore.setState({ watchlist: {} })
        vi.useRealTimers()
      }
    })

    it('omits contracts whose items all failed validation', () => {
      const result = sanitizeWatchlist({ C1: [{ bad: true }] })
      expect(result).toEqual({})
    })

    it('keeps valid watchlist buckets separate for each network', () => {
      const result = sanitizeNetworkWatchlist(
        {
          TESTNET: {
            C1: [{ contractId: 'C1', keyPath: 'testnet', timestamp: 1 }],
          },
          FUTURENET: {
            C1: [{ contractId: 'C1', keyPath: 'futurenet', timestamp: 2 }],
          },
        },
        'mainnet',
      )

      expect(result).toEqual({
        testnet: {
          C1: [{ contractId: 'C1', keyPath: 'testnet', timestamp: 1 }],
        },
        futurenet: {
          C1: [{ contractId: 'C1', keyPath: 'futurenet', timestamp: 2 }],
        },
      })
    })

    it('keeps valid snapshot buckets separate for each network', () => {
      const snapshot = (
        contractId: string,
        id: string,
        ledgerSequence: number,
      ) => ({
        id,
        contractId,
        timestamp: 1,
        ledgerSequence,
        ledgerData: {},
      })
      const result = sanitizeNetworkSnapshots(
        {
          TESTNET: { C1: [snapshot('C1', 'testnet', 1)] },
          FUTURENET: { C1: [snapshot('C1', 'futurenet', 2)] },
        },
        'mainnet',
      )

      expect(result).toEqual({
        testnet: { C1: [snapshot('C1', 'testnet', 1)] },
        futurenet: { C1: [snapshot('C1', 'futurenet', 2)] },
      })
    })
  })

  describe('sanitizeSnapshots', () => {
    it('drops malformed snapshots, sanitizes entries, and retains only the newest bounded set', () => {
      const items = Array.from(
        { length: DEFAULT_SNAPSHOT_RETENTION_LIMIT + 3 },
        (_, index) => ({
          id: `snapshot-${index}`,
          contractId: 'C1',
          timestamp: index + 1,
          ledgerSequence: index,
          ledgerData: {
            key1: {
              key: 'key1',
              contractId: 'C1',
              type: 'ContractData',
              value: { count: index },
              lastModifiedLedger: index,
              decodeErrorReason: 'Decoder fallback used',
            },
            invalid: {
              key: 'wrong-key',
              contractId: 'C1',
              type: 'ContractData',
              value: null,
              lastModifiedLedger: index,
            },
          },
        }),
      )

      const sanitized = sanitizeSnapshots({
        C1: [
          ...items,
          { id: 'future', contractId: 'C1', timestamp: Date.now() + 1000 },
          { id: 'bad-ledger', contractId: 'C1', timestamp: 1, ledgerData: [] },
        ],
      })

      expect(sanitized.C1).toHaveLength(DEFAULT_SNAPSHOT_RETENTION_LIMIT)
      expect(sanitized.C1[0].id).toBe('snapshot-3')
      expect(Object.keys(sanitized.C1[0].ledgerData)).toEqual(['key1'])
      expect(sanitized.C1[0].ledgerData.key1.decodeErrorReason).toBe(
        'Decoder fallback used',
      )
    })
  })

  describe('serializeNetworkConfigForStorage', () => {
    it('serializes presets using the compact stored shape', () => {
      expect(
        serializeNetworkConfigForStorage(DEFAULT_NETWORKS.mainnet),
      ).toEqual({
        kind: 'preset',
        networkId: 'mainnet',
      })
    })

    it('serializes custom rpc values safely', () => {
      expect(
        serializeNetworkConfigForStorage({
          networkId: 'custom',
          networkPassphrase: 'Custom Network',
          rpcUrl: 'https://rpc.custom.example.com/',
        }),
      ).toEqual({
        kind: 'custom',
        rpcUrl: 'https://rpc.custom.example.com',
      })
    })
  })

  describe('clearPersistedNetworkConfig', () => {
    it('removes the storage key', () => {
      // Set a value first
      localStorage.setItem(
        NETWORK_CONFIG_STORAGE_KEY,
        JSON.stringify({ test: true }),
      )
      expect(localStorage.getItem(NETWORK_CONFIG_STORAGE_KEY)).not.toBeNull()

      // Clear it
      clearPersistedNetworkConfig()
      expect(localStorage.getItem(NETWORK_CONFIG_STORAGE_KEY)).toBeNull()
    })

    it('does not throw when key does not exist', () => {
      expect(() => clearPersistedNetworkConfig()).not.toThrow()
    })
  })
})
