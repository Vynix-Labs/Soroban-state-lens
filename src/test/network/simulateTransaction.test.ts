import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import {
  mapSimulationAuthError,
  simulateTransaction,
  simulateTransactionAdapter,
} from '../../lib/network/simulateTransaction'
import { extractFootprintKeys } from '../../lib/network/footprint'

// Allow vi.mock to hoist before imports
vi.mock('../../lib/rpc/toRpcRequestId', () => ({
  toRpcRequestId: vi.fn(() => 1),
}))

describe('mapSimulationAuthError', () => {
  it('returns the original message when no auth pattern matches', () => {
    expect(mapSimulationAuthError('Some other failure')).toBe(
      'Some other failure',
    )
  })

  it('maps invalid auth entries to an actionable message', () => {
    expect(mapSimulationAuthError('Invalid auth entry')).toContain(
      'Authorization entry is invalid',
    )
  })

  it('maps missing auth entries to an actionable message', () => {
    expect(mapSimulationAuthError('Missing auth entry')).toContain(
      'Authorization entry is missing',
    )
  })

  it('maps auth failures to an actionable message', () => {
    expect(mapSimulationAuthError('Auth failed')).toContain(
      'Authorization failed',
    )
  })

  it('maps invalid signatures to an actionable message', () => {
    expect(mapSimulationAuthError('Invalid signature')).toContain(
      'Authorization signature is invalid',
    )
  })

  it('matches case-insensitively', () => {
    expect(mapSimulationAuthError('INVALID AUTH')).toContain(
      'Authorization entry is invalid',
    )
  })
})

describe('simulateTransactionAdapter', () => {
  it('should return success false when response is null', () => {
    const result = simulateTransactionAdapter(null)
    expect(result.success).toBe(false)
    expect(result.error).toBe('No response provided')
  })

  it('should return success false when response is undefined', () => {
    const result = simulateTransactionAdapter(undefined)
    expect(result.success).toBe(false)
    expect(result.error).toBe('No response provided')
  })

  it('should return success false when response has error', () => {
    const result = simulateTransactionAdapter({ error: 'Transaction failed' })
    expect(result.success).toBe(false)
    expect(result.error).toBe('Transaction failed')
  })

  it('maps auth errors from the response body', () => {
    const result = simulateTransactionAdapter({ error: 'Invalid auth entry' })
    expect(result.success).toBe(false)
    expect(result.error).toContain('Authorization entry is invalid')
  })

  it('should return typed response shape on success', () => {
    const response = {
      latestLedger: 100,
      results: [{ xdr: 'some-xdr', auth: [] }],
      footprint: {
        readOnly: ['key1', 'key2'],
        readWrite: ['key3'],
      },
    }
    const result = simulateTransactionAdapter(response)
    expect(result.success).toBe(true)
    expect(result.latestLedger).toBe(100)
    expect(result.results).toHaveLength(1)
    expect(result.footprint?.readOnly).toEqual(['key1', 'key2'])
    expect(result.footprint?.readWrite).toEqual(['key3'])
  })

  it('should handle missing footprint safely', () => {
    const result = simulateTransactionAdapter({ latestLedger: 50 })
    expect(result.success).toBe(true)
    expect(result.footprint?.readOnly).toEqual([])
    expect(result.footprint?.readWrite).toEqual([])
  })

  it('should handle empty results safely', () => {
    const result = simulateTransactionAdapter({ latestLedger: 50, results: [] })
    expect(result.success).toBe(true)
    expect(result.results).toEqual([])
  })

  it('normalizes simulation footprint keys deterministically', () => {
    const result = simulateTransactionAdapter({
      footprint: {
        readOnly: [' z-key ', 'a-key', 'z-key', '  '],
        readWrite: [' write ', '', 'write'],
      },
    })

    expect(result).toMatchObject({
      success: true,
      footprint: {
        readOnly: ['a-key', 'z-key'],
        readWrite: ['write'],
      },
    })
  })

  it.each([-1, 1.5, NaN, Infinity, -Infinity])(
    'rejects invalid latest ledger metadata: %s',
    (latestLedger) => {
      expect(simulateTransactionAdapter({ latestLedger })).toEqual({
        success: false,
        error: 'Invalid latest ledger value',
      })
    },
  )

  it('filters malformed result records while keeping valid siblings', () => {
    const result = simulateTransactionAdapter({
      results: [
        { xdr: 'valid-xdr', auth: [] },
        null,
        { xdr: 42 },
        { auth: 'invalid-auth' },
        ['not', 'a', 'record'],
        { unexpected: true },
        { auth: [{ credentials: 'valid' }] },
      ],
    })

    expect(result.results).toEqual([
      { xdr: 'valid-xdr', auth: [] },
      { auth: [{ credentials: 'valid' }] },
    ])
  })

  it('treats a non-array result collection as empty', () => {
    const result = simulateTransactionAdapter({
      results: { xdr: 'not-an-array' },
    })

    expect(result.success).toBe(true)
    expect(result.results).toEqual([])
  })

  it('accepts a nonnegative integer latest ledger', () => {
    expect(simulateTransactionAdapter({ latestLedger: 100 })).toMatchObject({
      success: true,
      latestLedger: 100,
    })
  })

  it('should preserve valid latestLedger values including zero', () => {
    expect(simulateTransactionAdapter({ latestLedger: 0 }).latestLedger).toBe(0)
    expect(simulateTransactionAdapter({ latestLedger: 100 }).latestLedger).toBe(
      100,
    )
    expect(
      simulateTransactionAdapter({ latestLedger: Number.MAX_SAFE_INTEGER })
        .latestLedger,
    ).toBe(Number.MAX_SAFE_INTEGER)
  })

  it('should sanitize malformed footprint sections to empty arrays', () => {
    const result = simulateTransactionAdapter({
      latestLedger: 50,
      footprint: {
        readOnly: 'not-an-array' as unknown as Array<string>,
        readWrite: ['key1', 2, 'key2'] as unknown as Array<string>,
      },
    })

    expect(result.success).toBe(true)
    expect(result.footprint?.readOnly).toEqual([])
    expect(result.footprint?.readWrite).toEqual([])
  })
})

describe('extractFootprintKeys', () => {
  it('should return empty arrays when footprint is null', () => {
    const result = extractFootprintKeys(null)
    expect(result.readOnly).toEqual([])
    expect(result.readWrite).toEqual([])
  })

  it('should return empty arrays when footprint is undefined', () => {
    const result = extractFootprintKeys(undefined)
    expect(result.readOnly).toEqual([])
    expect(result.readWrite).toEqual([])
  })

  it('should return empty arrays when footprint is empty', () => {
    const result = extractFootprintKeys({})
    expect(result.readOnly).toEqual([])
    expect(result.readWrite).toEqual([])
  })

  it('should deduplicate readOnly keys', () => {
    const result = extractFootprintKeys({
      readOnly: ['key1', 'key2', 'key1', 'key3', 'key2'],
    })
    expect(result.readOnly).toEqual(['key1', 'key2', 'key3'])
  })

  it('should deduplicate readWrite keys', () => {
    const result = extractFootprintKeys({
      readWrite: ['keyA', 'keyB', 'keyA'],
    })
    expect(result.readWrite).toEqual(['keyA', 'keyB'])
  })

  it('should return stable sorted ordering', () => {
    const result = extractFootprintKeys({
      readOnly: ['zzz', 'aaa', 'mmm'],
      readWrite: ['ccc', 'aaa'],
    })
    expect(result.readOnly).toEqual(['aaa', 'mmm', 'zzz'])
    expect(result.readWrite).toEqual(['aaa', 'ccc'])
  })

  it('should handle missing readOnly or readWrite safely', () => {
    const result1 = extractFootprintKeys({ readOnly: ['key1'] })
    expect(result1.readOnly).toEqual(['key1'])
    expect(result1.readWrite).toEqual([])

    const result2 = extractFootprintKeys({ readWrite: ['key1'] })
    expect(result2.readOnly).toEqual([])
    expect(result2.readWrite).toEqual(['key1'])
  })

  it('should trim whitespace, drop blanks, and deduplicate legacy keys', () => {
    const result = extractFootprintKeys({
      readOnly: [' key1 ', 'key1', '   '],
      readWrite: [' key2', 'key2 ', '', 'key2'],
    })
    expect(result.readOnly).toEqual(['key1'])
    expect(result.readWrite).toEqual(['key2'])
  })
})

describe('simulateTransaction request helper', () => {
  const mockRpcUrl = 'https://test.rpc.url'

  beforeEach(() => {
    vi.stubGlobal('fetch', vi.fn())
  })

  afterEach(() => {
    vi.unstubAllGlobals()
    vi.clearAllMocks()
  })

  it('returns a parsed success response', async () => {
    const rpcResponse = {
      jsonrpc: '2.0',
      id: 1,
      result: {
        latestLedger: 100,
        results: [{ xdr: 'some-xdr', auth: [] }],
        footprint: {
          readOnly: ['key1'],
          readWrite: ['key2'],
        },
      },
    }
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(rpcResponse),
    } as Response)

    const result = await simulateTransaction({
      rpcUrl: mockRpcUrl,
      transaction: 'base64-xdr',
    })

    expect(result.success).toBe(true)
    expect(result.latestLedger).toBe(100)
    expect(result.results).toHaveLength(1)
    expect(result.footprint?.readOnly).toEqual(['key1'])
    expect(result.footprint?.readWrite).toEqual(['key2'])
    expect(fetch).toHaveBeenCalledWith(
      mockRpcUrl,
      expect.objectContaining({
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: expect.stringContaining('"method":"simulateTransaction"'),
      }),
    )
    expect(
      JSON.parse(vi.mocked(fetch).mock.calls[0][1]?.body as string),
    ).toMatchObject({
      jsonrpc: '2.0',
      method: 'simulateTransaction',
      params: { transaction: 'base64-xdr' },
    })
  })

  it('aborts an older submit and ignores its late response', async () => {
    let resolveFirst: (response: Response) => void = () => {}
    let resolveSecond: (response: Response) => void = () => {}
    let firstSignal: AbortSignal | undefined
    vi.mocked(fetch)
      .mockImplementationOnce((_input, init) => {
        firstSignal = init?.signal as AbortSignal
        return new Promise((resolve) => {
          resolveFirst = resolve
        })
      })
      .mockImplementationOnce(
        () =>
          new Promise((resolve) => {
            resolveSecond = resolve
          }),
      )

    const firstRequest = simulateTransaction({
      rpcUrl: mockRpcUrl,
      transaction: 'older-xdr',
    })
    const secondRequest = simulateTransaction({
      rpcUrl: mockRpcUrl,
      transaction: 'newer-xdr',
    })

    expect(firstSignal?.aborted).toBe(true)

    resolveSecond({
      ok: true,
      json: () =>
        Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: { latestLedger: 2 },
        }),
    } as Response)
    const secondResult = await secondRequest

    resolveFirst({
      ok: true,
      json: () =>
        Promise.resolve({
          jsonrpc: '2.0',
          id: 1,
          result: { latestLedger: 1 },
        }),
    } as Response)
    const firstResult = await firstRequest

    expect(secondResult.success).toBe(true)
    expect(secondResult.latestLedger).toBe(2)
    expect(firstResult).toEqual({ success: false, error: 'Request aborted' })
  })

  it('returns a handled error on JSON-RPC error', async () => {
    const rpcResponse = {
      jsonrpc: '2.0',
      id: 1,
      error: { code: -32602, message: 'Invalid params' },
    }
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(rpcResponse),
    } as Response)

    const result = await simulateTransaction({
      rpcUrl: mockRpcUrl,
      transaction: 'base64-xdr',
    })

    expect(result.success).toBe(false)
    expect(result.error).toContain('RPC Error')
  })

  it('maps JSON-RPC auth errors to actionable messages', async () => {
    const rpcResponse = {
      jsonrpc: '2.0',
      id: 1,
      error: { code: -32000, message: 'Invalid auth entry' },
    }
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve(rpcResponse),
    } as Response)

    const result = await simulateTransaction({
      rpcUrl: mockRpcUrl,
      transaction: 'base64-xdr',
    })

    expect(result.success).toBe(false)
    expect(result.error).toContain('Authorization entry is invalid')
  })

  it('returns a handled error on HTTP failure', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: false,
      status: 500,
      statusText: 'Internal Server Error',
      text: () => Promise.resolve(''),
    } as Response)

    const result = await simulateTransaction({
      rpcUrl: mockRpcUrl,
      transaction: 'base64-xdr',
    })

    expect(result.success).toBe(false)
    expect(result.error).toContain('HTTP 500')
  })

  it('returns a handled error on malformed JSON-RPC', async () => {
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: () => Promise.resolve({ not: 'rpc' }),
    } as Response)

    const result = await simulateTransaction({
      rpcUrl: mockRpcUrl,
      transaction: 'base64-xdr',
    })

    expect(result.success).toBe(false)
    expect(result.error).toContain('Invalid JSON-RPC')
  })

  it('returns a handled error when the transaction XDR is empty', async () => {
    const result = await simulateTransaction({
      rpcUrl: mockRpcUrl,
      transaction: '',
    })

    expect(result.success).toBe(false)
    expect(result.error).toContain('required')
    expect(fetch).not.toHaveBeenCalled()
  })

  it('returns a handled abort error when the caller signal is aborted', async () => {
    const controller = new AbortController()
    controller.abort()
    vi.mocked(fetch).mockRejectedValue(
      new DOMException('The operation was aborted.', 'AbortError'),
    )

    const result = await simulateTransaction({
      rpcUrl: mockRpcUrl,
      transaction: 'base64-xdr',
      signal: controller.signal,
    })

    expect(result.success).toBe(false)
    expect(result.error).toBe('Request aborted')
  })

  it('returns a handled error on network failure', async () => {
    vi.mocked(fetch).mockRejectedValue(new TypeError('Failed to fetch'))

    const result = await simulateTransaction({
      rpcUrl: mockRpcUrl,
      transaction: 'base64-xdr',
    })

    expect(result.success).toBe(false)
    expect(result.error).toBe('Failed to fetch')
  })

  it('returns a handled error when success response id does not match request id', async () => {
    // toRpcRequestId is mocked to return 1; response carries id: 9999
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          jsonrpc: '2.0',
          id: 9999,
          result: { latestLedger: 100, results: [] },
        }),
    } as Response)

    const result = await simulateTransaction({
      rpcUrl: mockRpcUrl,
      transaction: 'base64-xdr',
    })

    expect(result.success).toBe(false)
    expect(result.error).toContain('Invalid JSON-RPC')
  })

  it('returns a handled error when error response id does not match request id', async () => {
    // toRpcRequestId is mocked to return 1; response carries id: 9999
    vi.mocked(fetch).mockResolvedValue({
      ok: true,
      json: () =>
        Promise.resolve({
          jsonrpc: '2.0',
          id: 9999,
          error: { code: -32600, message: 'Invalid Request' },
        }),
    } as Response)

    const result = await simulateTransaction({
      rpcUrl: mockRpcUrl,
      transaction: 'base64-xdr',
    })

    expect(result.success).toBe(false)
    expect(result.error).toContain('Invalid JSON-RPC')
  })
})

it('preserves decimal resource fees without numeric conversion', () => {
  expect(
    simulateTransactionAdapter({ minResourceFee: '90071992547409931234' })
      .minResourceFee,
  ).toBe('90071992547409931234')
  expect(
    simulateTransactionAdapter({ minResourceFee: 'invalid' }).minResourceFee,
  ).toBeUndefined()
  expect(simulateTransactionAdapter({}).minResourceFee).toBeUndefined()
})
