import { describe, it, expect, beforeEach, vi } from 'vitest'
import { RequestProviderRegistry } from '@katlux/providers'
import { RequestQueue } from '@katlux/providers'
import { EQueueStorage } from '@katlux/providers'

// ============================================================================
// RequestProviderRegistry Tests
// ============================================================================

describe('RequestProviderRegistry', () => {
  // Mock provider with a refresh function
  const makeProvider = () => ({
    refresh: vi.fn().mockResolvedValue(undefined),
    tags: [] as string[]
  })

  beforeEach(() => {
    RequestProviderRegistry.clear()
  })

  it('should register a provider and retrieve it via getEntries()', () => {
    const p = makeProvider()
    RequestProviderRegistry.register(p as any, ['invoices'])
    expect(RequestProviderRegistry.getEntries()).toHaveLength(1)
    expect(RequestProviderRegistry.getEntries()[0].tags).toEqual(['invoices'])
  })

  it('should update tags if the same provider is registered again', () => {
    const p = makeProvider()
    RequestProviderRegistry.register(p as any, ['invoices'])
    RequestProviderRegistry.register(p as any, ['invoices', 'sales'])
    expect(RequestProviderRegistry.getEntries()).toHaveLength(1)
    expect(RequestProviderRegistry.getEntries()[0].tags).toEqual(['invoices', 'sales'])
  })

  it('should unregister a provider', () => {
    const p = makeProvider()
    RequestProviderRegistry.register(p as any, ['invoices'])
    RequestProviderRegistry.unregister(p as any)
    expect(RequestProviderRegistry.getEntries()).toHaveLength(0)
  })

  it('should clear all entries', () => {
    RequestProviderRegistry.register(makeProvider() as any, ['a'])
    RequestProviderRegistry.register(makeProvider() as any, ['b'])
    RequestProviderRegistry.clear()
    expect(RequestProviderRegistry.getEntries()).toHaveLength(0)
  })

  it('should call refresh(true) on providers sharing a notified tag', async () => {
    const p1 = makeProvider()
    const p2 = makeProvider()
    const p3 = makeProvider()
    RequestProviderRegistry.register(p1 as any, ['invoices', 'sales'])
    RequestProviderRegistry.register(p2 as any, ['invoices'])
    RequestProviderRegistry.register(p3 as any, ['products']) // different tag

    await RequestProviderRegistry.notifyMutation(['invoices'])

    expect(p1.refresh).toHaveBeenCalledWith(true)
    expect(p2.refresh).toHaveBeenCalledWith(true)
    expect(p3.refresh).not.toHaveBeenCalled()
  })

  it('should NOT call refresh twice on a provider sharing multiple notified tags', async () => {
    const p = makeProvider()
    RequestProviderRegistry.register(p as any, ['invoices', 'sales'])

    await RequestProviderRegistry.notifyMutation(['invoices', 'sales'])

    expect(p.refresh).toHaveBeenCalledTimes(1)
  })

  it('should not call refresh on any provider when notified tags are empty', async () => {
    const p = makeProvider()
    RequestProviderRegistry.register(p as any, ['invoices'])

    await RequestProviderRegistry.notifyMutation([])

    expect(p.refresh).not.toHaveBeenCalled()
  })

  it('should refreshByTag only providers matching the given tag', async () => {
    const p1 = makeProvider()
    const p2 = makeProvider()
    RequestProviderRegistry.register(p1 as any, ['invoices'])
    RequestProviderRegistry.register(p2 as any, ['products'])

    await RequestProviderRegistry.refreshByTag('invoices')

    expect(p1.refresh).toHaveBeenCalledWith(true)
    expect(p2.refresh).not.toHaveBeenCalled()
  })
})

// ============================================================================
// RequestQueue Tests (using Memory backend — no browser APIs needed)
// ============================================================================

describe('RequestQueue', () => {
  beforeEach(async () => {
    RequestQueue._reset()
    RequestQueue.setStorageBackend(EQueueStorage.Memory)
    RequestProviderRegistry.clear()
    await RequestQueue.init()
  })

  const makeItem = (overrides = {}) => ({
    url:    '/api/test',
    method: 'POST' as const,
    options: { method: 'POST' as const, body: { foo: 'bar' } },
    tags:   ['invoices'],
    label:  'Test operation',
    ...overrides
  })

  it('should enqueue an item and expose it reactively', async () => {
    await RequestQueue.enqueue(makeItem())
    expect(RequestQueue.queue.value).toHaveLength(1)
    expect(RequestQueue.queue.value[0].status).toBe('pending')
    expect(RequestQueue.queue.value[0].flushAttempts).toBe(0)
    expect(RequestQueue.queue.value[0].id).toBeTruthy()
  })

  it('should assign a stable unique ID to each queued item', async () => {
    const id1 = await RequestQueue.enqueue(makeItem())
    const id2 = await RequestQueue.enqueue(makeItem())
    expect(id1).not.toBe(id2)
  })

  it('getQueue() returns all items when no tag filter', async () => {
    await RequestQueue.enqueue(makeItem({ tags: ['a'] }))
    await RequestQueue.enqueue(makeItem({ tags: ['b'] }))
    expect(RequestQueue.getQueue()).toHaveLength(2)
  })

  it('getQueue(tag) returns only items matching the tag', async () => {
    await RequestQueue.enqueue(makeItem({ tags: ['invoices'] }))
    await RequestQueue.enqueue(makeItem({ tags: ['products'] }))
    expect(RequestQueue.getQueue('invoices')).toHaveLength(1)
    expect(RequestQueue.getQueue('products')).toHaveLength(1)
    expect(RequestQueue.getQueue('other')).toHaveLength(0)
  })

  it('discard() removes a pending item', async () => {
    const id = await RequestQueue.enqueue(makeItem())
    await RequestQueue.discard(id)
    expect(RequestQueue.queue.value).toHaveLength(0)
  })

  it('discard() removes a dead-letter item', async () => {
    await RequestQueue.enqueue(makeItem())
    // Manually inject a dead-letter item for this test
    const dl = {
      ...makeItem(),
      id: 'dl-1', createdAt: Date.now(), flushAttempts: 1,
      status: 'pending' as const, failedAt: Date.now(), lastError: 'test'
    }
    RequestQueue.deadLetterQueue.value = [dl]
    await RequestQueue.discard('dl-1')
    expect(RequestQueue.deadLetterQueue.value).toHaveLength(0)
  })

  it('reorder() reorders the pending queue by IDs', async () => {
    const id1 = await RequestQueue.enqueue(makeItem({ label: 'First' }))
    const id2 = await RequestQueue.enqueue(makeItem({ label: 'Second' }))
    const id3 = await RequestQueue.enqueue(makeItem({ label: 'Third' }))

    RequestQueue.reorder([id3, id1, id2])
    expect(RequestQueue.queue.value.map(i => i.label)).toEqual(['Third', 'First', 'Second'])
  })

  it('retryOne() moves a dead-letter item to the FRONT of the pending queue', async () => {
    await RequestQueue.enqueue(makeItem({ label: 'Existing' }))

    const deadItem = {
      ...makeItem({ label: 'Dead' }),
      id: 'dead-1', createdAt: Date.now(), flushAttempts: 2,
      status: 'pending' as const, failedAt: Date.now(), lastError: '500 error', httpStatus: 500
    }
    RequestQueue.deadLetterQueue.value = [deadItem]

    await RequestQueue.retryOne('dead-1')

    expect(RequestQueue.deadLetterQueue.value).toHaveLength(0)
    expect(RequestQueue.queue.value[0].id).toBe('dead-1')
    expect(RequestQueue.queue.value[0].label).toBe('Dead')
  })

  it('flushAll() sends items in FIFO order and removes them on success', async () => {
    const fetchMock = vi.fn().mockResolvedValue({})
    vi.stubGlobal('$fetch', fetchMock)

    await RequestQueue.enqueue(makeItem({ url: '/api/first' }))
    await RequestQueue.enqueue(makeItem({ url: '/api/second' }))

    await RequestQueue.flushAll()

    expect(RequestQueue.queue.value).toHaveLength(0)
    expect(fetchMock).toHaveBeenCalledTimes(2)
    expect(fetchMock.mock.calls[0][0]).toBe('/api/first')
    expect(fetchMock.mock.calls[1][0]).toBe('/api/second')
    vi.unstubAllGlobals()
  })

  it('flushAll() stops on 4xx and moves item to dead-letter', async () => {
    const error4xx = { response: { status: 400 }, message: 'Bad Request', status: 400 }
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValue(error4xx))

    const deadLetterCb = vi.fn()
    RequestQueue.onDeadLetter(deadLetterCb)

    await RequestQueue.enqueue(makeItem({ url: '/api/fail' }))
    await RequestQueue.enqueue(makeItem({ url: '/api/never-reached' }))

    await RequestQueue.flushAll()

    expect(RequestQueue.queue.value).toHaveLength(1)    // second item still in queue
    expect(RequestQueue.deadLetterQueue.value).toHaveLength(1)
    expect(RequestQueue.deadLetterQueue.value[0].httpStatus).toBe(400)
    expect(deadLetterCb).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })

  it('flushAll() stops on 5xx and moves item to dead-letter', async () => {
    const error5xx = { response: { status: 500 }, message: 'Internal Server Error', status: 500 }
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValue(error5xx))

    await RequestQueue.enqueue(makeItem())
    await RequestQueue.flushAll()

    expect(RequestQueue.deadLetterQueue.value).toHaveLength(1)
    expect(RequestQueue.deadLetterQueue.value[0].lastError).toContain('Internal Server Error')
    vi.unstubAllGlobals()
  })

  it('flushAll() keeps item in queue on network error (no response/status)', async () => {
    const networkError = new Error('Network Error') // no .response or .status
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValue(networkError))

    const networkErrorCb = vi.fn()
    RequestQueue.onNetworkError(networkErrorCb)

    await RequestQueue.enqueue(makeItem())
    await RequestQueue.flushAll()

    expect(RequestQueue.queue.value).toHaveLength(1)       // stays in queue
    expect(RequestQueue.deadLetterQueue.value).toHaveLength(0)
    expect(RequestQueue.queue.value[0].flushAttempts).toBe(1)
    expect(networkErrorCb).toHaveBeenCalledTimes(1)
    vi.unstubAllGlobals()
  })

  it('onFlushComplete fires with succeeded tags when at least one item succeeded', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({}))

    const completeCb = vi.fn()
    RequestQueue.onFlushComplete(completeCb)

    await RequestQueue.enqueue(makeItem({ tags: ['invoices'] }))
    await RequestQueue.enqueue(makeItem({ tags: ['sales'] }))
    await RequestQueue.flushAll()

    expect(completeCb).toHaveBeenCalledTimes(1)
    const tags = completeCb.mock.calls[0][0] as string[]
    expect(tags).toContain('invoices')
    expect(tags).toContain('sales')
    vi.unstubAllGlobals()
  })

  it('onFlushComplete does NOT fire if zero items succeeded', async () => {
    const error = { response: { status: 500 }, message: 'fail', status: 500 }
    vi.stubGlobal('$fetch', vi.fn().mockRejectedValue(error))

    const completeCb = vi.fn()
    RequestQueue.onFlushComplete(completeCb)

    await RequestQueue.enqueue(makeItem())
    await RequestQueue.flushAll()

    expect(completeCb).not.toHaveBeenCalled()
    vi.unstubAllGlobals()
  })

  it('registry refresh fires for succeeded tags even when flush stopped mid-way', async () => {
    let callCount = 0
    vi.stubGlobal('$fetch', vi.fn().mockImplementation(() => {
      callCount++
      if (callCount === 1) return Promise.resolve({})
      return Promise.reject({ response: { status: 500 }, message: 'fail', status: 500 })
    }))

    const provider = { refresh: vi.fn().mockResolvedValue(undefined) }
    RequestProviderRegistry.register(provider as any, ['invoices'])

    await RequestQueue.enqueue(makeItem({ tags: ['invoices'], url: '/api/first' }))
    await RequestQueue.enqueue(makeItem({ tags: ['invoices'], url: '/api/second' }))
    await RequestQueue.flushAll()

    // First succeeded → refresh should fire
    expect(provider.refresh).toHaveBeenCalledWith(true)
    // Second failed with 5xx → moved to dead-letter queue
    expect(RequestQueue.queue.value).toHaveLength(0)
    expect(RequestQueue.deadLetterQueue.value).toHaveLength(1)
    vi.unstubAllGlobals()
    RequestProviderRegistry.clear()
  })

  it('flushAll({ tag }) only flushes items matching the given tag', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({}))

    await RequestQueue.enqueue(makeItem({ tags: ['invoices'], url: '/api/invoices' }))
    await RequestQueue.enqueue(makeItem({ tags: ['products'], url: '/api/products' }))

    await RequestQueue.flushAll({ tag: 'invoices' })

    expect(RequestQueue.queue.value).toHaveLength(1)
    expect(RequestQueue.queue.value[0].tags).toContain('products')
    vi.unstubAllGlobals()
  })

  it('flushOne() sends a specific item by ID and triggers its own refresh', async () => {
    vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({}))

    const provider = { refresh: vi.fn().mockResolvedValue(undefined) }
    RequestProviderRegistry.register(provider as any, ['invoices'])

    await RequestQueue.enqueue(makeItem({ url: '/api/first', tags: ['invoices'] }))
    const id2 = await RequestQueue.enqueue(makeItem({ url: '/api/second', tags: ['invoices'] }))

    await RequestQueue.flushOne(id2)

    // Only the second item was sent
    expect(RequestQueue.queue.value).toHaveLength(1)
    expect(RequestQueue.queue.value[0].url).toBe('/api/first')
    expect(provider.refresh).toHaveBeenCalledWith(true)
    vi.unstubAllGlobals()
    RequestProviderRegistry.clear()
  })
})

// ============================================================================
// End-to-End Integration Flow: RequestProvider + RequestQueue + Registry
// ============================================================================

describe('RequestProvider & RequestQueue E2E Integration', () => {
  beforeEach(async () => {
    RequestQueue._reset()
    RequestQueue.setStorageBackend(EQueueStorage.Memory)
    RequestProviderRegistry.clear()
    await RequestQueue.init()
  })

  it('enqueues non-GET mutations into RequestQueue when queue: true option is provided', async () => {
    const { RequestProvider } = await import('@katlux/providers')
    const provider = new RequestProvider()

    const result = await provider.registerRequest('/api/v1/invoices', {
      method: 'POST',
      body: { total: 500 },
      tags: ['invoices'],
      queue: true,
      label: 'Create Invoice #99'
    })

    // Queued operation returns item ID string
    expect(typeof result).toBe('string')
    expect(result).toBeTruthy()
    expect(RequestQueue.queue.value).toHaveLength(1)
    expect(RequestQueue.queue.value[0].label).toBe('Create Invoice #99')
    expect(RequestQueue.queue.value[0].tags).toEqual(['invoices'])
  })

  it('executes direct non-GET mutations immediately and notifies registry when queue is false', async () => {
    const fetchMock = vi.fn().mockResolvedValue({ id: 100 })
    ;(globalThis as any).$fetch = fetchMock

    const { RequestProvider } = await import('@katlux/providers')
    const provider = new RequestProvider()
    ;(provider as any)._useRealRequest = true

    const subscriber = { refresh: vi.fn().mockResolvedValue(undefined) }
    RequestProviderRegistry.register(subscriber as any, ['invoices'])

    const result = await provider.request('/api/v1/invoices', {
      method: 'POST',
      body: { total: 100 },
      tags: ['invoices']
    })

    expect(result).toEqual({ id: 100 })
    expect(RequestQueue.queue.value).toHaveLength(0) // Not enqueued
    expect(fetchMock).toHaveBeenCalledTimes(1)
    expect(subscriber.refresh).toHaveBeenCalledWith(true) // Auto-refreshed subscriber!
  })

  it('handles end-to-end dead-letter recovery flow (enqueue -> fail -> retryOne -> flushSuccess)', async () => {
    const { RequestProvider } = await import('@katlux/providers')
    const provider = new RequestProvider()

    const subscriber = { refresh: vi.fn().mockResolvedValue(undefined) }
    RequestProviderRegistry.register(subscriber as any, ['orders'])

    // 1. Enqueue mutation
    await provider.registerRequest('/api/v1/orders', {
      method: 'POST',
      body: { orderId: 404 },
      tags: ['orders'],
      queue: true,
      label: 'Submit Order 404'
    })

    // 2. Mock network failure (500 Error)
    ;(globalThis as any).$fetch = vi.fn().mockRejectedValue({
      response: { status: 500 },
      message: 'Database connection failed',
      status: 500
    })

    // 3. Flush fails → moves operation to dead-letter queue
    await RequestQueue.flushAll()

    expect(RequestQueue.queue.value).toHaveLength(0)
    expect(RequestQueue.deadLetterQueue.value).toHaveLength(1)
    const deadItemId = RequestQueue.deadLetterQueue.value[0].id
    expect(subscriber.refresh).not.toHaveBeenCalled()

    // 4. Server issue resolved → mock successful $fetch
    ;(globalThis as any).$fetch = vi.fn().mockResolvedValue({ success: true })

    // 5. Retry item from dead-letter back to pending queue
    await RequestQueue.retryOne(deadItemId)
    expect(RequestQueue.deadLetterQueue.value).toHaveLength(0)
    expect(RequestQueue.queue.value).toHaveLength(1)

    // 6. Flush pending queue again
    await RequestQueue.flushAll()

    // 7. Operation succeeds, queue empties, and subscriber refreshes!
    expect(RequestQueue.queue.value).toHaveLength(0)
    expect(subscriber.refresh).toHaveBeenCalledWith(true)
  })
})

