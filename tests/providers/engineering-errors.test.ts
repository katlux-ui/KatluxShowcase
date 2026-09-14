import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
	CFlatClientDataProvider,
	CAPIFlatServerDataProvider,
	CTreeClientDataProvider,
	CAPITreeServerDataProvider,
	RequestQueue,
	EQueueStorage,
	type IDataFilter,
	EDataFilterOperator
} from '@katlux/providers'

describe('Engineering Error Regression Suite (E1–E6)', () => {
	// ============================================================================
	// E1: IDataFilter.active primitive boolean
	// ============================================================================
	describe('E1: IDataFilter.active primitive type', () => {
		it('accepts boolean literals and adheres to strict boolean evaluation', () => {
			const activeFilter: IDataFilter = {
				operator: EDataFilterOperator.Equal,
				field: { status: 'active' },
				active: true
			}

			const inactiveFilter: IDataFilter = {
				operator: EDataFilterOperator.Equal,
				field: { status: 'pending' },
				active: false
			}

			expect(typeof activeFilter.active).toBe('boolean')
			expect(typeof inactiveFilter.active).toBe('boolean')
			expect(activeFilter.active).toBe(true)
			expect(inactiveFilter.active).toBe(false)
			// Ensure inactiveFilter.active is falsy (unlike new Boolean(false))
			expect(!inactiveFilter.active).toBe(true)
		})
	})

	// ============================================================================
	// E2: CAPITreeServerDataProvider & CAPIFlatServerDataProvider Loading States
	// ============================================================================
	describe('E2: Server Providers Single Loading State Cycle in refresh()', () => {
		it('CAPITreeServerDataProvider.refresh() delegates loading state solely to loadPageData', async () => {
			const provider = new CAPITreeServerDataProvider()
			let handlerCalled = false

			await provider.setPageDataHandler(async () => {
				handlerCalled = true
				// Inside pageDataHandler (invoked by loadPageData), provider.loading is true
				expect(provider.loading).toBe(true)
				return { rowCount: 0, rows: [] }
			})

			await provider.refresh()

			expect(handlerCalled).toBe(true)
			// After refresh finishes, provider.loading is reset to false by loadPageData's finally block
			expect(provider.loading).toBe(false)
		})

		it('CAPIFlatServerDataProvider.refresh() delegates loading state solely to loadPageData', async () => {
			const provider = new CAPIFlatServerDataProvider()
			let handlerCalled = false

			await provider.setPageDataHandler(async () => {
				handlerCalled = true
				expect(provider.loading).toBe(true)
				return { rowCount: 0, rows: [] }
			})

			await provider.refresh()

			expect(handlerCalled).toBe(true)
			expect(provider.loading).toBe(false)
		})
	})

	// ============================================================================
	// E3: Debounced setSortList & Symmetric debounce with setFilter
	// ============================================================================
	describe('E3: setSortList debouncing and single notification cycle', () => {
		beforeEach(() => {
			vi.useFakeTimers()
		})

		afterEach(() => {
			vi.useRealTimers()
		})

		it('debounces rapid sort changes to a single loadPageData call after 200ms', () => {
			const provider = new CFlatClientDataProvider({ pageSize: 10 })
			provider.setData([
				{ id: 1, name: 'Alice', score: 80 },
				{ id: 2, name: 'Bob', score: 95 },
				{ id: 3, name: 'Charlie', score: 70 }
			])

			const loadSpy = vi.spyOn(provider, 'loadPageData')

			// Rapid sort changes
			provider.setSortList([{ field: 'name', direction: 'asc' }])
			provider.setSortList([{ field: 'score', direction: 'desc' }])
			provider.setSortList([{ field: 'name', direction: 'desc' }])

			// Should not have fired loadPageData immediately
			expect(loadSpy).not.toHaveBeenCalled()

			// Advance timers by 200ms
			vi.advanceTimersByTime(200)

			// Should have coalesced into exactly 1 call
			expect(loadSpy).toHaveBeenCalledTimes(1)
			expect(provider.sortList).toEqual([{ field: 'name', direction: 'desc' }])
		})

		it('supports immediate execution when immediate: true is passed', () => {
			const provider = new CFlatClientDataProvider()
			provider.setData([
				{ id: 1, name: 'Alice' },
				{ id: 2, name: 'Bob' }
			])

			const loadSpy = vi.spyOn(provider, 'loadPageData')

			provider.setSortList([{ field: 'name', direction: 'desc' }], true)

			expect(loadSpy).toHaveBeenCalledTimes(1)
		})
	})

	// ============================================================================
	// E4: O(N) CTreeClientDataProvider.visibleRows memoization
	// ============================================================================
	describe('E4: CTreeClientDataProvider.visibleRows O(N) memoized performance & accuracy', () => {
		it('correctly calculates visibility for deep hierarchies', () => {
			// Construct a deep 10-level linear branch: 1 -> 2 -> 3 -> ... -> 10
			const linearData = Array.from({ length: 10 }, (_, i) => ({
				id: i + 1,
				parentId: i === 0 ? null : i,
				name: `Level ${i + 1}`
			}))

			const provider = new CTreeClientDataProvider({ pageSize: 100 })
			provider.setData(linearData)

			// Initially only root is visible when not expanded
			expect(provider.visibleRows.length).toBe(1)
			expect(provider.visibleRows[0].id).toBe(1)

			// Expand root (id: 1)
			provider.expand(1)
			// Now root (1) and child (2) are visible
			expect(provider.visibleRows.length).toBe(2)
			expect(provider.visibleRows.map(n => n.id)).toEqual([1, 2])

			// Expand all
			provider.expandAll()
			expect(provider.visibleRows.length).toBe(10)

			// Collapse level 3: levels 1, 2, 3 should be visible, 4..10 hidden
			provider.collapse(3)
			expect(provider.visibleRows.map(n => n.id)).toEqual([1, 2, 3])
		})

		it('efficiently processes large tree (2,000 nodes across 5 levels) in <50ms', () => {
			const largeTreeData: any[] = []
			let idCounter = 1

			// 20 roots, each with 10 children, each with 9 grandchildren = 20 * 10 * 10 = 2,000 nodes
			for (let r = 0; r < 20; r++) {
				const rootId = idCounter++
				largeTreeData.push({ id: rootId, parentId: null, name: `Root ${r}` })

				for (let c = 0; c < 10; c++) {
					const childId = idCounter++
					largeTreeData.push({ id: childId, parentId: rootId, name: `Child ${r}-${c}` })

					for (let g = 0; g < 9; g++) {
						const grandId = idCounter++
						largeTreeData.push({ id: grandId, parentId: childId, name: `Grand ${r}-${c}-${g}` })
					}
				}
			}

			const provider = new CTreeClientDataProvider({ pageSize: 5000, expandedByDefault: true })
			provider.setData(largeTreeData)

			const startTime = performance.now()
			const visible = provider.visibleRows
			const elapsed = performance.now() - startTime

			expect(visible.length).toBe(largeTreeData.length)
			// O(N) should easily take under 50ms for 2,000 nodes
			expect(elapsed).toBeLessThan(50)
		})
	})

	// ============================================================================
	// E5: RequestQueue Payload Size Guard & Capacity Eviction
	// ============================================================================
	describe('E5: RequestQueue sanitization, size guards, and capacity limits', () => {
		beforeEach(async () => {
			RequestQueue._reset()
			RequestQueue.setStorageBackend(EQueueStorage.Memory)
			await RequestQueue.init()
		})

		it('sanitizes options by stripping non-serializable fields like signal and context', async () => {
			const controller = new AbortController()
			const dummyContext = { circularRef: null as any, appInstance: true }
			dummyContext.circularRef = dummyContext

			const id = await RequestQueue.enqueue({
				url: '/api/save',
				method: 'POST',
				tags: ['test'],
				options: {
					method: 'POST',
					body: { key: 'value' },
					headers: { 'X-Custom-Header': 'custom-val', Authorization: 'Bearer test' },
					query: { filter: 'true' },
					// Non-serializable options that should be stripped:
					signal: controller.signal,
					context: dummyContext
				} as any
			})

			const queuedItem = RequestQueue.getQueue().find(i => i.id === id)
			expect(queuedItem).toBeDefined()
			expect(queuedItem!.options.body).toEqual({ key: 'value' })
			expect(queuedItem!.options.headers).toEqual({ 'X-Custom-Header': 'custom-val' })
			expect((queuedItem!.options.headers as any).Authorization).toBeUndefined()
			expect(queuedItem!.options.query).toEqual({ filter: 'true' })
			expect((queuedItem!.options as any).signal).toBeUndefined()
			expect((queuedItem!.options as any).context).toBeUndefined()
		})

		it('throws descriptive error when body contains a circular reference', async () => {
			const circularBody: any = { name: 'circular' }
			circularBody.self = circularBody

			await expect(
				RequestQueue.enqueue({
					url: '/api/save',
					method: 'POST',
					tags: ['test'],
					options: { method: 'POST', body: circularBody }
				})
			).rejects.toThrow(/\[RequestQueue\] Failed to serialize request body/)
		})

		it('rejects payloads exceeding MAX_PAYLOAD_SIZE_BYTES', async () => {
			// Set small limit for testing (10 KB)
			RequestQueue.setMaxPayloadSize(10 * 1024)

			const oversizedBody = {
				largeData: 'X'.repeat(15 * 1024) // 15 KB
			}

			await expect(
				RequestQueue.enqueue({
					url: '/api/upload',
					method: 'POST',
					tags: ['test'],
					options: { method: 'POST', body: oversizedBody }
				})
			).rejects.toThrow(/exceeds maximum allowed size/)
		})

		it('enforces FIFO queue capacity limit when queue reaches MAX_QUEUE_SIZE', async () => {
			RequestQueue.setMaxQueueSize(3)

			const id1 = await RequestQueue.enqueue({
				url: '/api/1',
				method: 'POST',
				tags: ['tag1'],
				label: 'Item 1',
				options: { method: 'POST' }
			})

			const id2 = await RequestQueue.enqueue({
				url: '/api/2',
				method: 'POST',
				tags: ['tag2'],
				label: 'Item 2',
				options: { method: 'POST' }
			})

			const id3 = await RequestQueue.enqueue({
				url: '/api/3',
				method: 'POST',
				tags: ['tag3'],
				label: 'Item 3',
				options: { method: 'POST' }
			})

			expect(RequestQueue.queue.map(i => i.label)).toEqual(['Item 1', 'Item 2', 'Item 3'])

			// Enqueue 4th item -> Item 1 should be evicted (FIFO)
			await RequestQueue.enqueue({
				url: '/api/4',
				method: 'POST',
				tags: ['tag4'],
				label: 'Item 4',
				options: { method: 'POST' }
			})

			expect(RequestQueue.queue.length).toBe(3)
			expect(RequestQueue.queue.map(i => i.label)).toEqual(['Item 2', 'Item 3', 'Item 4'])
			expect(RequestQueue.queue.find(i => i.id === id1)).toBeUndefined()
		})
	})

	// ============================================================================
	// E6: Watcher Polling Removal from Toolkit Module
	// ============================================================================
	describe('E6: Watcher Polling does not belong to Katlux toolkit module', () => {
		it('Katlux toolkit module does not configure watchers, leaving them to the host application', async () => {
			const fs = await import('node:fs')
			const path = await import('node:path')
			const modulePath = path.resolve(__dirname, '../../packages/katlux-toolkit/src/module.ts')
			const moduleCode = fs.readFileSync(modulePath, 'utf-8')

			// Module should not define or mutate watchers or chokidar
			expect(moduleCode).not.toContain('chokidar')
			expect(moduleCode).not.toContain('usePolling')
			expect(moduleCode).not.toContain('watchOptions')
			expect(moduleCode).not.toContain('isLinux')
		})
	})
})
