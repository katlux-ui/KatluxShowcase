import { describe, it, expect, beforeEach } from 'vitest'
import { RequestQueue } from './RequestQueue'
import { EQueueStorage, type IDeadLetterItem, type IQueuedOperation } from '../types'
import { QueueStorageFactory } from './QueueStorageFactory'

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
})
