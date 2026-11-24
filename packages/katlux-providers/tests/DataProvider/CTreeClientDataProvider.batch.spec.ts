import { describe, it, expect } from 'vitest'
import { CTreeClientDataProvider } from '../../services/DataProvider/CTreeClientDataProvider'

describe('CTreeClientDataProvider In-Memory Batch Chunking Suite (TASK-054)', () => {
	it('ingests entire tree dataset immediately when batchSize is false or undefined (default)', () => {
		const provider = new CTreeClientDataProvider<{ id: number; name: string; parentId: number | null }>({
			expandedByDefault: true
		})

		const items = [
			{ id: 1, name: 'Root', parentId: null },
			{ id: 2, name: 'Child 1', parentId: 1 },
			{ id: 3, name: 'Child 2', parentId: 1 }
		]
		provider.setData(items)

		expect(provider.allData.length).toBe(3)
		expect(provider.isBatchLoading).toBe(false)
	})

	it('progressively ingests large tree dataset in chunks with event loop yields when batchSize is 5', async () => {
		const totalNodes = 20
		const batchSize = 5

		// Generate a 20-node tree: 4 roots, each with 4 children
		const items: { id: number; name: string; parentId: number | null }[] = []
		for (let r = 1; r <= 4; r++) {
			items.push({ id: r, name: `Root ${r}`, parentId: null })
			for (let c = 1; c <= 4; c++) {
				const childId = 4 + (r - 1) * 4 + c
				items.push({ id: childId, name: `Child ${r}-${c}`, parentId: r })
			}
		}

		const batchEvents: any[] = []
		const provider = new CTreeClientDataProvider<{ id: number; name: string; parentId: number | null }>({
			batchSize,
			expandedByDefault: true,
			onBatchLoaded: (event) => {
				batchEvents.push(event)
			}
		})

		const setPromise = provider.setData(items)
		expect(setPromise).toBeInstanceOf(Promise)

		// Immediately after call, Batch 1 is rendered!
		expect(provider.allData.length).toBe(5)
		expect(provider.isBatchLoading).toBe(true)
		expect(batchEvents.length).toBe(1)
		expect(batchEvents[0].pageNumber).toBe(1)

		// Await remaining chunking
		await setPromise

		// All 20 items in allData
		expect(provider.allData.length).toBe(20)
		expect(provider.isBatchLoading).toBe(false)
		expect(provider.batchProgress).toEqual({
			loaded: 20,
			total: 20,
			percent: 100
		})

		// 4 batches emitted
		expect(batchEvents.length).toBe(4)
		expect(batchEvents[3].pageNumber).toBe(4)
		expect(batchEvents[3].totalLoaded).toBe(20)

		// Verify depth of child node in later batch
		const lastChild = (provider as any)._nodeMap.get(20)
		expect(lastChild).toBeDefined()
		expect(lastChild.depth).toBe(1)
		expect(lastChild.parentId).toBe(4)
	})

	it('stops batching when batchLoad is onDemand in in-memory tree provider', async () => {
		const items = Array.from({ length: 20 }, (_, i) => ({
			id: i + 1,
			name: `Node ${i + 1}`,
			parentId: i === 0 ? null : 1
		}))

		const provider = new CTreeClientDataProvider<{ id: number; name: string; parentId: number | null }>({
			batchSize: 5,
			batchLoad: 'onDemand'
		})

		await provider.setData(items)

		expect(provider.allData.length).toBe(5)
		expect(provider.isBatchLoading).toBe(false)
	})
})
