import { describe, it, expect, vi } from 'vitest'
import { getNuxtData, getAsyncData, clearNuxtDataKey, getNuxtApp } from './nuxtAppCompat.server'

describe('nuxtAppCompat.server (Issue 6 SSR Hydration & Payload Transfer)', () => {
	it('getNuxtApp returns null on server environment', () => {
		expect(getNuxtApp()).toBeNull()
	})

	it('getNuxtData extracts value from nuxtApp.payload.data', () => {
		const mockNuxtApp = {
			payload: {
				data: {
					'test-key': { users: ['Alice', 'Bob'] }
				}
			}
		}

		const result = getNuxtData('test-key', mockNuxtApp)
		expect(result.data.value).toEqual({ users: ['Alice', 'Bob'] })
	})

	it('getAsyncData returns pre-existing payload without invoking fetcher', async () => {
		const mockNuxtApp = {
			payload: {
				data: {
					'cached-key': 'pre-rendered-data'
				}
			}
		}
		const fetcher = vi.fn().mockResolvedValue('new-data')

		const result = await getAsyncData('cached-key', fetcher, mockNuxtApp)
		expect(result.data.value).toBe('pre-rendered-data')
		expect(fetcher).not.toHaveBeenCalled()
	})

	it('getAsyncData executes fetcher, populates nuxtApp.payload.data, and returns value', async () => {
		const mockNuxtApp = {
			payload: {
				data: {} as Record<string, any>
			}
		}
		const fetcher = vi.fn().mockResolvedValue({ id: 42, title: 'Server Rendered' })

		const result = await getAsyncData('fetch-key', fetcher, mockNuxtApp)
		expect(result.data.value).toEqual({ id: 42, title: 'Server Rendered' })
		expect(fetcher).toHaveBeenCalledOnce()
		expect(mockNuxtApp.payload.data['fetch-key']).toEqual({ id: 42, title: 'Server Rendered' })
	})

	it('clearNuxtDataKey deletes key from nuxtApp.payload.data', () => {
		const mockNuxtApp = {
			payload: {
				data: {
					'to-delete': 123
				}
			}
		}

		clearNuxtDataKey('to-delete', mockNuxtApp)
		expect(mockNuxtApp.payload.data['to-delete']).toBeUndefined()
	})
})
