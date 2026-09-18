import { describe, it, expect, beforeEach, afterEach } from 'vitest'
import cachesHandler from '../../apps/showcase/server/api/debug/caches.get'
import removeCacheHandler from '../../apps/showcase/server/api/debug/removeCache.delete'

describe('Debug Endpoints Security & Cookie Guard', () => {
	const originalEnv = process.env.NODE_ENV

	afterEach(() => {
		process.env.NODE_ENV = originalEnv
	})

	it('caches.get throws 404 in production environment', async () => {
		process.env.NODE_ENV = 'production'
		const mockEvent: any = {
			node: { req: { headers: {} } }
		}

		await expect(cachesHandler(mockEvent)).rejects.toMatchObject({
			statusCode: 404
		})
	})

	it('removeCache.delete throws 404 in production environment', async () => {
		process.env.NODE_ENV = 'production'
		const mockEvent: any = {
			method: 'DELETE',
			node: { req: { headers: {} } }
		}

		await expect(removeCacheHandler(mockEvent)).rejects.toMatchObject({
			statusCode: 404
		})
	})

	it('caches.get accepts _session_id cookie in development mode', async () => {
		process.env.NODE_ENV = 'development'
		const mockEvent: any = {
			node: {
				req: {
					headers: {
						cookie: '_session_id=test-session-123'
					}
				}
			}
		}

		const results = await cachesHandler(mockEvent)
		expect(Array.isArray(results)).toBe(true)
	})
})
