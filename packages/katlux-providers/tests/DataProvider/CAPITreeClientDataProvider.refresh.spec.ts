import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPITreeClientDataProvider } from '#providers/DataProvider/CAPITreeClientDataProvider'
import { CAPIFlatClientDataProvider } from '#providers/DataProvider/CAPIFlatClientDataProvider'
import { RequestProvider } from '#providers/RequestProvider/RequestProvider'
import { ECacheStrategy } from '#providers/types'

interface TreeRow {
	id: number
	parentId: number | null
	name: string
}

describe('CAPITreeClientDataProvider', () => {
	beforeEach(() => {
		;(RequestProvider as any).requestsInFlight = new Map()
		;(RequestProvider as any).inFlightBridges = new Map()
		;(RequestProvider as any).requestQueue = []
		;(RequestProvider as any).executing = false
		delete (globalThis as any).$fetch
	})

	afterEach(() => {
		vi.restoreAllMocks()
		delete (globalThis as any).$fetch
	})

	it('create() with refreshOnMutation sends POST once then GET, and subsequent refresh() sends GET (no prior GET)', async () => {
		let serverRows: TreeRow[] = [
			{ id: 1, parentId: null, name: 'Root' }
		]
		const calls: Array<{ url: string; method: string; body?: any }> = []

		;(globalThis as any).$fetch = vi.fn().mockImplementation(async (url: string, opts: any) => {
			const method = (opts?.method || 'GET').toUpperCase()
			calls.push({ url, method, body: opts?.body })
			if (method === 'POST') {
				const created: TreeRow = { id: serverRows.length + 1, ...opts.body }
				serverRows = [...serverRows, created]
				return { item: created }
			}
			return { rows: [...serverRows], rowCount: serverRows.length }
		})

		const provider = new CAPITreeClientDataProvider<TreeRow>({
			apiUrl: '/api/tree-nodes',
			refreshOnMutation: true
		})

		await provider.create({ id: 2, parentId: 1, name: 'Child A' })

		// Must be exactly POST followed by GET (never POST twice)
		expect(calls.map(c => c.method)).toEqual(['POST', 'GET'])
		expect(provider.allData).toHaveLength(2)
		expect(provider.allData.map(r => r.name)).toEqual(['Root', 'Child A'])

		// Subsequent refresh() and refresh(true) must send GET, never replay POST
		await provider.refresh()
		await provider.refresh(true)

		expect(calls.map(c => c.method)).toEqual(['POST', 'GET', 'GET', 'GET'])
		expect(calls.filter(c => c.method === 'POST')).toHaveLength(1)
	})

	it('create(), update(), delete() with refreshOnMutation after initial GET send fresh GETs and update tree state', async () => {
		let serverRows: TreeRow[] = [
			{ id: 1, parentId: null, name: 'Root' },
			{ id: 2, parentId: 1, name: 'Child 1' }
		]
		const calls: Array<{ url: string; method: string; body?: any }> = []

		;(globalThis as any).$fetch = vi.fn().mockImplementation(async (url: string, opts: any) => {
			const method = (opts?.method || 'GET').toUpperCase()
			calls.push({ url, method, body: opts?.body })
			if (method === 'POST') {
				serverRows = [...serverRows, opts.body]
				return { item: opts.body }
			}
			if (method === 'PUT') {
				serverRows = serverRows.map(r => (r.id === opts.body.id ? { ...r, ...opts.body } : r))
				return { item: opts.body }
			}
			if (method === 'DELETE') {
				const ids = new Set<number>(opts.body?.id ?? [])
				serverRows = serverRows.filter(r => !ids.has(r.id))
				return { deleted: true }
			}
			return { rows: [...serverRows], rowCount: serverRows.length }
		})

		const provider = new CAPITreeClientDataProvider<TreeRow>({
			apiUrl: '/api/tree-crud',
			refreshOnMutation: true,
			expandedByDefault: true
		})

		// Initial GET
		await provider.refreshData()
		expect(provider.allData).toHaveLength(2)

		// Create -> POST then GET
		await provider.create({ id: 3, parentId: 1, name: 'Child 2' })
		expect(provider.allData).toHaveLength(3)
		expect(provider.allData.find(r => r.id === 3)?.name).toBe('Child 2')

		// Update -> PUT then GET
		await provider.update({ id: 3, parentId: 1, name: 'Child 2 Renamed' })
		expect(provider.allData.find(r => r.id === 3)?.name).toBe('Child 2 Renamed')

		// Delete -> DELETE then GET
		await provider.delete([{ id: 2, parentId: 1, name: 'Child 1' }])
		expect(provider.allData.map(r => r.id)).toEqual([1, 3])

		// Explicit refresh after mutations -> GET
		await provider.refresh()

		expect(calls.map(c => c.method)).toEqual([
			'GET',
			'POST', 'GET',
			'PUT', 'GET',
			'DELETE', 'GET',
			'GET'
		])
	})

	it('optimistic create() (refreshOnMutation=false) does not trigger refresh, and subsequent manual refresh() sends GET', async () => {
		const serverRows: TreeRow[] = [
			{ id: 1, parentId: null, name: 'Root' }
		]
		const calls: Array<{ method: string }> = []

		;(globalThis as any).$fetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
			const method = (opts?.method || 'GET').toUpperCase()
			calls.push({ method })
			if (method === 'POST') {
				serverRows.push(opts.body)
				return { item: opts.body }
			}
			return { rows: [...serverRows], rowCount: serverRows.length }
		})

		const provider = new CAPITreeClientDataProvider<TreeRow>({
			apiUrl: '/api/tree-optimistic',
			refreshOnMutation: false
		})

		await provider.create({ id: 2, parentId: 1, name: 'Optimistic Child' })
		expect(calls.map(c => c.method)).toEqual(['POST'])
		expect(provider.allData).toHaveLength(1)

		// Manual refresh must send GET (fetching all 2 server rows), not replay POST
		await provider.refresh()
		expect(calls.map(c => c.method)).toEqual(['POST', 'GET'])
		expect(provider.allData).toHaveLength(2)
	})

	it('invalidates cached GET entries when refreshOnMutation is true so subsequent refresh(false) sees fresh data', async () => {
		let serverRows: TreeRow[] = [
			{ id: 1, parentId: null, name: 'Root' }
		]
		const calls: Array<{ method: string }> = []

		;(globalThis as any).$fetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
			const method = (opts?.method || 'GET').toUpperCase()
			calls.push({ method })
			if (method === 'POST') {
				serverRows = [...serverRows, opts.body]
				return { item: opts.body }
			}
			return { rows: [...serverRows], rowCount: serverRows.length }
		})

		const provider = new CAPITreeClientDataProvider<TreeRow>({
			apiUrl: '/api/tree-cached',
			cacheStrategy: ECacheStrategy.Memory,
			cacheLifetime: 60_000,
			refreshOnMutation: true
		})

		await provider.refreshData()
		expect(provider.allData).toHaveLength(1)

		await provider.create({ id: 2, parentId: 1, name: 'Cached Child' })
		expect(provider.allData).toHaveLength(2)

		// Soft refresh (disableCache=false) must not resurrect stale 1-row cached response
		await provider.refresh(false)
		expect(provider.allData).toHaveLength(2)
		expect(calls.filter(c => c.method === 'POST')).toHaveLength(1)
	})

	it('matches CAPIFlatClientDataProvider parity: create() with refreshOnMutation sends POST then GET', async () => {
		const flatCalls: string[] = []
		const treeCalls: string[] = []

		;(globalThis as any).$fetch = vi.fn().mockImplementation(async (url: string, opts: any) => {
			const method = (opts?.method || 'GET').toUpperCase()
			if (url.includes('flat')) flatCalls.push(method)
			else treeCalls.push(method)
			if (method === 'POST') return { item: opts.body }
			return { rows: [{ id: 1, parentId: null, name: 'Item 1' }], rowCount: 1 }
		})

		const flat = new CAPIFlatClientDataProvider({ apiUrl: '/api/flat-parity', refreshOnMutation: true })
		const tree = new CAPITreeClientDataProvider({ apiUrl: '/api/tree-parity', refreshOnMutation: true })

		await flat.create({ id: 1, name: 'Item 1' })
		await flat.refresh()

		await tree.create({ id: 1, parentId: null, name: 'Item 1' })
		await tree.refresh()

		expect(flatCalls).toEqual(['POST', 'GET', 'GET'])
		expect(treeCalls).toEqual(['POST', 'GET', 'GET'])
	})
})
