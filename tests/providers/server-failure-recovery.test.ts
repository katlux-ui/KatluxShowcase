import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
	CAPIFlatServerDataProvider,
	CAPITreeServerDataProvider
} from '@katlux/providers'

describe('Provider Edge & Failure Recovery Tests (DEBT-030)', () => {
	beforeEach(() => {
		vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({ rows: [], rowCount: 0 }))
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	describe('CAPIFlatServerDataProvider HTTP Error Boundaries (401, 404, 500)', () => {
		it('handles 401 Unauthorized response without crashing, sets error state, and resets loading', async () => {
			const provider = new CAPIFlatServerDataProvider({ pageSize: 10 })
			await provider.setAPIUrl('/api/protected/resources')

			// Mock 401 error
			const err401 = Object.assign(new Error('Unauthorized'), {
				statusCode: 401,
				response: { status: 401, statusText: 'Unauthorized' }
			})
			vi.stubGlobal('$fetch', vi.fn().mockRejectedValue(err401))

			await provider.loadPageData()

			expect(provider.loading).toBe(false)
			expect(provider.error).toBeDefined()
			expect((provider.error as any).statusCode || (provider.error as any).response?.status).toBe(401)
			expect(provider.pageData).toEqual([])
			expect(provider.rowCount).toBe(0)
		})

		it('handles 404 Not Found response cleanly', async () => {
			const provider = new CAPIFlatServerDataProvider({ pageSize: 10 })
			await provider.setAPIUrl('/api/non-existent-endpoint')

			const err404 = Object.assign(new Error('Not Found'), {
				statusCode: 404,
				response: { status: 404, statusText: 'Not Found' }
			})
			vi.stubGlobal('$fetch', vi.fn().mockRejectedValue(err404))

			await provider.loadPageData()

			expect(provider.loading).toBe(false)
			expect(provider.error).toBeDefined()
			expect((provider.error as any).statusCode || (provider.error as any).response?.status).toBe(404)
			expect(provider.pageData).toEqual([])
		})

		it('handles 500 Internal Server Error and subsequent recovery on retry', async () => {
			const provider = new CAPIFlatServerDataProvider({ pageSize: 10 })
			await provider.setAPIUrl('/api/flaky-service')

			const err500 = Object.assign(new Error('Internal Server Error'), {
				statusCode: 500,
				response: { status: 500, statusText: 'Internal Server Error' }
			})
			vi.stubGlobal('$fetch', vi.fn().mockRejectedValue(err500))

			// First attempt fails with 500
			await provider.loadPageData()
			expect(provider.loading).toBe(false)
			expect(provider.error).toBeDefined()
			expect((provider.error as any).statusCode || (provider.error as any).response?.status).toBe(500)
			expect(provider.pageData).toEqual([])

			// Second attempt (retry) recovers successfully
			vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({
				rows: [
					{ id: 1, name: 'Recovered Item 1' },
					{ id: 2, name: 'Recovered Item 2' }
				],
				rowCount: 2
			}))

			await provider.refresh(true)
			expect(provider.loading).toBe(false)
			expect(provider.error).toBeNull()
			expect(provider.pageData).toHaveLength(2)
			expect(provider.pageData[0].name).toBe('Recovered Item 1')
			expect(provider.rowCount).toBe(2)
		})

		it('handles request abort via AbortController and cancels in-flight fetch cleanly', async () => {
			const provider = new CAPIFlatServerDataProvider({ pageSize: 10 })
			await provider.setAPIUrl('/api/slow-stream')

			const fetchMock = vi.fn().mockImplementation((_url: string, opts: any) => {
				return new Promise((resolve, reject) => {
					if (opts?.signal?.aborted) {
						reject(new DOMException('The operation was aborted', 'AbortError'))
						return
					}
					if (opts?.signal) {
						opts.signal.addEventListener('abort', () => {
							reject(new DOMException('The operation was aborted', 'AbortError'))
						})
					}
				})
			})
			vi.stubGlobal('$fetch', fetchMock)

			const controller = new AbortController()
			const loadPromise = provider.loadPageData({ signal: controller.signal })

			// Abort the controller
			controller.abort()
			await loadPromise

			// Abort should not leave provider in permanent error state
			expect(provider.error).toBeNull()
			expect(provider.loading).toBe(false)
			expect(provider.pageData).toEqual([])
		})

		it('discards stale response when rapid consecutive requests overtake each other', async () => {
			const provider = new CAPIFlatServerDataProvider({ pageSize: 10 })
			await provider.setAPIUrl('/api/paginated')

			let slowResolve: (val: any) => void
			let fastResolve: (val: any) => void

			const fetchMock = vi.fn().mockImplementation((_url: string, opts: any) => {
				const page = opts?.query?.pageNumber
				if (page === 1) {
					return new Promise(resolve => {
						slowResolve = resolve
					})
				} else {
					return new Promise(resolve => {
						fastResolve = resolve
					})
				}
			})
			vi.stubGlobal('$fetch', fetchMock)

			// Fire page 1 (slow)
			provider.setCurrentPage(1)
			const p1 = provider.loadPageData()

			// Fire page 2 (fast)
			provider.setCurrentPage(2)
			const p2 = provider.loadPageData()

			// Yield to microtask queue so $fetch has executed
			await new Promise(resolve => setTimeout(resolve, 10))

			// Fast request (page 2) arrives first
			fastResolve!({
				rows: [{ id: 20, title: 'Page 2 Item' }],
				rowCount: 50
			})
			await p2

			expect(provider.pageData).toEqual([{ id: 20, title: 'Page 2 Item' }])

			// Slower request (page 1) arrives late
			slowResolve!({
				rows: [{ id: 10, title: 'Page 1 Stale Item' }],
				rowCount: 50
			})
			await p1

			// Page 2 data must not be overwritten by stale Page 1 result
			expect(provider.pageData).toEqual([{ id: 20, title: 'Page 2 Item' }])
		})
	})

	describe('CAPITreeServerDataProvider HTTP Error Boundaries & Tree Parameters', () => {
		it('handles 401 and 500 HTTP failures in tree data queries gracefully', async () => {
			const treeProvider = new CAPITreeServerDataProvider({
				pageSize: 20,
				idKey: 'id',
				parentKey: 'parentId'
			})
			await treeProvider.setAPIUrl('/api/tree/nodes')

			const err401 = Object.assign(new Error('Unauthorized'), {
				statusCode: 401,
				response: { status: 401, statusText: 'Unauthorized' }
			})
			vi.stubGlobal('$fetch', vi.fn().mockRejectedValue(err401))

			await treeProvider.loadPageData()

			expect(treeProvider.loading).toBe(false)
			expect(treeProvider.error).toBeDefined()
			expect((treeProvider.error as any).statusCode || (treeProvider.error as any).response?.status).toBe(401)
			expect(treeProvider.pageData).toEqual([])
		})

		it('serializes expandedNodes and tree hierarchy params into request query', async () => {
			let capturedQuery: any = null
			const fetchMock = vi.fn().mockImplementation((_url: string, opts: any) => {
				capturedQuery = opts?.query
				return Promise.resolve({
					rows: [
						{ id: 'root-1', name: 'Root 1', parentId: null },
						{ id: 'child-1-1', name: 'Child 1-1', parentId: 'root-1' }
					],
					rowCount: 2
				})
			})
			vi.stubGlobal('$fetch', fetchMock)

			const treeProvider = new CAPITreeServerDataProvider({
				pageSize: 15,
				idKey: 'id',
				parentKey: 'parentId'
			})
			await treeProvider.setAPIUrl('/api/tree/hierarchy')

			// Expand specific node
			treeProvider.expand('root-1')
			await treeProvider.loadPageData()

			expect(fetchMock).toHaveBeenCalled()
			expect(capturedQuery).toBeDefined()
			expect(capturedQuery.parentKey).toBe('parentId')
			expect(capturedQuery.idKey).toBe('id')
			expect(capturedQuery.expandedNodes).toContain('root-1')
			expect(treeProvider.pageData).toHaveLength(2)
		})

		it('recovers after transient network error via refresh()', async () => {
			const treeProvider = new CAPITreeServerDataProvider({ pageSize: 10 })
			await treeProvider.setAPIUrl('/api/tree/flaky')

			// Fails first with 500
			const err500 = Object.assign(new Error('ETIMEDOUT: Connection lost'), {
				statusCode: 500
			})
			vi.stubGlobal('$fetch', vi.fn().mockRejectedValue(err500))

			await treeProvider.loadPageData()
			expect(treeProvider.error).toBeDefined()
			expect(treeProvider.loading).toBe(false)
			expect(treeProvider.pageData).toEqual([])

			// Recovers on refresh
			vi.stubGlobal('$fetch', vi.fn().mockResolvedValue({
				rows: [{ id: 'node-1', name: 'Active Node', parentId: null }],
				rowCount: 1
			}))

			await treeProvider.refresh(true)
			expect(treeProvider.error).toBeNull()
			expect(treeProvider.loading).toBe(false)
			expect(treeProvider.pageData).toHaveLength(1)
			expect(treeProvider.pageData[0].name).toBe('Active Node')
		})

		it('aborts pending tree request when cancelPending() is called', async () => {
			const treeProvider = new CAPITreeServerDataProvider({ pageSize: 10 })
			await treeProvider.setAPIUrl('/api/tree/slow')

			const fetchMock = vi.fn().mockImplementation((_url: string, opts: any) => {
				return new Promise((resolve, reject) => {
					if (opts?.signal?.aborted) {
						reject(new DOMException('The operation was aborted', 'AbortError'))
						return
					}
					if (opts?.signal) {
						opts.signal.addEventListener('abort', () => {
							reject(new DOMException('The operation was aborted', 'AbortError'))
						})
					}
				})
			})
			vi.stubGlobal('$fetch', fetchMock)

			const loadPromise = treeProvider.loadPageData()
			treeProvider.cancelPending()
			await loadPromise

			expect(treeProvider.error).toBeNull()
			expect(treeProvider.loading).toBe(false)
		})
	})
})
