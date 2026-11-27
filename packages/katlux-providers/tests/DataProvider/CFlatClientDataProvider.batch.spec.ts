import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'

describe('CFlatClientDataProvider In-Memory Batch Chunking Suite (TASK-054)', () => {
	it('ingests entire array immediately when batchSize is false or undefined (default)', () => {
		const provider = new CFlatClientDataProvider<{ id: number; name: string }>({
			pageSize: 10
		})

		const items = Array.from({ length: 50 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` }))
		provider.setData(items)

		expect(provider.allData.length).toBe(50)
		expect(provider.rowCount).toBe(50)
		expect(provider.pageData.length).toBe(10)
		expect(provider.isBatchLoading).toBe(false)
	})

	it('progressively ingests large array in batches with event loop yields when batchSize is 20', async () => {
		const totalItems = 100
		const batchSize = 20
		const items = Array.from({ length: totalItems }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` }))

		const batchEvents: any[] = []
		const provider = new CFlatClientDataProvider<{ id: number; name: string }>({
			batchSize,
			pageSize: 10,
			onBatchLoaded: (event) => {
				batchEvents.push(event)
			}
		})

		// Calling setData returns a Promise when batchSize is configured
		const setPromise = provider.setData(items)
		expect(setPromise).toBeInstanceOf(Promise)

		// Immediately after call, Batch 1 should be rendered!
		expect(provider.allData.length).toBe(20)
		expect(provider.pageData.length).toBe(10)
		expect(provider.pageData[0].id).toBe(1)
		expect(provider.rowCount).toBe(100)
		expect(provider.isBatchLoading).toBe(true)
		expect(batchEvents.length).toBe(1)
		expect(batchEvents[0].pageNumber).toBe(1)

		// Await the background chunking promise
		await setPromise

		// All 100 items should now be in allData
		expect(provider.allData.length).toBe(100)
		expect(provider.rowCount).toBe(100)
		expect(provider.isBatchLoading).toBe(false)
		expect(provider.batchProgress).toEqual({
			loaded: 100,
			total: 100,
			percent: 100
		})

		// 5 batches in total
		expect(batchEvents.length).toBe(5)
		expect(batchEvents[4].pageNumber).toBe(5)
		expect(batchEvents[4].totalLoaded).toBe(100)
	})

	it('stops batching when batchLoad is onDemand', async () => {
		const totalItems = 100
		const batchSize = 25
		const items = Array.from({ length: totalItems }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` }))

		const provider = new CFlatClientDataProvider<{ id: number; name: string }>({
			batchSize,
			batchLoad: 'onDemand',
			pageSize: 10
		})

		await provider.setData(items)

		// Only batch 1 should be loaded in allData
		expect(provider.allData.length).toBe(25)
		expect(provider.rowCount).toBe(100)
		expect(provider.isBatchLoading).toBe(false)
	})

	it('reflects isBatchLoading and batchProgress in getState() and supports setState() updates', () => {
		const provider = new CFlatClientDataProvider({ pageSize: 10 })
		const initialState = provider.getState()
		expect(initialState.isBatchLoading).toBe(false)
		expect(initialState.batchProgress).toBeUndefined()

		provider.setState({
			isBatchLoading: true,
			batchProgress: { loaded: 50, total: 100, percent: 50 }
		})

		const updatedState = provider.getState()
		expect(updatedState.isBatchLoading).toBe(true)
		expect(updatedState.batchProgress).toEqual({ loaded: 50, total: 100, percent: 50 })
	})

	it('guarantees batch ingestion properties are scoped to client-side providers only', async () => {
		const { CFlatServerDataProvider } = await import('#providers/DataProvider/CFlatServerDataProvider')
		const serverProvider = new CFlatServerDataProvider()
		expect((serverProvider as any).batchSize).toBeUndefined()
		expect((serverProvider as any).batchLoad).toBeUndefined()
		expect((serverProvider as any).isBatchLoading).toBeUndefined()
		expect((serverProvider as any).batchProgress).toBeUndefined()
		expect(serverProvider.getState().isBatchLoading).toBeUndefined()
	})
})

describe('CFlatClientDataProvider Batch Eviction (TASK-161)', () => {
	it('evicts oldest batches in onDemand mode when maxCachedBatches is exceeded and re-fetches evicted batches on demand', async () => {
		const totalItems = 100
		const batchSize = 20
		const items = Array.from({ length: totalItems }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` }))

		const provider = new CFlatClientDataProvider<{ id: number; name: string }>({
			batchSize,
			batchLoad: 'onDemand',
			maxCachedBatches: 2,
			pageSize: 10
		})

		await provider.setData(items)
		expect(Array.from(provider.loadedBatches)).toEqual([1])
		expect(provider.allData.filter(r => r !== undefined)).toHaveLength(20)

		// Load batch 2 -> within maxCachedBatches (2)
		await provider.loadBatch(2)
		expect(Array.from(provider.loadedBatches)).toEqual([1, 2])
		expect(provider.allData.filter(r => r !== undefined)).toHaveLength(40)

		// Load batch 3 -> exceeds maxCachedBatches (2), batch 1 must be evicted
		await provider.loadBatch(3)
		expect(Array.from(provider.loadedBatches)).toEqual([2, 3])
		expect(provider.isBatchLoaded(1)).toBe(false)
		expect(provider.isBatchLoaded(2)).toBe(true)
		expect(provider.isBatchLoaded(3)).toBe(true)
		expect(provider.allData.slice(0, 20).every(r => r === undefined)).toBe(true)
		expect(provider.allData.filter(r => r !== undefined)).toHaveLength(40)
		expect(provider.rowCount).toBe(totalItems)

		// Re-fetching evicted batch 1 via resolveRangeRows reloads batch 1 and evicts batch 2
		const reloadedRows = await provider.resolveRangeRows(0, 20)
		expect(reloadedRows).toHaveLength(20)
		expect(reloadedRows[0].id).toBe(1)
		expect(reloadedRows[19].id).toBe(20)
		expect(Array.from(provider.loadedBatches)).toEqual([3, 1])
		expect(provider.isBatchLoaded(2)).toBe(false)
		expect(provider.allData.slice(20, 40).every(r => r === undefined)).toBe(true)
		expect(provider.allData.filter(r => r !== undefined)).toHaveLength(40)

		// Loading batch 2 evicts trailing batch 3 and trims trailing undefined slots
		await provider.loadBatch(2)
		expect(Array.from(provider.loadedBatches)).toEqual([1, 2])
		expect(provider.isBatchLoaded(3)).toBe(false)
		expect(provider.allData.length).toBe(40)
		expect(provider.allData.filter(r => r !== undefined)).toHaveLength(40)
	})

	it('evicts oldest batches during progressive initial streaming when maxCachedBatches is set', async () => {
		const totalItems = 100
		const batchSize = 20
		const items = Array.from({ length: totalItems }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` }))

		const provider = new CFlatClientDataProvider<{ id: number; name: string }>({
			batchSize,
			batchLoad: 'initially',
			maxCachedBatches: 2,
			pageSize: 10
		})

		await provider.setData(items)

		expect(provider.loadedBatches.size).toBe(2)
		expect(Array.from(provider.loadedBatches)).toEqual([4, 5])
		expect(provider.allData.slice(0, 60).every(r => r === undefined)).toBe(true)
		expect(provider.allData.filter(r => r !== undefined)).toHaveLength(40)
		expect(provider.rowCount).toBe(totalItems)
		expect(provider.isBatchLoading).toBe(false)
	})

	it('does not evict batches when maxCachedBatches is 0 or undefined', async () => {
		const items = Array.from({ length: 60 }, (_, i) => ({ id: i + 1, name: `User ${i + 1}` }))

		const providerZero = new CFlatClientDataProvider<{ id: number; name: string }>({
			batchSize: 20,
			batchLoad: 'onDemand',
			maxCachedBatches: 0,
			pageSize: 10
		})

		await providerZero.setData(items)
		await providerZero.loadBatch(2)
		await providerZero.loadBatch(3)

		expect(Array.from(providerZero.loadedBatches)).toEqual([1, 2, 3])
		expect(providerZero.allData.filter(r => r !== undefined)).toHaveLength(60)
	})
})
