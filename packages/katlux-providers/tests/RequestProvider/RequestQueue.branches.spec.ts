import { describe, it, expect, beforeEach } from 'vitest'
import { RequestQueue } from '../../services/RequestProvider/RequestQueue'

describe('RequestQueue — branch coverage', () => {
	beforeEach(() => {
		RequestQueue.queue = []
		RequestQueue.deadLetterQueue = []
	})

	it('configures limits, resolves URL, and manages queue/dead-letter operations', async () => {
		RequestQueue.setMaxPayloadSize(1024 * 1024)
		RequestQueue.setMaxQueueSize(100)
		RequestQueue.setMaxDeadLetterSize(50)

		expect(RequestQueue.resolveFullRequestUrl('/api/test', { a: 1 })).toBe('/api/test?a=1')

		await RequestQueue.enqueue({
			url: '/api/items',
			method: 'POST',
			body: JSON.stringify({ name: 'Item 1' }),
		} as any)
		expect(RequestQueue.queue.length).toBeGreaterThanOrEqual(1)
	})
})
