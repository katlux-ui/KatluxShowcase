import { describe, it, expect, vi } from 'vitest'
import { CTreeClientDataProvider } from '#providers/DataProvider/CTreeClientDataProvider'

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

	it('updates static tree nodes incrementally in-place across chunks without O(n^2) rebuilds', async () => {
		const totalNodes = 1500
		const batchSize = 25
		const items: { id: number; name: string; parentId: number | null }[] = []
		// Include cross-chunk parent-before-child and orphan-before-parent nodes
		items.push({ id: 9999, name: 'Early Orphan', parentId: 1000 })
		for (let i = 1; i < totalNodes; i++) {
			const parentId = i <= 50 ? null : Math.floor((i - 1) / 3) + 1
			items.push({ id: i, name: `Node ${i}`, parentId })
		}

		const provider = new CTreeClientDataProvider<{ id: number; name: string; parentId: number | null }>({
			batchSize,
			pageSize: 0,
			expandedByDefault: true
		})

		const loadPageSpy = vi.spyOn(provider, 'loadPageData')
		const setPromise = provider.setData(items)
		const initialStaticRef = (provider as any)._staticNodes

		await setPromise

		// Static tree array reference should be preserved and updated in-place across chunks
		expect((provider as any)._staticNodes).toBe(initialStaticRef)
		expect(provider.allData.length).toBe(totalNodes)
		expect((provider as any)._staticNodes.length).toBe(totalNodes)

		// loadPageData should not run on every single chunk (60 chunks -> far fewer refreshes)
		expect(loadPageSpy.mock.calls.length).toBeLessThan(15)

		// Early orphan from chunk 1 re-attaches under node 1000 from a later chunk with correct depth
		const parent1000 = provider.getNode(1000)
		const orphan9999 = provider.getNode(9999)
		expect(parent1000).toBeDefined()
		expect(orphan9999).toBeDefined()
		expect(orphan9999!.parentId).toBe(1000)
		expect(orphan9999!.depth).toBe(parent1000!.depth + 1)
		expect(parent1000!.hasChildren).toBe(true)
	})

	it('preserves user-collapsed node state across chunk updates when expandedByDefault is true', async () => {
		const items = [
			// Batch 1
			{ id: 1, name: 'Root 1', parentId: null },
			{ id: 2, name: 'Child 1.1', parentId: 1 },
			{ id: 3, name: 'Root 2', parentId: null },
			{ id: 4, name: 'Child 2.1', parentId: 3 },
			{ id: 5, name: 'Root 3 (leaf initially)', parentId: null },
			// Batch 2: adds child to collapsed Root 1, child to Root 3, and new parent Root 4
			{ id: 6, name: 'Child 1.2', parentId: 1 },
			{ id: 7, name: 'Child 3.1', parentId: 5 },
			{ id: 8, name: 'Root 4', parentId: null },
			{ id: 9, name: 'Child 4.1', parentId: 8 },
			{ id: 10, name: 'Child 2.2', parentId: 3 }
		]

		let provider!: CTreeClientDataProvider<{ id: number; name: string; parentId: number | null }>
		provider = new CTreeClientDataProvider({
			batchSize: 5,
			pageSize: 20,
			expandedByDefault: true,
			onBatchLoaded: (ev) => {
				if (ev.pageNumber === 1) {
					// User manually collapses Root 1 right after initial batch renders
					provider.collapse(1)
				}
			}
		})

		await provider.setData(items)

		// Root 1 must stay collapsed despite new child (id: 6) arriving in Batch 2
		expect(provider.expandedNodes.has(1)).toBe(false)
		expect(provider.getNode(1)?.isExpanded).toBe(false)
		// Root 2, Root 3 (received its first child), and new Root 4 are auto-expanded
		expect(provider.expandedNodes.has(3)).toBe(true)
		expect(provider.expandedNodes.has(5)).toBe(true)
		expect(provider.expandedNodes.has(8)).toBe(true)

		const visibleIds = provider.allVisibleRows.map(r => r.id)
		expect(visibleIds).toContain(1)
		expect(visibleIds).not.toContain(2)
		expect(visibleIds).not.toContain(6)
		expect(visibleIds).toContain(9)
	})

	it('preserves collapseAll and setExpandedNodes collapse decisions across subsequent chunks and respects expandedByDefault: false', async () => {
		const providerExpanded = new CTreeClientDataProvider<{ id: number; name: string; parentId: number | null }>({
			batchSize: 3,
			expandedByDefault: true,
			onBatchLoaded: (ev) => {
				if (ev.pageNumber === 1) {
					providerExpanded.collapseAll()
				}
			}
		})

		await providerExpanded.setData([
			{ id: 1, name: 'Root 1', parentId: null },
			{ id: 2, name: 'Child 1.1', parentId: 1 },
			{ id: 3, name: 'Root 2', parentId: null },
			// Batch 2 adds children to already-collapsed Root 1 and Root 2, plus new Root 3
			{ id: 4, name: 'Child 1.2', parentId: 1 },
			{ id: 5, name: 'Child 2.1', parentId: 3 },
			{ id: 6, name: 'Root 3', parentId: null },
			{ id: 7, name: 'Child 3.1', parentId: 6 }
		])

		expect(providerExpanded.expandedNodes.has(1)).toBe(false)
		expect(providerExpanded.expandedNodes.has(3)).toBe(false)
		expect(providerExpanded.expandedNodes.has(6)).toBe(true)

		// Re-expanding node 1 clears its collapsed marker so future setData retains it expanded
		providerExpanded.expand(1)
		expect(providerExpanded.expandedNodes.has(1)).toBe(true)

		// Positive/negative pair: expandedByDefault: false retains manually expanded nodes without auto-expanding new parents
		const providerCollapsed = new CTreeClientDataProvider<{ id: number; name: string; parentId: number | null }>({
			batchSize: 2,
			expandedByDefault: false,
			onBatchLoaded: (ev) => {
				if (ev.pageNumber === 1) {
					providerCollapsed.expand(1)
				}
			}
		})

		await providerCollapsed.setData([
			{ id: 1, name: 'Root 1', parentId: null },
			{ id: 2, name: 'Child 1.1', parentId: 1 },
			{ id: 3, name: 'Root 2', parentId: null },
			{ id: 4, name: 'Child 2.1', parentId: 3 }
		])

		expect(providerCollapsed.expandedNodes.has(1)).toBe(true)
		expect(providerCollapsed.expandedNodes.has(3)).toBe(false)
	})
})
