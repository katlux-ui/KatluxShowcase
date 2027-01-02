import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CTreeServerDataProvider } from '#providers/DataProvider/CTreeServerDataProvider'
import { CAPITreeServerDataProvider } from '#providers/DataProvider/CAPITreeServerDataProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import * as hydration from '#providers/hydration'
import { EDataFilterOperator, type IDataFilter, type TreePaginationMode } from '#providers/types'

interface ITreeTestNode {
	id: number
	parentId: number | null
	name: string
	amount: number
}

async function encryptNodes(
	cipher: CWebCryptoEncryptionProvider,
	nodes: ITreeTestNode[],
	fields: Array<'name' | 'amount'>
): Promise<ITreeTestNode[]> {
	return await Promise.all(
		nodes.map(async (node) => {
			const out: Record<string, unknown> = { ...node }
			for (const field of fields) {
				out[field] = await cipher.encryptField(node[field], {
					recordId: node.id,
					fieldName: field
				})
			}
			return out as unknown as ITreeTestNode
		})
	)
}

function createDeferred<T>() {
	let resolve!: (value: T) => void
	let reject!: (reason?: unknown) => void
	const promise = new Promise<T>((res, rej) => {
		resolve = res
		reject = rej
	})
	return { promise, resolve, reject }
}

describe('CTreeServerDataProvider', () => {
	const AES_KEY = 'tree-parallel-refill-aes-key-32bytes!!!'
	const HMAC_KEY = 'tree-parallel-refill-hmac-key-32bytes!!'
	const RANGE_BUCKETS = {
		amount: { type: 'stepped' as const, step: 100, min: 0, max: 1000 }
	}

	beforeEach(() => {
		vi.clearAllMocks()
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('produces identical tree results, de-duplication, counts, and metadata across sequential and parallel refills for both paginateBy modes', async () => {
		const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
		// Build 12 root nodes with overlapping duplicate node references across pages to verify dedup ordering
		const plainRoots: ITreeTestNode[] = Array.from({ length: 12 }, (_, i) => ({
			id: i + 1,
			parentId: null,
			name: i % 3 === 0 ? `katlux-root-${i + 1}` : `kat_atl_tlu_lux_root_${i + 1}`,
			amount: (i + 1) * 100
		}))
		const plainChildren: ITreeTestNode[] = [
			{ id: 101, parentId: 1, name: 'kat_atl_tlu_lux_child_1', amount: 250 },
			{ id: 102, parentId: 4, name: 'katlux-child-4', amount: 450 }
		]
		const encryptedAll = await encryptNodes(cipher, [...plainRoots, ...plainChildren], ['name', 'amount'])
		const byId = new Map(encryptedAll.map((n) => [n.id, n]))
		const pages = [
			[byId.get(1)!, byId.get(2)!, byId.get(101)!],
			[byId.get(2)!, byId.get(3)!, byId.get(4)!], // duplicate id 2
			[byId.get(5)!, byId.get(6)!, byId.get(102)!],
			[byId.get(7)!, byId.get(8)!, byId.get(9)!],
			[byId.get(10)!, byId.get(11)!, byId.get(12)!]
		]

		const filters: IDataFilter[] = [
			{ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true },
			{ operator: EDataFilterOperator.NotEqual, field: { name: 'kat_atl_tlu_lux_root_2' }, active: true },
			{ operator: EDataFilterOperator.GreaterThan, field: { amount: 650 }, active: true }
		]

		const runMode = async (paginateBy: TreePaginationMode, filter: IDataFilter, concurrency: number) => {
			const provider = new CTreeServerDataProvider<ITreeTestNode>({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 2,
				paginateBy,
				maxCandidateRefillPages: 4,
				candidateRefillConcurrency: concurrency,
				encryption: {
					enabled: true,
					key: AES_KEY,
					hmacKey: HMAC_KEY,
					fields: ['name', 'amount'],
					rangeBuckets: RANGE_BUCKETS
				}
			})
			provider.setFilter(filter)
			provider.cancelPending()
			await provider.setPageDataHandler(async (page) => {
				if (page % 2 === 0) {
					await new Promise((r) => setTimeout(r, 10))
				}
				return {
					rows: pages[page - 1] ?? [],
					rowCount: paginateBy === 'root' ? plainRoots.length : encryptedAll.length
				}
			})
			const rangeRows = await provider.resolveRangeRows(0, 4)
			const allRows = await provider.fetchAll()
			return {
				pageIds: provider.pageData.map((r) => r.id),
				rowCount: provider.rowCount,
				isApprox: provider.isRowCountApproximate,
				meta: { ...provider.rowCountMeta },
				rangeIds: rangeRows.map((r) => r.id),
				allIds: allRows.map((r) => r.id)
			}
		}

		for (const paginateBy of ['all', 'root'] as TreePaginationMode[]) {
			for (const filter of filters) {
				const seq = await runMode(paginateBy, filter, 1)
				const par = await runMode(paginateBy, filter, 3)
				expect(par).toEqual(seq)
			}
		}
	})

	it('sends byte-for-byte identical outbound HTTP request bodies for CAPITreeServerDataProvider across sequential and parallel refills', async () => {
		const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
		const plainNodes: ITreeTestNode[] = Array.from({ length: 16 }, (_, i) => ({
			id: i + 1,
			parentId: null,
			name: i % 4 === 0 ? `katlux-node-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`,
			amount: (i + 1) * 50
		}))
		const encrypted = await encryptNodes(cipher, plainNodes, ['name', 'amount'])

		const run = async (concurrency: number) => {
			const recorded = new Map<number, { url: string; method: string; body: string }>()
			const provider = new CAPITreeServerDataProvider<ITreeTestNode>({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 3,
				maxCandidateRefillPages: 4,
				candidateRefillConcurrency: concurrency,
				queryUrl: '/api/tree/search',
				encryption: {
					enabled: true,
					key: AES_KEY,
					hmacKey: HMAC_KEY,
					fields: ['name', 'amount'],
					rangeBuckets: RANGE_BUCKETS
				}
			})
			vi.spyOn(provider.requestProvider, 'registerRequest').mockImplementation(async (url, opts) => {
				const rawBody = typeof opts?.body === 'string' ? opts.body : JSON.stringify(opts?.body ?? {})
				const parsed = JSON.parse(rawBody) as { pageNumber: number; pageSize: number }
				recorded.set(parsed.pageNumber, {
					url,
					method: String(opts?.method ?? 'GET'),
					body: rawBody
				})
				const start = (parsed.pageNumber - 1) * parsed.pageSize
				return {
					rows: encrypted.slice(start, start + parsed.pageSize),
					rowCount: encrypted.length
				} as never
			})
			provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
			provider.cancelPending()
			await provider.setAPIUrl('/api/tree')
			return { recorded, ids: provider.pageData.map((r) => r.id), meta: { ...provider.rowCountMeta } }
		}

		const seq = await run(1)
		const par = await run(4)
		expect(par.ids).toEqual(seq.ids)
		expect(par.meta).toEqual(seq.meta)
		expect(Array.from(par.recorded.keys()).sort((a, b) => a - b)).toEqual(
			Array.from(seq.recorded.keys()).sort((a, b) => a - b)
		)
		for (const [page, req] of seq.recorded.entries()) {
			expect(par.recorded.get(page)).toEqual(req)
		}
	})

	it('scans fetchAll() in parallel waves and honors AbortSignal without leaving partial tree state', async () => {
		const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
		const plainNodes: ITreeTestNode[] = Array.from({ length: 24 }, (_, i) => ({
			id: i + 1,
			parentId: null,
			name: i % 4 === 0 ? `katlux-fa-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`,
			amount: 100
		}))
		const encrypted = await encryptNodes(cipher, plainNodes, ['name'])

		let inFlight = 0
		let maxInFlight = 0
		let waveCount = 0

		const provider = new CTreeServerDataProvider<ITreeTestNode>({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 3,
			candidateRefillConcurrency: 4,
			encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
		})
		provider.filter = { operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true }
		provider.cancelPending()
		provider.pageDataHandler = async (page, size) => {
			if (inFlight === 0) waveCount++
			inFlight++
			maxInFlight = Math.max(maxInFlight, inFlight)
			await new Promise((r) => setTimeout(r, 15))
			inFlight--
			const start = (page - 1) * size
			return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
		}

		// 8 total server pages of 3: wave 1 = [1], wave 2 = [2,3,4,5], wave 3 = [6,7,8] -> 3 waves instead of 8
		const allRows = await provider.fetchAll()
		expect(waveCount).toBe(3)
		expect(maxInFlight).toBe(4)
		expect(allRows.map((r) => r.id)).toEqual([1, 5, 9, 13, 17, 21])

		// Aborted fetchAll forwards AbortSignal and returns []
		const abortController = new AbortController()
		let sawAbort = false
		const waveStarted = createDeferred<boolean>()
		const pending = createDeferred<{ rows: ITreeTestNode[]; rowCount: number }>()
		const abortProvider = new CTreeServerDataProvider<ITreeTestNode>({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 3,
			candidateRefillConcurrency: 3,
			encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
		})
		abortProvider.filter = { operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true }
		abortProvider.cancelPending()
		abortProvider.pageDataHandler = async (page, size, _f, _s, _t, opts) => {
			if (page === 1) {
				return { rows: encrypted.slice(0, size), rowCount: encrypted.length }
			}
			opts?.signal?.addEventListener('abort', () => {
				sawAbort = true
			})
			waveStarted.resolve(true)
			return await pending.promise
		}

		const fetchPromise = abortProvider.fetchAll({ signal: abortController.signal })
		await waveStarted.promise
		abortController.abort()
		pending.resolve({ rows: encrypted.slice(3, 6), rowCount: encrypted.length })
		expect(await fetchPromise).toEqual([])
		expect(sawAbort).toBe(true)
	})

	it('rolls back failed tree refill waves atomically and does not emit premature pruning telemetry', async () => {
		const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
		const plainNodes: ITreeTestNode[] = Array.from({ length: 15 }, (_, i) => ({
			id: i + 1,
			parentId: null,
			name: i % 5 === 0 ? `katlux-tree-err-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`,
			amount: 100
		}))
		const encrypted = await encryptNodes(cipher, plainNodes, ['name'])
		const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {})

		let failPage3 = true
		const provider = new CTreeServerDataProvider<ITreeTestNode>({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 3,
			maxCandidateRefillPages: 3,
			candidateRefillConcurrency: 2,
			encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
		})
		provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
		provider.cancelPending()
		await provider.setPageDataHandler(async (page, size) => {
			if (page === 3 && failPage3) {
				throw new Error('tree page 3 failure')
			}
			const start = (page - 1) * size
			return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
		})

		expect(provider.error).toBeInstanceOf(Error)
		expect((provider.error as Error).message).toBe('tree page 3 failure')
		expect(debugSpy).not.toHaveBeenCalled()

		// Retry starts from page 2 (proving failed wave [2, 3] was rolled back) with a fresh 3-page budget
		failPage3 = false
		const retriedPages: number[] = []
		const baseHandler = provider.pageDataHandler!
		provider.pageDataHandler = async (page, size, f, s, t, opts) => {
			retriedPages.push(page)
			return await baseHandler(page, size, f, s, t, opts)
		}
		await provider.setCurrentPage(1)
		expect(retriedPages).toEqual([2, 3, 4])
		expect(provider.error).toBeNull()
		expect(provider.pageData.map((r) => r.id)).toEqual([1, 6, 11])
		expect(debugSpy).toHaveBeenCalledTimes(1)
	})

	it('fetches follow-up SSR tree refill pages in parallel while honoring maxCandidateRefillPages', async () => {
		const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
		const plainNodes: ITreeTestNode[] = Array.from({ length: 24 }, (_, i) => ({
			id: i + 1,
			parentId: null,
			name: i % 4 === 0 ? `katlux-ssr-t-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`,
			amount: 100
		}))
		const encrypted = await encryptNodes(cipher, plainNodes, ['name'])

		const previousAdapter = hydration.getHydrationAdapter()
		try {
			hydration.setHydrationAdapter({
				getSSRData: () => ({ rows: encrypted.slice(0, 3), rowCount: encrypted.length }) as never,
				fetchWithSSR: async (_key, fetcher) => await fetcher(),
				clearSSRData: () => {}
			})

			let inFlight = 0
			let maxInFlight = 0
			const fetched: number[] = []

			const provider = new CTreeServerDataProvider<ITreeTestNode>({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 3,
				SSR: true,
				maxCandidateRefillPages: 4,
				candidateRefillConcurrency: 3,
				encryption: { enabled: true, key: AES_KEY, fields: ['name'], decryptOnSSR: true }
			})
			provider.setContextKey('tree-ssr-parallel')
			provider.filter = { operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true }
			provider.cancelPending()
			provider.pageDataHandler = async (page, size) => {
				fetched.push(page)
				inFlight++
				maxInFlight = Math.max(maxInFlight, inFlight)
				await new Promise((r) => setTimeout(r, 15))
				inFlight--
				const start = (page - 1) * size
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			}

			await provider.loadPageData()
			// SSR page 1 (id 1) + parallel wave [2, 3, 4]; targetCount = 3 is met after committing page 3 (id 1, 5, 9)
			expect(fetched).toEqual([2, 3, 4])
			expect(maxInFlight).toBe(3)
			expect(provider.pageData.map((r) => r.id)).toEqual([1, 5, 9])
			expect(provider.rowCountMeta.refillPagesFetched).toBe(3)
		} finally {
			hydration.setHydrationAdapter(previousAdapter)
		}
	})
})
