import { describe, it, expect, vi } from 'vitest'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'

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
		const { CFlatServerDataProvider } = await import('../../services/DataProvider/CFlatServerDataProvider')
		const serverProvider = new CFlatServerDataProvider()
		expect((serverProvider as any).batchSize).toBeUndefined()
		expect((serverProvider as any).batchLoad).toBeUndefined()
		expect((serverProvider as any).isBatchLoading).toBeUndefined()
		expect((serverProvider as any).batchProgress).toBeUndefined()
		expect(serverProvider.getState().isBatchLoading).toBeUndefined()
	})
})
