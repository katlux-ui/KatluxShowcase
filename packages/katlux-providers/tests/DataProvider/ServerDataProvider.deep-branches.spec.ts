import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CFlatServerDataProvider } from '#providers/DataProvider/CFlatServerDataProvider'
import { CTreeServerDataProvider } from '#providers/DataProvider/CTreeServerDataProvider'
import * as hydration from '#providers/hydration'

vi.mock('#providers/hydration', () => ({
	getSSRData: vi.fn(() => null),
	fetchWithSSR: vi.fn(async (_key: string, fetcher: () => Promise<any>) => await fetcher())
}))

describe('CFlatServerDataProvider deep branch coverage', () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('handles allData getter/setter and _invalidateUnpaginatedData', async () => {
		const provider = new CFlatServerDataProvider<{ id: number; name: string }>({ pageSize: 2 })
		provider.allData = [{ id: 1, name: 'A' }]
		expect(provider.allData).toEqual([{ id: 1, name: 'A' }])

		// Non-array assignment resets to []
		provider.allData = null as any
		expect(provider.allData).toEqual([])

		// fetchAll populates _unpaginatedData when signature matches
		provider.pageDataHandler = vi.fn(async () => ({
			rows: [{ id: 1, name: 'A' }, { id: 2, name: 'B' }, { id: 3, name: 'C' }],
			rowCount: 3
		}))
		const all = await provider.fetchAll()
		expect(all).toHaveLength(3)
		expect(provider.allData).toHaveLength(3)

		// Changing sort/filter invalidates signature so allData falls back to _allData
		provider.sortList = [{ field: 'name', direction: 'asc' }]
		expect(provider.allData).toEqual([])
	})

	it('handles setEncryption, clearEncryption, setContextKey, and setCurrentPage', async () => {
		const enc1 = { enabled: true, keyId: 'k1' } as any
		const enc2 = { enabled: true, keyId: 'k2' } as any
		const provider = new CFlatServerDataProvider({ encryption: enc1 })
		expect(provider.encryption).toBe(enc1)

		provider.setEncryption(enc2)
		expect(provider.encryption).toBe(enc2)

		provider.clearEncryption()
		expect(provider.encryption).toBeUndefined()
		// Calling clearEncryption again when undefined is a no-op
		provider.clearEncryption()
		expect(provider.encryption).toBeUndefined()

		provider.setContextKey('ctx-1')
		expect(provider.contextKey).toBe('ctx-1')

		const handler = vi.fn(async (page: number) => ({
			rows: [{ id: page }],
			rowCount: 10
		}))
		await provider.setPageDataHandler(handler)
		expect(provider.pageData).toEqual([{ id: 1 }])

		await provider.setCurrentPage(2)
		expect(provider.currentPage).toBe(2)
		expect(provider.pageData).toEqual([{ id: 2 }])
	})

	it('handles SSR hydration via getSSRData and fetchWithSSR', async () => {
		const provider = new CFlatServerDataProvider<{ id: number }>({
			SSR: true,
			pageSize: 2
		})
		provider.SSR = true
		provider.initialLoad = true
		provider.setContextKey('ssr-flat')
		provider.pageDataHandler = vi.fn(async () => ({ rows: [{ id: 1 }, { id: 2 }], rowCount: 2 }))

		vi.mocked(hydration.fetchWithSSR).mockResolvedValueOnce({
			rows: [{ id: 1 }, { id: 2 }],
			rowCount: 2
		})

		await provider.loadPageData()
		expect(provider.pageData).toEqual([{ id: 1 }, { id: 2 }])
		expect(provider.rowCount).toBe(2)
		expect(provider.initialLoad).toBe(false)

		// Now test fetchWithSSR path when getSSRData returns null
		const provider2 = new CFlatServerDataProvider<{ id: number }>({
			SSR: true,
			pageSize: 2
		})
		provider2.setContextKey('ssr-flat-2')
		provider2.pageDataHandler = vi.fn(async () => ({ rows: [{ id: 10 }], rowCount: 1 }))
		vi.mocked(hydration.getSSRData).mockReturnValueOnce(null)
		vi.mocked(hydration.fetchWithSSR).mockResolvedValueOnce({
			rows: [{ id: 10 }],
			rowCount: 1
		})

		await provider2.loadPageData()
		expect(provider2.pageData).toEqual([{ id: 10 }])
		expect(provider2.initialLoad).toBe(false)
	})

	it('handles null handler result, AbortError, non-abort error, and stale requestId', async () => {
		const provider = new CFlatServerDataProvider<{ id: number }>({ pageSize: 2 })
		provider.pageDataHandler = vi.fn(async () => null as any)
		await provider.loadPageData()
		expect(provider.initialLoad).toBe(false)
		expect(provider.error).toBeNull()

		// AbortError is ignored
		const abortErr = new Error('Aborted')
		abortErr.name = 'AbortError'
		provider.pageDataHandler = vi.fn(async () => {
			throw abortErr
		})
		await provider.loadPageData()
		expect(provider.error).toBeNull()

		// Non-abort error sets provider.error
		const netErr = new Error('Network failure')
		provider.pageDataHandler = vi.fn(async () => {
			throw netErr
		})
		await provider.loadPageData()
		expect(provider.error).toBe(netErr)
		expect(provider.initialLoad).toBe(false)

		// Out-of-order stale request is discarded
		let resolveFirst!: (val: any) => void
		const firstPromise = new Promise((r) => { resolveFirst = r })
		let callCount = 0
		provider.pageDataHandler = vi.fn(async () => {
			callCount++
			if (callCount === 1) return firstPromise
			return { rows: [{ id: 2 }], rowCount: 1 }
		}) as any

		const p1 = provider.loadPageData()
		const p2 = provider.loadPageData()
		await p2
		resolveFirst({ rows: [{ id: 1 }], rowCount: 1 })
		await p1
		expect(provider.pageData).toEqual([{ id: 2 }])
	})

	it('handles hasMore, loadMore, activePageLoad waiting, and query change during accumulate', async () => {
		const provider = new CFlatServerDataProvider<{ id: number }>({ pageSize: 2 })
		expect(provider.hasMore).toBe(false)

		provider.pageDataHandler = vi.fn(async (page: number) => {
			if (page === 1) return { rows: [{ id: 1 }, { id: 2 }], rowCount: 4 }
			return { rows: [{ id: 3 }, { id: 4 }], rowCount: 4 }
		})

		await provider.loadPageData()
		expect(provider.hasMore).toBe(true)

		await provider.loadMore()
		expect(provider.pageData).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }, { id: 4 }])
		expect(provider.hasMore).toBe(false)

		// loadMore when hasMore is false is a no-op
		await provider.loadMore()
		expect(provider.pageDataHandler).toHaveBeenCalledTimes(2)

		// loadMore waits for _activePageLoad even if it rejects
		const provider2 = new CFlatServerDataProvider<{ id: number }>({ pageSize: 2 })
		let rejectActive!: (e: any) => void
		provider2.pageDataHandler = vi.fn(() => new Promise((_, rej) => { rejectActive = rej })) as any
		const active = provider2.loadPageData()
		const morePromise = provider2.loadMore()
		rejectActive(new Error('fail'))
		await active
		await morePromise
		expect(provider2.error).toBeInstanceOf(Error)
	})

	it('handles fetchAll returning null and refresh(hardRefresh)', async () => {
		const provider = new CFlatServerDataProvider<{ id: number }>({ pageSize: 2 })
		provider.pageDataHandler = vi.fn(async () => null as any)
		expect(await provider.fetchAll()).toEqual([])

		provider.pageDataHandler = vi.fn(async (_page, _ps, _f, _s, opts) => ({
			rows: [{ id: opts?.disableCache ? 99 : 1 }],
			rowCount: 1
		}))
		await provider.refresh(true)
		expect(provider.pageData).toEqual([{ id: 99 }])

		await provider.refresh(false)
		expect(provider.pageData).toEqual([{ id: 1 }])
	})

	it('handles resolveRangeRows edge cases, cache hit, _allData reuse, and in-flight dedup', async () => {
		const provider = new CFlatServerDataProvider<{ id: number }>({ pageSize: 2 })
		expect(await provider.resolveRangeRows(2, 2)).toEqual([])
		expect(await provider.resolveRangeRows(-1, 2)).toEqual([])

		provider.pageDataHandler = vi.fn(async (page: number) => ({
			rows: [{ id: (page - 1) * 2 + 1 }, { id: (page - 1) * 2 + 2 }],
			rowCount: 6
		}))

		await provider.loadPageData()
		expect(await provider.resolveRangeRows(10, 12)).toEqual([])

		// Page 1 is reused from _allData without calling pageDataHandler
		const p1Rows = await provider.resolveRangeRows(0, 2)
		expect(p1Rows).toEqual([{ id: 1 }, { id: 2 }])
		expect(provider.pageDataHandler).toHaveBeenCalledTimes(1)

		// Concurrent range requests for page 2 & 3 deduplicate in-flight fetches
		const [r1, r2] = await Promise.all([
			provider.resolveRangeRows(2, 5),
			provider.resolveRangeRows(2, 4)
		])
		expect(r1).toEqual([{ id: 3 }, { id: 4 }, { id: 5 }])
		expect(r2).toEqual([{ id: 3 }, { id: 4 }])
		// Page 2 and 3 fetched once each (+1 initial load = 3)
		expect(provider.pageDataHandler).toHaveBeenCalledTimes(3)

		// Subsequent call hits _rangeCache
		expect(await provider.resolveRangeRows(2, 4)).toEqual([{ id: 3 }, { id: 4 }])
		expect(provider.pageDataHandler).toHaveBeenCalledTimes(3)

		// pageSize <= 0 delegates to super.resolveRangeRows
		provider.pageSize = 0
		expect(await provider.resolveRangeRows(0, 1)).toEqual([{ id: 1 }])
	})

	it('handles cancelPending', () => {
		const provider = new CFlatServerDataProvider({ pageSize: 2 })
		let capturedSignal: AbortSignal | undefined
		provider.pageDataHandler = vi.fn((_p, _ps, _f, _s, opts) => {
			capturedSignal = opts?.signal
			return new Promise(() => {})
		}) as any
		provider.loadPageData()
		expect(capturedSignal?.aborted).toBe(false)
		provider.cancelPending()
		expect(capturedSignal?.aborted).toBe(true)
		// Second call when abortController is null is a safe no-op
		expect(() => provider.cancelPending()).not.toThrow()
		expect(provider.hasPendingDebounce).toBe(false)
	})
})

describe('CTreeServerDataProvider deep branch coverage', () => {
	beforeEach(() => {
		vi.clearAllMocks()
	})

	it('handles constructor options, encryption, contextKey, and unpaginatedData', async () => {
		const enc1 = { enabled: true, keyId: 't1' } as any
		const enc2 = { enabled: true, keyId: 't2' } as any
		const provider = new CTreeServerDataProvider({
			parentKey: 'pId',
			idKey: 'nodeId',
			expandedByDefault: true,
			paginateBy: 'root',
			encryption: enc1,
			pageSize: 2
		})

		expect(provider.parentKey).toBe('pId')
		expect(provider.idKey).toBe('nodeId')
		expect(provider.expandedByDefault).toBe(true)
		expect(provider.paginateBy).toBe('root')
		expect(provider.unpaginatedData).toBeNull()

		provider.setEncryption(enc2)
		expect(provider.encryption).toBe(enc2)
		provider.clearEncryption()
		expect(provider.encryption).toBeUndefined()
		provider.clearEncryption()
		expect(provider.encryption).toBeUndefined()

		provider.setContextKey('tree-ctx')
		expect(provider.contextKey).toBe('tree-ctx')

		provider.sortList = [{ field: 'name', direction: 'asc' }]
		provider.filter = { field: { name: 'a' }, operator: 'eq' as any, active: true }
		expect(provider.unpaginatedData).toBeNull()
	})

	it('handles SSR hydration via getSSRData and fetchWithSSR', async () => {
		const provider = new CTreeServerDataProvider<{ id: number; parentId: number | null }>({
			SSR: true,
			pageSize: 2
		})
		provider.SSR = true
		provider.initialLoad = true
		provider.setContextKey('ssr-tree')
		provider.pageDataHandler = vi.fn(async () => ({ rows: [{ id: 1, parentId: null }], rowCount: 1 }))

		vi.mocked(hydration.fetchWithSSR).mockResolvedValueOnce({
			rows: [{ id: 1, parentId: null }],
			rowCount: 1
		})

		await provider.loadPageData()
		expect(provider.pageData).toEqual([{ id: 1, parentId: null }])
		expect(provider.rowCount).toBe(1)
		expect(provider.initialLoad).toBe(false)

		const provider2 = new CTreeServerDataProvider<{ id: number; parentId: number | null }>({
			SSR: true,
			pageSize: 2
		})
		provider2.setContextKey('ssr-tree-2')
		provider2.pageDataHandler = vi.fn(async () => ({ rows: [{ id: 2, parentId: null }], rowCount: 1 }))
		vi.mocked(hydration.getSSRData).mockReturnValueOnce(null)
		vi.mocked(hydration.fetchWithSSR).mockResolvedValueOnce({
			rows: [{ id: 2, parentId: null }],
			rowCount: 1
		})

		await provider2.loadPageData()
		expect(provider2.pageData).toEqual([{ id: 2, parentId: null }])
	})

	it('handles loadPageData null result, AbortError, non-abort error, and setCurrentPage', async () => {
		const provider = new CTreeServerDataProvider<{ id: number }>({ pageSize: 2 })
		provider.pageDataHandler = vi.fn(async () => null as any)
		await provider.loadPageData()
		expect(provider.initialLoad).toBe(false)

		const abortErr = new Error('Aborted')
		abortErr.name = 'AbortError'
		provider.pageDataHandler = vi.fn(async () => { throw abortErr })
		await provider.loadPageData()
		expect(provider.error).toBeNull()

		const err = new Error('Tree error')
		provider.pageDataHandler = vi.fn(async () => { throw err })
		await provider.loadPageData()
		expect(provider.error).toBe(err)

		provider.pageDataHandler = vi.fn(async (page: number) => ({
			rows: [{ id: page }],
			rowCount: 5
		}))
		await provider.setCurrentPage(2)
		expect(provider.pageData).toEqual([{ id: 2 }])
	})

	it('handles loadMore, refresh, fetchAll caching, and resolveRangeRows', async () => {
		const provider = new CTreeServerDataProvider<{ id: number }>({ pageSize: 2 })
		provider.pageDataHandler = vi.fn(async (page: number) => ({
			rows: [{ id: (page - 1) * 2 + 1 }, { id: (page - 1) * 2 + 2 }],
			rowCount: 4
		}))

		await provider.loadPageData()
		expect(provider.hasMore).toBe(true)

		await provider.loadMore()
		expect(provider.pageData).toHaveLength(4)
		expect(provider.hasMore).toBe(false)

		// fetchAll caches result
		const all1 = await provider.fetchAll()
		const callsAfterAll1 = (provider.pageDataHandler as any).mock.calls.length
		const all2 = await provider.fetchAll()
		expect(all1).toBe(all2)
		expect(provider.pageDataHandler).toHaveBeenCalledTimes(callsAfterAll1)
		// disableCache bypasses cache
		const all3 = await provider.fetchAll({ disableCache: true })
		expect(all3).toEqual([{ id: 1 }, { id: 2 }])
		expect((provider.pageDataHandler as any).mock.calls.length).toBeGreaterThan(callsAfterAll1)

		// resolveRangeRows
		expect(await provider.resolveRangeRows(2, 2)).toEqual([])
		expect(await provider.resolveRangeRows(10, 12)).toEqual([])
		const range = await provider.resolveRangeRows(0, 3)
		expect(range).toEqual([{ id: 1 }, { id: 2 }, { id: 3 }])

		// refresh
		await provider.refresh(true)
		expect(provider.pageData).toEqual([{ id: 1 }, { id: 2 }])
	})

	it('handles expand/collapse API and isExpanded with expandedByDefault', async () => {
		const provider = new CTreeServerDataProvider<{ id: number }>({
			pageSize: 2,
			expandedByDefault: false
		})
		expect(provider.isExpanded(1)).toBe(false)

		provider.toggleNode(1)
		expect(provider.isExpanded(1)).toBe(true)
		provider.toggleNode(1)
		expect(provider.isExpanded(1)).toBe(false)

		provider.expand(2)
		expect(provider.isExpanded(2)).toBe(true)
		provider.collapse(2)
		expect(provider.isExpanded(2)).toBe(false)

		provider.expand(3)
		provider.collapseAll()
		expect(provider.isExpanded(3)).toBe(false)

		// With pageDataHandler and initialLoad = false, expand/collapse/toggleNode/collapseAll trigger loadPageData
		provider.pageDataHandler = vi.fn(async () => ({ rows: [{ id: 1 }], rowCount: 1 }))
		await provider.loadPageData()
		expect(provider.initialLoad).toBe(false)
		const callsBeforeTreeOps = (provider.pageDataHandler as any).mock.calls.length

		provider.expand(10)
		expect(provider.isExpanded(10)).toBe(true)
		provider.collapse(10)
		expect(provider.isExpanded(10)).toBe(false)
		provider.toggleNode(10)
		expect(provider.isExpanded(10)).toBe(true)
		provider.collapseAll()
		expect(provider.isExpanded(10)).toBe(false)
		expect((provider.pageDataHandler as any).mock.calls.length).toBeGreaterThan(callsBeforeTreeOps)

		// expandedByDefault: true inverts isExpanded
		const providerDefaultExp = new CTreeServerDataProvider({ expandedByDefault: true })
		expect(providerDefaultExp.isExpanded(1)).toBe(true)
		providerDefaultExp.toggleNode(1)
		expect(providerDefaultExp.isExpanded(1)).toBe(false)
	})

	it('handles cancelPending', () => {
		const provider = new CTreeServerDataProvider({ pageSize: 2 })
		let capturedSignal: AbortSignal | undefined
		provider.pageDataHandler = vi.fn((_p, _ps, _f, _s, _tp, opts) => {
			capturedSignal = opts?.signal
			return new Promise(() => {})
		}) as any
		provider.loadPageData()
		expect(capturedSignal?.aborted).toBe(false)
		provider.cancelPending()
		expect(capturedSignal?.aborted).toBe(true)
		expect(() => provider.cancelPending()).not.toThrow()
		expect(provider.hasPendingDebounce).toBe(false)
	})
})
