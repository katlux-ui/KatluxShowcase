import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
	DefaultHydrationAdapter,
	setHydrationAdapter,
	getHydrationAdapter,
	getSSRData,
	fetchWithSSR,
	clearSSRData,
	getSSRPayload
} from '../../services/hydration/index'
import { CFlatServerDataProvider } from '../../services/DataProvider/CFlatServerDataProvider'
import { CMemoryCache } from '../../services/CacheProvider/CMemoryCache'

describe('Framework-Agnostic Hydration Bridge', () => {
	beforeEach(() => {
		// Reset to default agnostic adapter
		setHydrationAdapter(new DefaultHydrationAdapter())
	})

	it('DefaultHydrationAdapter returns null when no SSR payload exists', () => {
		const adapter = new DefaultHydrationAdapter()
		expect(adapter.getSSRData('missing-key')).toBeNull()
	})

	it('DefaultHydrationAdapter reads from context.payload.data', () => {
		const adapter = new DefaultHydrationAdapter()
		const context = {
			payload: {
				data: { 'user-1': { name: 'Alice' } }
			}
		}
		expect(adapter.getSSRData('user-1', context)).toEqual({ name: 'Alice' })
	})

	it('fetchWithSSR executes fetcher and caches into context when missing', async () => {
		const context = { payload: { data: {} as Record<string, any> } }
		const fetcher = vi.fn().mockResolvedValue({ id: 1, title: 'Item 1' })

		const result = await fetchWithSSR('item-1', fetcher, context)
		expect(result).toEqual({ id: 1, title: 'Item 1' })
		expect(fetcher).toHaveBeenCalledOnce()
		expect(context.payload.data['item-1']).toEqual({ id: 1, title: 'Item 1' })

		// Subsequent call should reuse cached result without re-invoking fetcher
		const cachedResult = await fetchWithSSR('item-1', fetcher, context)
		expect(cachedResult).toEqual({ id: 1, title: 'Item 1' })
		expect(fetcher).toHaveBeenCalledOnce() // still only called once
	})

	it('clearSSRData removes key from context', () => {
		const context = { payload: { data: { 'key-to-clear': 'data' } } }
		clearSSRData('key-to-clear', context)
		expect(context.payload.data['key-to-clear']).toBeUndefined()
	})

	it('CFlatServerDataProvider runs in pure standalone environment (React / Vanilla)', async () => {
		const mockRows = [
			{ id: 1, name: 'Alpha' },
			{ id: 2, name: 'Beta' }
		]
		const handler = vi.fn().mockResolvedValue({
			rows: mockRows,
			rowCount: 2
		})

		const provider = new CFlatServerDataProvider({
			pageSize: 10,
			currentPage: 1
		})

		const stateSnapshots: any[] = []
		const unsubscribe = provider.subscribe((p) => {
			stateSnapshots.push(p.getState())
		})

		await provider.setPageDataHandler(handler)

		const currentState = provider.getState()
		expect(currentState.pageData).toEqual(mockRows)
		expect(currentState.rowCount).toBe(2)
		expect(currentState.loading).toBe(false)
		expect(currentState.initialLoad).toBe(false)
		expect(stateSnapshots.length).toBeGreaterThan(0)

		unsubscribe()
	})

	it('CMemoryCache operates standalone without framework globals', async () => {
		const cache = CMemoryCache.getInstance()
		await cache.set('test-key', { value: 123 }, 5000)

		const val = await cache.get<{ value: number }>('test-key')
		expect(val).toEqual({ value: 123 })

		await cache.remove('test-key')
		const afterRemove = await cache.get('test-key')
		expect(afterRemove).toBeNull()
	})
})
