import { describe, it, expect, vi } from 'vitest'
import { ADataProvider } from '../../services/DataProvider/ADataProvider'

class TestDataProvider extends ADataProvider {
	loadPageData(): void {}
}

describe('ADataProvider batchUpdates', () => {
	it('synchronous callback: fires notify exactly once upon completion', () => {
		const provider = new TestDataProvider()
		const listener = vi.fn()
		provider.subscribe(listener)

		provider.batchUpdates(() => {
			provider.loading = true
			provider.rowCount = 10
			provider.initialLoad = false
		})

		expect(listener).toHaveBeenCalledTimes(1)
	})

	it('asynchronous callback: fires notify exactly once after promise settles', async () => {
		const provider = new TestDataProvider()
		const listener = vi.fn()
		provider.subscribe(listener)

		const promise = provider.batchUpdates(async () => {
			provider.loading = true
			await Promise.resolve()
			provider.rowCount = 42
		})

		// While async batch is in progress, notify should not fire
		expect(listener).toHaveBeenCalledTimes(0)

		await promise

		expect(listener).toHaveBeenCalledTimes(1)
		expect(provider.rowCount).toBe(42)
	})

	it('asynchronous callback: does not double-decrement _batchDepth (fixes silent notify suppression)', async () => {
		const provider = new TestDataProvider()
		const listener = vi.fn()
		provider.subscribe(listener)

		// 1. Run an async batch
		await provider.batchUpdates(async () => {
			provider.loading = true
			await Promise.resolve()
		})

		expect(listener).toHaveBeenCalledTimes(1)
		listener.mockClear()

		// 2. Prior to fix, _batchDepth was -1 here. Now it should be 0.
		// Run a second batch - notifications should NOT be suppressed.
		provider.batchUpdates(() => {
			provider.rowCount = 100
		})

		expect(listener).toHaveBeenCalledTimes(1)

		// 3. Directly modifying a property should immediately notify when depth is 0
		listener.mockClear()
		provider.loading = false
		expect(listener).toHaveBeenCalledTimes(1)
	})

	it('nested sync and async updates track batch depth correctly', async () => {
		const provider = new TestDataProvider()
		const listener = vi.fn()
		provider.subscribe(listener)

		await provider.batchUpdates(async () => {
			provider.loading = true
			provider.batchUpdates(() => {
				provider.rowCount = 5
			})
			expect(listener).toHaveBeenCalledTimes(0)
			await Promise.resolve()
			provider.rowCount = 10
		})

		expect(listener).toHaveBeenCalledTimes(1)
		expect(provider.rowCount).toBe(10)
	})

	it('callback throws synchronously: resets batch depth properly and allows subsequent notify', () => {
		const provider = new TestDataProvider()
		const listener = vi.fn()
		provider.subscribe(listener)

		expect(() => {
			provider.batchUpdates(() => {
				provider.loading = true
				throw new Error('sync failure')
			})
		}).toThrow('sync failure')

		// notify should have fired for the pending notify triggered before error
		expect(listener).toHaveBeenCalledTimes(1)

		listener.mockClear()
		// subsequent change should notify normally
		provider.rowCount = 99
		expect(listener).toHaveBeenCalledTimes(1)
	})

	it('callback rejects asynchronously: resets batch depth and fires pending notify', async () => {
		const provider = new TestDataProvider()
		const listener = vi.fn()
		provider.subscribe(listener)

		await expect(
			provider.batchUpdates(async () => {
				provider.loading = true
				await Promise.resolve()
				throw new Error('async failure')
			}),
		).rejects.toThrow('async failure')

		expect(listener).toHaveBeenCalledTimes(1)

		listener.mockClear()
		provider.rowCount = 50
		expect(listener).toHaveBeenCalledTimes(1)
	})

	it('cancelPending cancels active filter and sort debounced loads', async () => {
		vi.useFakeTimers()
		try {
			const provider = new TestDataProvider()
			const loadSpy = vi.spyOn(provider, 'loadPageData')

			// Trigger debounced filter (300ms)
			provider.setFilter({ field: { name: 'test' }, operator: 0 as any, active: true })

			// Trigger debounced sort (200ms)
			provider.setSortList([{ field: 'name', direction: 'asc' }], false)

			// Cancel pending before timer expires
			provider.cancelPending()

			// Fast-forward time past both debounce durations
			vi.advanceTimersByTime(500)

			// loadPageData should NOT have been called
			expect(loadSpy).not.toHaveBeenCalled()
		} finally {
			vi.useRealTimers()
		}
	})

	it('CFlatServerDataProvider and CTreeServerDataProvider cancelPending aborts in-flight request', async () => {
		const { CFlatServerDataProvider } = await import('../../services/DataProvider/CFlatServerDataProvider')
		const { CTreeServerDataProvider } = await import('../../services/DataProvider/CTreeServerDataProvider')

		let abortReceived = false
		const flatServer = new CFlatServerDataProvider()
		flatServer.setPageDataHandler(async (_p, _s, _f, _st, opts) => {
			opts?.signal?.addEventListener('abort', () => {
				abortReceived = true
			})
			return new Promise(() => {})
		})
		await new Promise(r => setTimeout(r, 10))
		flatServer.cancelPending()
		expect(abortReceived).toBe(true)

		let treeAbortReceived = false
		const treeServer = new CTreeServerDataProvider()
		treeServer.setPageDataHandler(async (_p, _s, _f, _st, _t, opts) => {
			opts?.signal?.addEventListener('abort', () => {
				treeAbortReceived = true
			})
			return new Promise(() => {})
		})
		await new Promise(r => setTimeout(r, 10))
		treeServer.cancelPending()
		expect(treeAbortReceived).toBe(true)
	})

	it('CTreeClientDataProvider setData preserves existing expanded nodes', async () => {
		const { CTreeClientDataProvider } = await import('../../services/DataProvider/CTreeClientDataProvider')
		const tree = new CTreeClientDataProvider({ idKey: 'id', parentKey: 'parentId' })
		tree.setData([
			{ id: 1, parentId: null, name: 'Root' },
			{ id: 2, parentId: 1, name: 'Child 1' },
			{ id: 3, parentId: 1, name: 'Child 2' }
		])

		tree.expandNode(1)
		expect(tree.expandedNodes.has(1)).toBe(true)

		// Update data with new/modified items including existing root
		tree.setData([
			{ id: 1, parentId: null, name: 'Root Renamed' },
			{ id: 2, parentId: 1, name: 'Child 1' },
			{ id: 3, parentId: 1, name: 'Child 2' },
			{ id: 4, parentId: 1, name: 'Child 3' }
		])

		// Expansion state of node 1 must be preserved
		expect(tree.expandedNodes.has(1)).toBe(true)
	})
})
