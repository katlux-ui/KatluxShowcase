import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
	CFlatServerDataProvider,
	DEFAULT_MAX_CANDIDATE_REFILL_PAGES,
	MAX_CANDIDATE_REFILL_PAGES_HARD_CAP
} from '#providers/DataProvider/CFlatServerDataProvider'
import { CTreeServerDataProvider } from '#providers/DataProvider/CTreeServerDataProvider'
import { resolveMaxCandidateRefillPages } from '#providers/DataProvider/candidateVerification'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import * as hydration from '#providers/hydration'
import { EDataFilterOperator, type IDataProviderState } from '#providers/types'

async function encryptRows<T extends Record<string, unknown>>(
	cipher: CWebCryptoEncryptionProvider,
	rows: T[],
	fields: string[]
): Promise<T[]> {
	return await Promise.all(
		rows.map(async (row) => {
			const out: Record<string, unknown> = { ...row }
			for (const field of fields) {
				if (row[field] !== undefined) {
					out[field] = await cipher.encryptField(row[field], {
						recordId: row.id as string | number,
						fieldName: field
					})
				}
			}
			return out as T
		})
	)
}

describe('Encrypted server pagination: bounded candidate refills and approximate totals', () => {
	const AES_KEY = 'bounded-refill-aes-encryption-key-32b!'

	beforeEach(() => {
		vi.clearAllMocks()
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('normalizes maxCandidateRefillPages within [1, MAX_CANDIDATE_REFILL_PAGES_HARD_CAP]', () => {
		expect(DEFAULT_MAX_CANDIDATE_REFILL_PAGES).toBe(3)
		expect(MAX_CANDIDATE_REFILL_PAGES_HARD_CAP).toBe(20)
		expect(resolveMaxCandidateRefillPages(undefined)).toBe(3)
		expect(resolveMaxCandidateRefillPages(Number.NaN)).toBe(3)
		expect(resolveMaxCandidateRefillPages(Number.POSITIVE_INFINITY)).toBe(3)
		expect(resolveMaxCandidateRefillPages(0)).toBe(1)
		expect(resolveMaxCandidateRefillPages(-10)).toBe(1)
		expect(resolveMaxCandidateRefillPages(5.9)).toBe(5)
		expect(resolveMaxCandidateRefillPages(999)).toBe(MAX_CANDIDATE_REFILL_PAGES_HARD_CAP)
	})

	it('caps sequential candidate-verification refill requests to the default bound (3) and exposes approximate upper-bound totals', async () => {
		const cipher = new CWebCryptoEncryptionProvider(AES_KEY)

		// 100 candidate rows across 10 server pages of 10: only 1 true match per server page (10 true total)
		const plain = Array.from({ length: 100 }, (_, i) => ({
			id: i + 1,
			name: i % 10 === 0 ? `katlux-match-${i + 1}` : `kat_atl_tlu_lux_fp_${i + 1}`
		}))
		const encrypted = await encryptRows(cipher, plain, ['name'])

		const fetchedPages: number[] = []
		const stateEvents: Array<{ state: IDataProviderState; changedKeys: string[] }> = []

		const provider = new CFlatServerDataProvider<{ id: number; name: string }>({
			idKey: 'id',
			pageSize: 10,
			encryption: {
				enabled: true,
				key: AES_KEY,
				fields: ['name']
			}
		})

		provider.onStateChange((state, changedKeys) => {
			stateEvents.push({ state, changedKeys: changedKeys as string[] })
		})

		provider.setFilter({
			operator: EDataFilterOperator.Contains,
			field: { name: 'katlux' },
			active: true
		})

		await provider.setPageDataHandler(async (page, size) => {
			fetchedPages.push(page)
			const start = (page - 1) * size
			return {
				rows: encrypted.slice(start, start + size),
				rowCount: encrypted.length
			}
		})

		// Strictly bounded to DEFAULT_MAX_CANDIDATE_REFILL_PAGES (3), not 9 or 10 requests
		expect(fetchedPages).toEqual([1, 2, 3])
		expect(provider.pageData.map((r) => r.id)).toEqual([1, 11, 21])

		// 100 candidates - 27 discarded false positives = 73 upper bound
		expect(provider.rowCount).toBe(73)
		expect(provider.isRowCountApproximate).toBe(true)
		expect(provider.rowCountMeta).toEqual({
			accuracy: 'approximate',
			verifiedCount: 3,
			upperBound: 73,
			hasMore: true,
			refillCapped: true,
			refillPagesFetched: 3
		})

		// Snapshot & state-change listeners expose the approximate semantics
		const snapshot = provider.getState()
		expect(snapshot.isRowCountApproximate).toBe(true)
		expect(snapshot.rowCountMeta?.accuracy).toBe('approximate')
		expect(snapshot.rowCountMeta?.refillCapped).toBe(true)
		expect(stateEvents.some((e) => e.changedKeys.includes('isRowCountApproximate'))).toBe(true)
		expect(stateEvents.some((e) => e.changedKeys.includes('rowCountMeta'))).toBe(true)

		// Repeating setCurrentPage(1) resumes the preserved stream for another bounded batch of 3 requests
		fetchedPages.length = 0
		await provider.setCurrentPage(1)
		expect(fetchedPages).toEqual([4, 5, 6])
		expect(provider.pageData.map((r) => r.id)).toEqual([1, 11, 21, 31, 41, 51])
		expect(provider.rowCount).toBe(46)
		expect(provider.isRowCountApproximate).toBe(true)
		expect(provider.rowCountMeta).toEqual({
			accuracy: 'approximate',
			verifiedCount: 6,
			upperBound: 46,
			hasMore: true,
			refillCapped: true,
			refillPagesFetched: 3
		})
	})

	it('respects custom maxCandidateRefillPages and clamps runtime overrides to the hard cap', async () => {
		const cipher = new CWebCryptoEncryptionProvider(AES_KEY)

		// 120 false-positive candidates (0 true matches) across 24 server pages of 5
		const plain = Array.from({ length: 120 }, (_, i) => ({
			id: i + 1,
			name: `kat_atl_tlu_lux_fp_${i + 1}`
		}))
		const encrypted = await encryptRows(cipher, plain, ['name'])

		// Case A: maxCandidateRefillPages = 1 (strictly 1 request per page load)
		const fetchedSingle: number[] = []
		const singleProvider = new CFlatServerDataProvider({
			idKey: 'id',
			pageSize: 5,
			maxCandidateRefillPages: 1,
			encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
		})
		singleProvider.setFilter({
			operator: EDataFilterOperator.Contains,
			field: { name: 'katlux' },
			active: true
		})
		await singleProvider.setPageDataHandler(async (page, size) => {
			fetchedSingle.push(page)
			const start = (page - 1) * size
			return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
		})
		expect(fetchedSingle).toEqual([1])
		expect(singleProvider.pageData).toEqual([])
		expect(singleProvider.rowCount).toBe(115)
		expect(singleProvider.isRowCountApproximate).toBe(true)
		expect(singleProvider.rowCountMeta.refillCapped).toBe(true)
		expect(singleProvider.rowCountMeta.refillPagesFetched).toBe(1)

		// Case B: attempting to exceed the hard cap (even via runtime mutation) is clamped to 20
		const fetchedCapped: number[] = []
		const hardCappedProvider = new CFlatServerDataProvider({
			idKey: 'id',
			pageSize: 5,
			maxCandidateRefillPages: 500,
			encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
		})
		expect(hardCappedProvider.maxCandidateRefillPages).toBe(MAX_CANDIDATE_REFILL_PAGES_HARD_CAP)
		hardCappedProvider.maxCandidateRefillPages = 999
		hardCappedProvider.setFilter({
			operator: EDataFilterOperator.Contains,
			field: { name: 'katlux' },
			active: true
		})
		await hardCappedProvider.setPageDataHandler(async (page, size) => {
			fetchedCapped.push(page)
			const start = (page - 1) * size
			return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
		})
		expect(fetchedCapped).toHaveLength(MAX_CANDIDATE_REFILL_PAGES_HARD_CAP)
		expect(hardCappedProvider.isRowCountApproximate).toBe(true)
		expect(hardCappedProvider.rowCountMeta.refillCapped).toBe(true)
		expect(hardCappedProvider.rowCountMeta.refillPagesFetched).toBe(MAX_CANDIDATE_REFILL_PAGES_HARD_CAP)
	})

	it('tightens approximate upper-bound totals monotonically and transitions to exact on exhaustion', async () => {
		const cipher = new CWebCryptoEncryptionProvider(AES_KEY)

		// 30 candidates across 6 server pages of 5: 2 true matches per page => 12 true total
		const plain = Array.from({ length: 30 }, (_, i) => {
			const offsetInPage = i % 5
			const isMatch = offsetInPage === 0 || offsetInPage === 2
			return {
				id: i + 1,
				name: isMatch ? `katlux-item-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`
			}
		})
		const encrypted = await encryptRows(cipher, plain, ['name'])

		const fetchedPages: number[] = []
		const provider = new CFlatServerDataProvider<{ id: number; name: string }>({
			idKey: 'id',
			pageSize: 5,
			maxCandidateRefillPages: 3,
			encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
		})

		provider.setFilter({
			operator: EDataFilterOperator.Contains,
			field: { name: 'katlux' },
			active: true
		})

		await provider.setPageDataHandler(async (page, size) => {
			fetchedPages.push(page)
			const start = (page - 1) * size
			return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
		})

		// Page 1 fills to 5 rows in 3 requests (6 verified, 9 discarded -> upper bound 21)
		expect(fetchedPages).toEqual([1, 2, 3])
		expect(provider.pageData).toHaveLength(5)
		expect(provider.rowCount).toBe(21)
		expect(provider.isRowCountApproximate).toBe(true)
		expect(provider.rowCountMeta).toEqual({
			accuracy: 'approximate',
			verifiedCount: 6,
			upperBound: 21,
			hasMore: true,
			refillCapped: false,
			refillPagesFetched: 3
		})

		// Page 2 fetches server pages 4 & 5 (10 verified, 15 discarded -> upper bound 15)
		fetchedPages.length = 0
		await provider.setCurrentPage(2)
		expect(fetchedPages).toEqual([4, 5])
		expect(provider.pageData).toHaveLength(5)
		expect(provider.rowCount).toBe(15)
		expect(provider.isRowCountApproximate).toBe(true)
		expect(provider.rowCountMeta.verifiedCount).toBe(10)
		expect(provider.rowCountMeta.upperBound).toBe(15)

		// Revisiting Page 1 reuses the verified stream with 0 requests and never inflates rowCount back up
		fetchedPages.length = 0
		await provider.setCurrentPage(1)
		expect(fetchedPages).toEqual([])
		expect(provider.pageData).toHaveLength(5)
		expect(provider.rowCount).toBe(15)
		expect(provider.isRowCountApproximate).toBe(true)
		expect(provider.rowCountMeta.refillPagesFetched).toBe(0)

		// Page 3 fetches the final server page 6 -> stream exhausted -> exact total 12
		fetchedPages.length = 0
		await provider.setCurrentPage(3)
		expect(fetchedPages).toEqual([6])
		expect(provider.pageData).toHaveLength(2)
		expect(provider.rowCount).toBe(12)
		expect(provider.isRowCountApproximate).toBe(false)
		expect(provider.rowCountMeta).toEqual({
			accuracy: 'exact',
			verifiedCount: 12,
			upperBound: 12,
			hasMore: false,
			refillCapped: false,
			refillPagesFetched: 1
		})

		// Clearing the filter returns to non-post-verified exact mode
		await provider.setFilter(null, true)
		expect(provider.isRowCountApproximate).toBe(false)
		expect(provider.rowCount).toBe(30)
		expect(provider.rowCountMeta).toEqual({
			accuracy: 'exact',
			verifiedCount: 30,
			upperBound: 30,
			hasMore: false,
			refillCapped: false,
			refillPagesFetched: 0
		})
	})

	it('bounds resolveRangeRows() virtual-scroll candidate refills and updates approximate metadata', async () => {
		const cipher = new CWebCryptoEncryptionProvider(AES_KEY)

		// 50 candidates across 10 server pages of 5: 1 match per page
		const plain = Array.from({ length: 50 }, (_, i) => ({
			id: i + 1,
			name: i % 5 === 0 ? `katlux-row-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`
		}))
		const encrypted = await encryptRows(cipher, plain, ['name'])

		const fetchedPages: number[] = []
		const provider = new CFlatServerDataProvider<{ id: number; name: string }>({
			idKey: 'id',
			pageSize: 5,
			maxCandidateRefillPages: 2,
			filter: {
				operator: EDataFilterOperator.Contains,
				field: { name: 'katlux' },
				active: true
			},
			encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
		})

		provider.pageDataHandler = async (page, size) => {
			fetchedPages.push(page)
			const start = (page - 1) * size
			return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
		}

		const rows = await provider.resolveRangeRows(0, 5)
		expect(fetchedPages).toEqual([1, 2])
		expect(rows.map((r) => r.id)).toEqual([1, 6])
		expect(provider.rowCount).toBe(42)
		expect(provider.isRowCountApproximate).toBe(true)
		expect(provider.rowCountMeta).toEqual({
			accuracy: 'approximate',
			verifiedCount: 2,
			upperBound: 42,
			hasMore: true,
			refillCapped: true,
			refillPagesFetched: 2
		})
	})

	it('counts the initial SSR-hydrated page toward maxCandidateRefillPages', async () => {
		const cipher = new CWebCryptoEncryptionProvider(AES_KEY)

		const plain = Array.from({ length: 50 }, (_, i) => ({
			id: i + 1,
			name: i % 5 === 0 ? `katlux-ssr-${i + 1}` : `kat_atl_tlu_lux_ssr_${i + 1}`
		}))
		const encrypted = await encryptRows(cipher, plain, ['name'])

		// Budget = 1: SSR page 1 consumes the full budget, so 0 follow-up refills are triggered
		const previousAdapter = hydration.getHydrationAdapter()
		try {
			const ssrOneRefillCalls: number[] = []
			hydration.setHydrationAdapter({
				getSSRData: () => ({
					rows: encrypted.slice(0, 5),
					rowCount: encrypted.length
				}) as any,
				fetchWithSSR: async (_key, fetcher) => await fetcher(),
				clearSSRData: () => {}
			})
			const providerOne = new CFlatServerDataProvider({
				idKey: 'id',
				pageSize: 5,
				SSR: true,
				maxCandidateRefillPages: 1,
				encryption: { enabled: true, key: AES_KEY, fields: ['name'], decryptOnSSR: true }
			})
			providerOne.setContextKey('ssr-bounded-1')
			providerOne.filter = {
				operator: EDataFilterOperator.Contains,
				field: { name: 'katlux' },
				active: true
			}
			providerOne.cancelPending()
			providerOne.pageDataHandler = async (page, size) => {
				ssrOneRefillCalls.push(page)
				const start = (page - 1) * size
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			}
			await providerOne.loadPageData()
			expect(ssrOneRefillCalls).toEqual([])
			expect(providerOne.pageData.map((r: any) => r.id)).toEqual([1])
			expect(providerOne.isRowCountApproximate).toBe(true)
			expect(providerOne.rowCountMeta).toEqual({
				accuracy: 'approximate',
				verifiedCount: 1,
				upperBound: 46,
				hasMore: true,
				refillCapped: true,
				refillPagesFetched: 1
			})

			// Budget = 3: SSR page 1 + at most 2 follow-up refill pages (pages 2 and 3)
			const ssrThreeRefillCalls: number[] = []
			const providerThree = new CFlatServerDataProvider({
				idKey: 'id',
				pageSize: 5,
				SSR: true,
				maxCandidateRefillPages: 3,
				encryption: { enabled: true, key: AES_KEY, fields: ['name'], decryptOnSSR: true }
			})
			providerThree.setContextKey('ssr-bounded-3')
			providerThree.filter = {
				operator: EDataFilterOperator.Contains,
				field: { name: 'katlux' },
				active: true
			}
			providerThree.cancelPending()
			providerThree.pageDataHandler = async (page, size) => {
				ssrThreeRefillCalls.push(page)
				const start = (page - 1) * size
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			}
			await providerThree.loadPageData()
			expect(ssrThreeRefillCalls).toEqual([2, 3])
			expect(providerThree.pageData.map((r: any) => r.id)).toEqual([1, 6, 11])
			expect(providerThree.rowCount).toBe(38)
			expect(providerThree.isRowCountApproximate).toBe(true)
			expect(providerThree.rowCountMeta).toEqual({
				accuracy: 'approximate',
				verifiedCount: 3,
				upperBound: 38,
				hasMore: true,
				refillCapped: true,
				refillPagesFetched: 3
			})
		} finally {
			hydration.setHydrationAdapter(previousAdapter)
		}
	})

	it('applies the same bounded refill cap and approximate total metadata to CTreeServerDataProvider while keeping fetchAll() complete', async () => {
		const cipher = new CWebCryptoEncryptionProvider(AES_KEY)

		// 20 root nodes across 10 pages of 2: 1 true match every 2 pages (5 true matches total)
		const plainNodes = Array.from({ length: 20 }, (_, i) => ({
			id: i + 1,
			parentId: null,
			name: i % 4 === 0 ? `katlux-node-${i + 1}` : `kat_atl_tlu_lux_node_${i + 1}`
		}))
		const encryptedNodes = await encryptRows(cipher, plainNodes, ['name'])

		const fetchedPages: number[] = []
		const treeProvider = new CTreeServerDataProvider({
			idKey: 'id',
			parentKey: 'parentId',
			pageSize: 2,
			maxCandidateRefillPages: 2,
			encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
		})
		treeProvider.setFilter({
			operator: EDataFilterOperator.Contains,
			field: { name: 'katlux' },
			active: true
		})

		await treeProvider.setPageDataHandler(async (page, size) => {
			fetchedPages.push(page)
			const start = (page - 1) * size
			return { rows: encryptedNodes.slice(start, start + size), rowCount: encryptedNodes.length }
		})

		// Page 1 bounded to 2 server requests
		expect(fetchedPages).toEqual([1, 2])
		expect(treeProvider.pageData.map((r: any) => r.id)).toEqual([1])
		expect(treeProvider.isRowCountApproximate).toBe(true)
		expect(treeProvider.rowCount).toBe(17)
		expect(treeProvider.rowCountMeta).toEqual({
			accuracy: 'approximate',
			verifiedCount: 1,
			upperBound: 17,
			hasMore: true,
			refillCapped: true,
			refillPagesFetched: 2
		})

		// fetchAll() still scans the remaining server pages to return all 5 true matches
		const allVerified = await treeProvider.fetchAll()
		expect(allVerified.map((r: any) => r.id)).toEqual([1, 5, 9, 13, 17])
	})
})
