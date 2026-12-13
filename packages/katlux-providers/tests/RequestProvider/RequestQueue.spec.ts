import { describe, it, expect, beforeEach } from 'vitest'
import { RequestQueue } from '#providers/RequestProvider/RequestQueue'
import { EQueueStorage, type IDeadLetterItem, type IQueuedOperation } from '#providers/types'
import { QueueStorageFactory } from '#providers/RequestProvider/QueueStorageFactory'

describe('RequestQueue', () => {
	beforeEach(() => {
		RequestQueue._reset()
	})

	it('initializes and merges persisted dead letter queue correctly without error', async () => {
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
		const adapter = QueueStorageFactory.getAdapter(EQueueStorage.Memory)

		const persistedDeadLetterItem: IDeadLetterItem = {
			id: 'dead-1',
			url: '/api/test',
			method: 'POST',
			options: {},
			tags: ['test-tag'],
			createdAt: Date.now() - 10000,
			flushAttempts: 1,
			status: 'pending',
			failedAt: Date.now() - 5000,
			lastError: 'Permanent failure 400 Bad Request',
			httpStatus: 400
		}

		await adapter.saveDeadLetter([persistedDeadLetterItem])

		// Pre-populate in-memory queue item with another dead letter item
		const inMemoryDeadLetterItem: IDeadLetterItem = {
			id: 'dead-2',
			url: '/api/other',
			method: 'POST',
			options: {},
			tags: ['other-tag'],
			createdAt: Date.now(),
			flushAttempts: 1,
			status: 'pending',
			failedAt: Date.now(),
			lastError: 'Fatal error',
			httpStatus: 500
		}
		RequestQueue.deadLetterQueue = [inMemoryDeadLetterItem]

		await RequestQueue.init()

		const deadLetter = RequestQueue.getDeadLetterQueue()
		expect(deadLetter).toHaveLength(2)
		const ids = deadLetter.map(i => i.id)
		expect(ids).toContain('dead-1')
		expect(ids).toContain('dead-2')
	})

	it('halts with descriptive error when dead-letter queue reaches MAX_DEAD_LETTER_SIZE instead of silent eviction', async () => {
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
		RequestQueue.setMaxDeadLetterSize(2)

		// Fill dead letter queue up to max
		RequestQueue.deadLetterQueue = [
			{ id: 'dl-1', url: '/api/1', method: 'POST', options: {}, tags: [], createdAt: Date.now(), flushAttempts: 1, status: 'pending', failedAt: Date.now(), lastError: 'err' },
			{ id: 'dl-2', url: '/api/2', method: 'POST', options: {}, tags: [], createdAt: Date.now(), flushAttempts: 1, status: 'pending', failedAt: Date.now(), lastError: 'err' }
		]

		// Attempting to move another failing item to dead letter queue should reject
		const failingItem: IQueuedOperation = {
			id: 'op-3',
			url: '/api/3',
			method: 'POST',
			options: {},
			tags: [],
			createdAt: Date.now(),
			flushAttempts: 1,
			status: 'pending'
		}

		await expect(
			(RequestQueue as any).moveToDeadLetter(failingItem, new Error('400 Bad Request'), 400)
		).rejects.toThrow('Dead-letter queue reached capacity')

		// Verify dl-1 was NOT evicted or dropped
		expect(RequestQueue.deadLetterQueue.map(i => i.id)).toContain('dl-1')
		expect(RequestQueue.deadLetterQueue).toHaveLength(2)
	})

	it('safely catches dead-letter capacity error during flushAll and emits to onError without unhandled promise rejection', async () => {
		;(globalThis as any).allowExpectedWarnings()
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
		RequestQueue.setMaxDeadLetterSize(1)

		// Pre-fill dead-letter queue to capacity
		RequestQueue.deadLetterQueue = [
			{ id: 'dl-full-1', url: '/api/1', method: 'POST', options: {}, tags: [], createdAt: Date.now(), flushAttempts: 1, status: 'pending', failedAt: Date.now(), lastError: 'err' }
		]

		// Add a failing operation to queue
		RequestQueue.queue = [
			{ id: 'op-fail', url: '/api/failing', method: 'POST', options: {}, tags: ['test'], createdAt: Date.now(), flushAttempts: 0, status: 'pending' }
		]

		// Mock executeRequest to fail with 400 Bad Request
		const originalExecute = (RequestQueue as any).executeRequest
		;(RequestQueue as any).executeRequest = async () => {
			const err: any = new Error('400 Bad Request')
			err.status = 400
			throw err
		}

		let capturedError: Error | null = null
		RequestQueue.onError((err) => {
			capturedError = err
		})

		try {
			// flushAll should NOT reject or throw an unhandled promise rejection
			await expect(RequestQueue.flushAll()).resolves.toBeUndefined()
			expect(capturedError).not.toBeNull()
			expect((capturedError as Error | null)?.message).toContain('Dead-letter queue reached capacity')
			// The operation remains in queue with status pending
			expect(RequestQueue.queue).toHaveLength(1)
			expect(RequestQueue.queue[0].status).toBe('pending')
		} finally {
			;(RequestQueue as any).executeRequest = originalExecute
		}
	})

	it('safely catches dead-letter capacity error during flushOne and emits to onError without unhandled promise rejection', async () => {
		;(globalThis as any).allowExpectedWarnings()
		RequestQueue.setStorageBackend(EQueueStorage.Memory)
		RequestQueue.setMaxDeadLetterSize(1)

		RequestQueue.deadLetterQueue = [
			{ id: 'dl-full-1', url: '/api/1', method: 'POST', options: {}, tags: [], createdAt: Date.now(), flushAttempts: 1, status: 'pending', failedAt: Date.now(), lastError: 'err' }
		]

		RequestQueue.queue = [
			{ id: 'op-single-fail', url: '/api/single', method: 'POST', options: {}, tags: ['test'], createdAt: Date.now(), flushAttempts: 0, status: 'pending' }
		]

		const originalExecute = (RequestQueue as any).executeRequest
		;(RequestQueue as any).executeRequest = async () => {
			const err: any = new Error('500 Internal Server Error')
			err.status = 500
			throw err
		}

		let capturedError: Error | null = null
		RequestQueue.onQueueFatalError((err) => {
			capturedError = err
		})

		try {
			await expect(RequestQueue.flushOne('op-single-fail')).resolves.toBeUndefined()
			expect(capturedError).not.toBeNull()
			expect((capturedError as Error | null)?.message).toContain('Dead-letter queue reached capacity')
			expect(RequestQueue.queue).toHaveLength(1)
		} finally {
			;(RequestQueue as any).executeRequest = originalExecute
		}
	})
})

