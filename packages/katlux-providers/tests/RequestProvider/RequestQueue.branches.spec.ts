import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest'
import { RequestQueue } from '#providers/RequestProvider/RequestQueue'
import { EQueueStorage } from '#providers/types'

describe('RequestQueue — branch coverage', () => {
	beforeEach(() => {
		RequestQueue._reset()
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
	})

	afterEach(() => {
		RequestQueue._reset()
		vi.restoreAllMocks()
	})

	it('resolves URLs, enqueues sanitized operations, notifies subscribers, and delegates body serialization', async () => {
		expect(RequestQueue.resolveFullRequestUrl('/api/test', { a: 1 })).toBe('/api/test?a=1')
		expect(RequestQueue.resolveFullRequestUrl('/api/test?x=0', { a: 1 })).toBe('/api/test?x=0&a=1')
		expect(RequestQueue.resolveFullRequestUrl('/api/test')).toBe('/api/test')

		const listener = vi.fn()
		const unsubscribe = RequestQueue.subscribe(listener)

		const id = await RequestQueue.enqueue({
			url: '/api/items',
			method: 'POST',
			tags: ['items'],
			options: {
				headers: { Authorization: 'Bearer secret', 'X-Trace': 't1' },
				body: JSON.stringify({ name: 'Item 1' }),
			},
		})

		expect(typeof id).toBe('string')
		expect(id.length).toBeGreaterThan(0)
		expect(RequestQueue.queue).toHaveLength(1)
		expect(RequestQueue.queue[0]).toMatchObject({
			id,
			url: '/api/items',
			method: 'POST',
			tags: ['items'],
			status: 'pending',
			flushAttempts: 0,
			options: {
				headers: { 'X-Trace': 't1' },
				body: JSON.stringify({ name: 'Item 1' }),
			},
		})
		expect(RequestQueue.getQueue('items')).toHaveLength(1)
		expect(RequestQueue.getQueue('other')).toEqual([])
		expect(listener).toHaveBeenCalled()

		// Unsubscribing stops further notifications
		const callsBeforeUnsub = listener.mock.calls.length
		unsubscribe()
		RequestQueue.notify()
		expect(listener).toHaveBeenCalledTimes(callsBeforeUnsub)

		// Static serializeBody / reconstituteBody facade round-trip
		const serialized = await RequestQueue.serializeBody(new Uint8Array([7, 8, 9]))
		expect(serialized.__katlux_type).toBe('Uint8Array')
		expect(Array.from(RequestQueue.reconstituteBody(serialized))).toEqual([7, 8, 9])
	})

	it('enforces maxPayloadSize, maxQueueSize eviction to deadLetterQueue, and maxDeadLetterSize cap', async () => {
		const deadLetterCb = vi.fn()
		RequestQueue.onDeadLetter(deadLetterCb)
		RequestQueue.setMaxPayloadSize(80)
		RequestQueue.setMaxQueueSize(2)
		RequestQueue.setMaxDeadLetterSize(1)

		// Oversized payload is rejected before enqueueing
		await expect(
			RequestQueue.enqueue({
				url: '/api/big',
				method: 'POST',
				tags: ['big'],
				options: { body: 'x'.repeat(200) },
			})
		).rejects.toThrow(/exceeds maximum allowed size/)
		expect(RequestQueue.queue).toHaveLength(0)

		const id1 = await RequestQueue.enqueue({ url: '/api/1', method: 'POST', tags: ['t1'], options: { body: 'a' } })
		const id2 = await RequestQueue.enqueue({ url: '/api/2', method: 'POST', tags: ['t2'], options: { body: 'b' } })
		expect(RequestQueue.queue.map(i => i.id)).toEqual([id1, id2])

		// 3rd enqueue exceeds maxQueueSize=2 -> oldest item (id1) moves to deadLetterQueue
		const id3 = await RequestQueue.enqueue({ url: '/api/3', method: 'POST', tags: ['t3'], options: { body: 'c' } })
		expect(RequestQueue.queue.map(i => i.id)).toEqual([id2, id3])
		expect(RequestQueue.deadLetterQueue).toHaveLength(1)
		expect(RequestQueue.deadLetterQueue[0]).toMatchObject({
			id: id1,
			url: '/api/1',
			lastError: 'Queue capacity exceeded',
		})
		expect(RequestQueue.getDeadLetterQueue('t1')).toHaveLength(1)
		expect(RequestQueue.getDeadLetterQueue('t2')).toEqual([])
		expect(deadLetterCb).toHaveBeenCalledTimes(1)

		// 4th enqueue tries to evict id2 into full dead-letter queue (maxDeadLetterSize=1) -> throws
		await expect(
			RequestQueue.enqueue({ url: '/api/4', method: 'POST', tags: ['t4'], options: { body: 'd' } })
		).rejects.toThrow(/Dead-letter queue reached capacity \(1\)/)
		expect(RequestQueue.deadLetterQueue).toHaveLength(1)
		expect(RequestQueue.queue.map(i => i.id)).toEqual([id2, id3])
	})
})
