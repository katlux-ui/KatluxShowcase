import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import {
	CFlatServerDataProvider,
	DEFAULT_CANDIDATE_REFILL_CONCURRENCY,
	MAX_CANDIDATE_REFILL_CONCURRENCY_HARD_CAP
} from '#providers/DataProvider/CFlatServerDataProvider'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'
import {
	computeCandidateRefillWaveSize,
	resolveCandidateRefillConcurrency
} from '#providers/DataProvider/candidateVerification'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import * as hydration from '#providers/hydration'
import { EDataFilterOperator, type IDataFilter, type IDataSort } from '#providers/types'

interface ITestRow {
	id: number
	name: string
	amount: number
	category: string
}

function createSeededRandom(seed: number): () => number {
	let state = seed >>> 0
	return () => {
		state = (state * 1664525 + 1013904223) >>> 0
		return state / 0x100000000
	}
}

async function encryptRows(
	cipher: CWebCryptoEncryptionProvider,
	rows: ITestRow[],
	fields: Array<keyof ITestRow>
): Promise<ITestRow[]> {
	return await Promise.all(
		rows.map(async (row) => {
			const out: Record<string, unknown> = { ...row }
			for (const field of fields) {
				out[field] = await cipher.encryptField(row[field], {
					recordId: row.id,
					fieldName: field
				})
			}
			return out as unknown as ITestRow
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

describe('CFlatServerDataProvider', () => {
	const AES_KEY = 'parallel-refill-aes-encryption-key-32b!'
	const HMAC_KEY = 'parallel-refill-hmac-index-key-32bytes!'
	const RANGE_BUCKETS = {
		amount: { type: 'stepped' as const, step: 100, min: 0, max: 1000 }
	}

	beforeEach(() => {
		vi.clearAllMocks()
	})

	afterEach(() => {
		vi.restoreAllMocks()
	})

	describe('candidate refill concurrency normalization and wave planning', () => {
		it('normalizes candidateRefillConcurrency within [1, MAX_CANDIDATE_REFILL_CONCURRENCY_HARD_CAP]', () => {
			expect(DEFAULT_CANDIDATE_REFILL_CONCURRENCY).toBe(2)
			expect(MAX_CANDIDATE_REFILL_CONCURRENCY_HARD_CAP).toBe(10)
			expect(resolveCandidateRefillConcurrency(undefined)).toBe(DEFAULT_CANDIDATE_REFILL_CONCURRENCY)
			expect(resolveCandidateRefillConcurrency(Number.NaN)).toBe(DEFAULT_CANDIDATE_REFILL_CONCURRENCY)
			expect(resolveCandidateRefillConcurrency(Number.POSITIVE_INFINITY)).toBe(DEFAULT_CANDIDATE_REFILL_CONCURRENCY)
			expect(resolveCandidateRefillConcurrency(0)).toBe(1)
			expect(resolveCandidateRefillConcurrency(-5)).toBe(1)
			expect(resolveCandidateRefillConcurrency(3.9)).toBe(3)
			expect(resolveCandidateRefillConcurrency(999)).toBe(MAX_CANDIDATE_REFILL_CONCURRENCY_HARD_CAP)
		})

		it('computes wave sizes conservatively before serverRowCount is known and caps to remaining pages and budget', () => {
			expect(
				computeCandidateRefillWaveSize({
					concurrency: 4,
					remainingBudget: 5,
					serverRowCount: null,
					fetchedServerRows: 0,
					fetchSize: 5
				})
			).toBe(1)
			expect(
				computeCandidateRefillWaveSize({
					concurrency: 4,
					remainingBudget: 5,
					serverRowCount: 0,
					fetchedServerRows: 0,
					fetchSize: 5
				})
			).toBe(1)
			expect(
				computeCandidateRefillWaveSize({
					concurrency: 4,
					remainingBudget: 5,
					serverRowCount: 100,
					fetchedServerRows: 0,
					fetchSize: 0
				})
			).toBe(1)
			expect(
				computeCandidateRefillWaveSize({
					concurrency: 4,
					remainingBudget: 5,
					serverRowCount: 26,
					fetchedServerRows: 10,
					fetchSize: 5
				})
			).toBe(4)
			expect(
				computeCandidateRefillWaveSize({
					concurrency: 4,
					remainingBudget: 2,
					serverRowCount: 100,
					fetchedServerRows: 10,
					fetchSize: 5
				})
			).toBe(2)
			expect(
				computeCandidateRefillWaveSize({
					concurrency: 4,
					remainingBudget: 5,
					serverRowCount: 26,
					fetchedServerRows: 25,
					fetchSize: 5
				})
			).toBe(1)
		})
	})

	describe('sequential equivalence and payload parity', () => {
		it('produces identical rows, ordering, counts, metadata, and request payloads across randomized trigram, negated, and range filters', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const rand = createSeededRandom(0x5eed2026)
			const categories = ['alpha', 'beta', 'gamma', 'delta']
			const plain: ITestRow[] = Array.from({ length: 60 }, (_, idx) => ({
				id: idx + 1,
				name: rand() < 0.25 ? `katlux-item-${idx + 1}` : `kat_atl_tlu_lux_fp_${idx + 1}`,
				amount: Math.floor(rand() * 1000),
				category: categories[Math.floor(rand() * categories.length)]
			}))
			const encrypted = await encryptRows(cipher, plain, ['name', 'amount', 'category'])

			const filters: Array<{ label: string; filter: IDataFilter }> = [
				{
					label: 'trigram contains',
					filter: { operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true }
				},
				{
					label: 'negated encrypted equality',
					filter: { operator: EDataFilterOperator.NotEqual, field: { category: 'alpha' }, active: true }
				},
				{
					label: 'range bucket greater-than',
					filter: { operator: EDataFilterOperator.GreaterThan, field: { amount: 650 }, active: true }
				},
				{
					label: 'compound negated + range',
					filter: {
						operator: EDataFilterOperator.And,
						active: true,
						field: [
							{ operator: EDataFilterOperator.NotEqual, field: { category: 'beta' }, active: true },
							{ operator: EDataFilterOperator.GreaterThanOrEqual, field: { amount: 500 }, active: true }
						]
					}
				}
			]

			const runScenario = async (filter: IDataFilter, concurrency: number) => {
				const payloads: string[] = []
				const provider = new CFlatServerDataProvider<ITestRow>({
					idKey: 'id',
					pageSize: 6,
					maxCandidateRefillPages: 6,
					candidateRefillConcurrency: concurrency,
					encryption: {
						enabled: true,
						key: AES_KEY,
						hmacKey: HMAC_KEY,
						fields: ['name', 'amount', 'category'],
						rangeBuckets: RANGE_BUCKETS
					}
				})
				provider.setFilter(filter)
				provider.cancelPending()
				await provider.setPageDataHandler(async (page, size, activeFilter, sortList, opts) => {
					payloads.push(
						JSON.stringify({
							page,
							size,
							filter: activeFilter,
							sortList,
							sideChannel: Boolean(opts?.sideChannel),
							disableCache: Boolean(opts?.disableCache)
						})
					)
					// Jitter response order inversely so parallel pages resolve out of order.
					const delayMs = Math.floor(rand() * 12) + ((page % 3 === 0) ? 1 : 8)
					await new Promise((r) => setTimeout(r, delayMs))
					const start = (page - 1) * size
					return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
				})

				const page1 = {
					ids: provider.pageData.map((r) => r.id),
					rowCount: provider.rowCount,
					isApprox: provider.isRowCountApproximate,
					meta: { ...provider.rowCountMeta }
				}

				await provider.setCurrentPage(2)
				const page2 = {
					ids: provider.pageData.map((r) => r.id),
					rowCount: provider.rowCount,
					isApprox: provider.isRowCountApproximate,
					meta: { ...provider.rowCountMeta }
				}

				const rangeRows = await provider.resolveRangeRows(0, 12)
				const uniqueSortedPayloads = payloads.slice().sort()
				return {
					page1,
					page2,
					rangeIds: rangeRows.map((r) => r.id),
					uniqueSortedPayloads,
					rowCountAfterRange: provider.rowCount,
					metaAfterRange: { ...provider.rowCountMeta }
				}
			}

			for (const { label, filter } of filters) {
				const baseline = await runScenario(filter, 1)
				for (const concurrency of [2, 3, 5]) {
					const candidate = await runScenario(filter, concurrency)
					expect(candidate.page1, `${label} page1 (c=${concurrency})`).toEqual(baseline.page1)
					expect(candidate.page2, `${label} page2 (c=${concurrency})`).toEqual(baseline.page2)
					expect(candidate.rangeIds, `${label} rangeIds (c=${concurrency})`).toEqual(baseline.rangeIds)
					expect(candidate.rowCountAfterRange, `${label} rowCountAfterRange (c=${concurrency})`).toBe(baseline.rowCountAfterRange)
					expect(candidate.metaAfterRange, `${label} metaAfterRange (c=${concurrency})`).toEqual(baseline.metaAfterRange)
					// Same set of server pages, filters, sorts, and flags sent (no extra/altered payloads on the committed pages)
					for (const expectedPayload of baseline.uniqueSortedPayloads) {
						expect(candidate.uniqueSortedPayloads, `${label} payload ${expectedPayload} (c=${concurrency})`).toContain(expectedPayload)
					}
				}
			}
		})

		it('sends byte-for-byte identical outbound HTTP request bodies for CAPIFlatServerDataProvider across sequential and parallel refills', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const plain: ITestRow[] = Array.from({ length: 24 }, (_, i) => ({
				id: i + 1,
				name: i % 4 === 0 ? `katlux-api-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`,
				amount: (i + 1) * 20,
				category: 'alpha'
			}))
			const encrypted = await encryptRows(cipher, plain, ['name', 'amount', 'category'])

			const captureRequests = async (concurrency: number) => {
				const recorded = new Map<number, { url: string; method: string; body: string }>()
				const provider = new CAPIFlatServerDataProvider<ITestRow>({
					idKey: 'id',
					pageSize: 4,
					maxCandidateRefillPages: 4,
					candidateRefillConcurrency: concurrency,
					queryUrl: '/api/items/search',
					encryption: {
						enabled: true,
						key: AES_KEY,
						hmacKey: HMAC_KEY,
						fields: ['name', 'amount', 'category'],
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
				provider.setFilter({
					operator: EDataFilterOperator.Contains,
					field: { name: 'katlux' },
					active: true
				})
				provider.cancelPending()
				await provider.setAPIUrl('/api/items')
				return {
					recorded,
					ids: provider.pageData.map((r) => r.id),
					meta: { ...provider.rowCountMeta }
				}
			}

			const seq = await captureRequests(1)
			const par = await captureRequests(4)

			expect(par.ids).toEqual(seq.ids)
			expect(par.meta).toEqual(seq.meta)
			expect(Array.from(par.recorded.keys()).sort((a, b) => a - b)).toEqual(
				Array.from(seq.recorded.keys()).sort((a, b) => a - b)
			)
			for (const [page, req] of seq.recorded.entries()) {
				expect(par.recorded.get(page)).toEqual(req)
			}
		})
	})

	describe('concurrency bound, cap, cold-start safety, and round-trip reduction', () => {
		it('keeps cold-start requests at 1 when page 1 satisfies the page size or dataset is small', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const plain: ITestRow[] = Array.from({ length: 10 }, (_, i) => ({
				id: i + 1,
				name: `katlux-full-${i + 1}`,
				amount: 100,
				category: 'alpha'
			}))
			const encrypted = await encryptRows(cipher, plain, ['name'])

			const fetchedPages: number[] = []
			const provider = new CFlatServerDataProvider<ITestRow>({
				idKey: 'id',
				pageSize: 5,
				maxCandidateRefillPages: 5,
				candidateRefillConcurrency: 4,
				encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
			})
			provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
			provider.cancelPending()
			await provider.setPageDataHandler(async (page, size) => {
				fetchedPages.push(page)
				const start = (page - 1) * size
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			})

			expect(fetchedPages).toEqual([1])
			expect(provider.pageData.map((r) => r.id)).toEqual([1, 2, 3, 4, 5])
		})

		it('enforces both candidateRefillConcurrency (including runtime clamp to hard cap) and maxCandidateRefillPages', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const plain: ITestRow[] = Array.from({ length: 100 }, (_, i) => ({
				id: i + 1,
				name: `kat_atl_tlu_lux_fp_${i + 1}`,
				amount: 100,
				category: 'alpha'
			}))
			const encrypted = await encryptRows(cipher, plain, ['name'])

			// Case A: concurrency (5) > maxCandidateRefillPages (3) -> total pages still capped at 3
			const pagesA: number[] = []
			let activeA = 0
			let maxActiveA = 0
			const providerA = new CFlatServerDataProvider<ITestRow>({
				idKey: 'id',
				pageSize: 5,
				maxCandidateRefillPages: 3,
				candidateRefillConcurrency: 5,
				encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
			})
			providerA.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
			providerA.cancelPending()
			await providerA.setPageDataHandler(async (page, size) => {
				pagesA.push(page)
				activeA++
				maxActiveA = Math.max(maxActiveA, activeA)
				await new Promise((r) => setTimeout(r, 15))
				activeA--
				const start = (page - 1) * size
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			})
			expect(pagesA).toEqual([1, 2, 3])
			expect(maxActiveA).toBe(2) // Wave 1: [1], Wave 2: [2, 3]
			expect(providerA.rowCountMeta.refillCapped).toBe(true)
			expect(providerA.rowCountMeta.refillPagesFetched).toBe(3)

			// Case B: runtime mutation above hard cap is clamped to MAX_CANDIDATE_REFILL_CONCURRENCY_HARD_CAP (10)
			let activeB = 0
			let maxActiveB = 0
			const providerB = new CFlatServerDataProvider<ITestRow>({
				idKey: 'id',
				pageSize: 5,
				maxCandidateRefillPages: 20,
				encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
			})
			providerB.candidateRefillConcurrency = 999
			providerB.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
			providerB.cancelPending()
			await providerB.setPageDataHandler(async (page, size) => {
				activeB++
				maxActiveB = Math.max(maxActiveB, activeB)
				await new Promise((r) => setTimeout(r, 15))
				activeB--
				const start = (page - 1) * size
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			})
			expect(maxActiveB).toBeLessThanOrEqual(MAX_CANDIDATE_REFILL_CONCURRENCY_HARD_CAP)
			expect(maxActiveB).toBe(MAX_CANDIDATE_REFILL_CONCURRENCY_HARD_CAP)
		})

		it('completes a multi-page refill in substantially fewer round-trip waves and elapsed time than sequential fetching', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const plain: ITestRow[] = Array.from({ length: 45 }, (_, i) => ({
				id: i + 1,
				name: `kat_atl_tlu_lux_fp_${i + 1}`,
				amount: 100,
				category: 'alpha'
			}))
			const encrypted = await encryptRows(cipher, plain, ['name'])

			const measure = async (concurrency: number) => {
				let inFlight = 0
				let maxInFlight = 0
				let waveCount = 0
				const perPageDelayMs = 25

				const provider = new CFlatServerDataProvider<ITestRow>({
					idKey: 'id',
					pageSize: 5,
					maxCandidateRefillPages: 9,
					candidateRefillConcurrency: concurrency,
					encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
				})
				provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
				provider.cancelPending()

				const startedAt = Date.now()
				await provider.setPageDataHandler(async (page, size) => {
					if (inFlight === 0) waveCount++
					inFlight++
					maxInFlight = Math.max(maxInFlight, inFlight)
					await new Promise((r) => setTimeout(r, perPageDelayMs))
					inFlight--
					const start = (page - 1) * size
					return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
				})
				const elapsedMs = Date.now() - startedAt
				return { waveCount, maxInFlight, elapsedMs, rowCount: provider.rowCount }
			}

			const seq = await measure(1)
			const par = await measure(4)

			expect(seq.waveCount).toBe(9)
			expect(seq.maxInFlight).toBe(1)
			// Wave 1: [1], Wave 2: [2,3,4,5], Wave 3: [6,7,8,9]
			expect(par.waveCount).toBe(3)
			expect(par.maxInFlight).toBe(4)
			expect(par.rowCount).toBe(seq.rowCount)
			expect(par.elapsedMs).toBeLessThan(seq.elapsedMs)
		})

		it('reuses contiguous already-settled surplus pages without re-fetching and evicts them on refresh()', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			// 5 rows per page; page 1 has 2 matches, pages 2-4 have 3 matches each (11 matches total)
			const plain: ITestRow[] = Array.from({ length: 25 }, (_, i) => {
				const pageIdx = Math.floor(i / 5)
				const offset = i % 5
				const isMatch = pageIdx === 0 ? offset < 2 : pageIdx < 4 ? offset < 3 : false
				return {
					id: i + 1,
					name: isMatch ? `katlux-buf-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`,
					amount: 100,
					category: 'alpha'
				}
			})
			const encrypted = await encryptRows(cipher, plain, ['name'])

			const fetchedPages: number[] = []
			const provider = new CFlatServerDataProvider<ITestRow>({
				idKey: 'id',
				pageSize: 5,
				maxCandidateRefillPages: 4,
				candidateRefillConcurrency: 3,
				encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
			})
			provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
			provider.cancelPending()
			await provider.setPageDataHandler(async (page, size) => {
				fetchedPages.push(page)
				const start = (page - 1) * size
				// Page 2 is slower so pages 3 and 4 have already resolved when page 2 reaches targetCount = 5
				if (page === 2) {
					await new Promise((r) => setTimeout(r, 20))
				}
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			})

			// Cold start fetches [1], then parallel wave [2, 3, 4]; page 2 already fills page 1 (2 + 3 = 5)
			expect(fetchedPages).toEqual([1, 2, 3, 4])
			expect(provider.pageData.map((r) => r.id)).toEqual([1, 2, 6, 7, 8])
			expect(provider.rowCountMeta.verifiedCount).toBe(5)
			expect(provider.rowCountMeta.refillPagesFetched).toBe(2)

			// Navigating to page 2 consumes already-settled buffered pages 3 and 4 with zero extra network calls
			fetchedPages.length = 0
			await provider.setCurrentPage(2)
			expect(fetchedPages).toEqual([])
			expect(provider.pageData.map((r) => r.id)).toEqual([11, 12, 13, 16, 17])

			// Hard refresh clears both stream and any buffered pages and re-fetches from page 1
			fetchedPages.length = 0
			await provider.refresh(true)
			expect(fetchedPages).toEqual([1, 2, 3, 4])
		})
	})

	describe('abort, refresh, error atomicity, and SSR hydration', () => {
		it('aborts pending sibling pages when targetCount is met by an earlier page in the wave', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const plain: ITestRow[] = Array.from({ length: 20 }, (_, i) => ({
				id: i + 1,
				name: `katlux-hit-${i + 1}`,
				amount: 100,
				category: 'alpha'
			}))
			const encrypted = await encryptRows(cipher, plain, ['name'])

			// Force page 1 to return only 2 matches while pages 2 and 3 have 5 matches each
			const page3Deferred = createDeferred<{ rows: ITestRow[]; rowCount: number }>()
			let page3Aborted = false

			const provider = new CFlatServerDataProvider<ITestRow>({
				idKey: 'id',
				pageSize: 5,
				maxCandidateRefillPages: 3,
				candidateRefillConcurrency: 2,
				encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
			})
			provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
			provider.cancelPending()

			const fpRows = await encryptRows(
				cipher,
				Array.from({ length: 3 }, (_, i) => ({ id: 100 + i, name: `kat_atl_tlu_lux_${i}`, amount: 1, category: 'z' })),
				['name']
			)

			await provider.setPageDataHandler(async (page, size, _f, _s, opts) => {
				if (page === 1) {
					return { rows: [...encrypted.slice(0, 2), ...fpRows], rowCount: 20 }
				}
				if (page === 2) {
					return { rows: encrypted.slice(5, 10), rowCount: 20 }
				}
				opts?.signal?.addEventListener('abort', () => {
					page3Aborted = true
				})
				return await page3Deferred.promise
			})

			expect(page3Aborted).toBe(true)
			expect(provider.pageData.map((r) => r.id)).toEqual([1, 2, 6, 7, 8])
			// Resolve deferred cleanly after test completes so no open handle remains
			page3Deferred.resolve({ rows: encrypted.slice(10, 15), rowCount: 20 })
		})

		it('does not partially apply a wave when a sibling page fails, and recovers cleanly on retry', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const plain: ITestRow[] = Array.from({ length: 20 }, (_, i) => ({
				id: i + 1,
				name: i % 5 === 0 ? `katlux-err-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`,
				amount: 100,
				category: 'alpha'
			}))
			const encrypted = await encryptRows(cipher, plain, ['name'])

			let failPage3 = true
			const provider = new CFlatServerDataProvider<ITestRow>({
				idKey: 'id',
				pageSize: 5,
				maxCandidateRefillPages: 3,
				candidateRefillConcurrency: 2,
				encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
			})
			provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
			provider.cancelPending()

			await provider.setPageDataHandler(async (page, size) => {
				if (page === 3 && failPage3) {
					throw new Error('transient page 3 failure')
				}
				const start = (page - 1) * size
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			})

			expect(provider.error).toBeInstanceOf(Error)
			expect((provider.error as Error).message).toBe('transient page 3 failure')
			expect(provider.pageData).toEqual([])

			// Wave [2, 3] was rolled back atomically: retrying starts from page 2 (not 3) with a fresh 3-page budget
			failPage3 = false
			const retriedPages: number[] = []
			const origHandler = provider.pageDataHandler
			provider.pageDataHandler = async (page, size, f, s, opts) => {
				retriedPages.push(page)
				return await origHandler(page, size, f, s, opts)
			}
			await provider.setCurrentPage(1)
			expect(retriedPages).toEqual([2, 3, 4])
			expect(provider.error).toBeNull()
			expect(provider.pageData.map((r) => r.id)).toEqual([1, 6, 11, 16])
			expect(provider.rowCount).toBe(4)
		})

		it('handles a rejected surplus sibling page silently without unhandled rejection when targetCount is met', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const plain: ITestRow[] = Array.from({ length: 20 }, (_, i) => ({
				id: i + 1,
				name: i >= 5 && i < 10 ? `katlux-ok-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`,
				amount: 100,
				category: 'alpha'
			}))
			const encrypted = await encryptRows(cipher, plain, ['name'])

			const provider = new CFlatServerDataProvider<ITestRow>({
				idKey: 'id',
				pageSize: 5,
				maxCandidateRefillPages: 3,
				candidateRefillConcurrency: 2,
				encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
			})
			provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
			provider.cancelPending()

			await provider.setPageDataHandler(async (page, size) => {
				if (page === 3) {
					throw new Error('surplus page 3 boom')
				}
				if (page === 2) {
					await new Promise((r) => setTimeout(r, 15))
				}
				const start = (page - 1) * size
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			})

			expect(provider.error).toBeNull()
			expect(provider.pageData.map((r) => r.id)).toEqual([6, 7, 8, 9, 10])
			expect(provider.rowCountMeta.verifiedCount).toBe(5)
			expect(provider.rowCountMeta.refillPagesFetched).toBe(2)
		})

		it('does not commit partial state when AbortSignal fires or refresh() runs mid-wave', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const plain: ITestRow[] = Array.from({ length: 20 }, (_, i) => ({
				id: i + 1,
				name: i % 5 === 0 ? `katlux-ab-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`,
				amount: 100,
				category: 'alpha'
			}))
			const encrypted = await encryptRows(cipher, plain, ['name'])

			const page2Deferred = createDeferred<{ rows: ITestRow[]; rowCount: number }>()
			const page3Deferred = createDeferred<{ rows: ITestRow[]; rowCount: number }>()
			const waveStarted = createDeferred<boolean>()
			let startedWavePages = 0
			let abortedSignals = 0

			const provider = new CFlatServerDataProvider<ITestRow>({
				idKey: 'id',
				pageSize: 5,
				maxCandidateRefillPages: 3,
				candidateRefillConcurrency: 2,
				encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
			})
			provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
			provider.cancelPending()

			const externalAbort = new AbortController()
			provider.pageDataHandler = async (page, size, _f, _s, opts) => {
				if (page === 1) {
					return { rows: encrypted.slice(0, size), rowCount: encrypted.length }
				}
				if (page === 2) {
					opts?.signal?.addEventListener('abort', () => abortedSignals++)
					if (++startedWavePages === 2) waveStarted.resolve(true)
					return await page2Deferred.promise
				}
				if (page === 3) {
					opts?.signal?.addEventListener('abort', () => abortedSignals++)
					if (++startedWavePages === 2) waveStarted.resolve(true)
					return await page3Deferred.promise
				}
				const start = (page - 1) * size
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			}

			const loadPromise = provider.loadPageData({ signal: externalAbort.signal })
			await waveStarted.promise
			externalAbort.abort()
			page2Deferred.resolve({ rows: encrypted.slice(5, 10), rowCount: encrypted.length })
			page3Deferred.resolve({ rows: encrypted.slice(10, 15), rowCount: encrypted.length })
			await loadPromise

			expect(abortedSignals).toBe(2)
			expect(provider.pageData).toEqual([])

			// Now verify refresh() mid-wave prevents the stale wave from polluting refreshed data
			const stalePage2 = createDeferred<{ rows: ITestRow[]; rowCount: number }>()
			const stalePage3 = createDeferred<{ rows: ITestRow[]; rowCount: number }>()
			const staleWaveStarted = createDeferred<boolean>()
			let staleStarted = 0
			let phase: 'stale' | 'fresh' = 'stale'
			provider.pageDataHandler = async (page, size) => {
				const start = (page - 1) * size
				if (phase === 'stale') {
					if (page === 2) {
						if (++staleStarted === 2) staleWaveStarted.resolve(true)
						return await stalePage2.promise
					}
					if (page === 3) {
						if (++staleStarted === 2) staleWaveStarted.resolve(true)
						return await stalePage3.promise
					}
					return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
				}
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			}

			const staleLoad = provider.loadPageData()
			await staleWaveStarted.promise
			phase = 'fresh'
			const refreshPromise = provider.refresh(true)
			stalePage2.resolve({ rows: encrypted.slice(15, 20), rowCount: encrypted.length })
			stalePage3.resolve({ rows: encrypted.slice(15, 20), rowCount: encrypted.length })
			await Promise.all([staleLoad, refreshPromise])

			expect(provider.pageData.map((r) => r.id)).toEqual([1, 6, 11])
		})

		it('captures synchronous throws from pageDataHandler without leaking unhandled rejections', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const plain: ITestRow[] = Array.from({ length: 20 }, (_, i) => ({
				id: i + 1,
				name: `kat_atl_tlu_lux_${i + 1}`,
				amount: 100,
				category: 'alpha'
			}))
			const encrypted = await encryptRows(cipher, plain, ['name'])

			const provider = new CFlatServerDataProvider<ITestRow>({
				idKey: 'id',
				pageSize: 5,
				maxCandidateRefillPages: 3,
				candidateRefillConcurrency: 2,
				encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
			})
			provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
			provider.cancelPending()
			await provider.setPageDataHandler((page, size) => {
				if (page === 3) {
					throw new Error('sync page 3 error')
				}
				const start = (page - 1) * size
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			})

			expect(provider.error).toBeInstanceOf(Error)
			expect((provider.error as Error).message).toBe('sync page 3 error')
			expect(provider.pageData).toEqual([])
		})

		it('fetches follow-up SSR candidate refill pages concurrently in one wave', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const plain: ITestRow[] = Array.from({ length: 50 }, (_, i) => ({
				id: i + 1,
				name: i % 5 === 0 ? `katlux-ssr-${i + 1}` : `kat_atl_tlu_lux_ssr_${i + 1}`,
				amount: 100,
				category: 'alpha'
			}))
			const encrypted = await encryptRows(cipher, plain, ['name'])

			const previousAdapter = hydration.getHydrationAdapter()
			try {
				hydration.setHydrationAdapter({
					getSSRData: () => ({ rows: encrypted.slice(0, 5), rowCount: encrypted.length }) as never,
					fetchWithSSR: async (_key, fetcher) => await fetcher(),
					clearSSRData: () => {}
				})

				let inFlight = 0
				let maxInFlight = 0
				const fetched: number[] = []

				const provider = new CFlatServerDataProvider<ITestRow>({
					idKey: 'id',
					pageSize: 5,
					SSR: true,
					maxCandidateRefillPages: 4,
					candidateRefillConcurrency: 3,
					encryption: { enabled: true, key: AES_KEY, fields: ['name'], decryptOnSSR: true }
				})
				provider.setContextKey('ssr-parallel-refill')
				provider.filter = {
					operator: EDataFilterOperator.Contains,
					field: { name: 'katlux' },
					active: true
				}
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
				expect(fetched).toEqual([2, 3, 4])
				expect(maxInFlight).toBe(3)
				expect(provider.pageData.map((r) => r.id)).toEqual([1, 6, 11, 16])
				expect(provider.rowCount).toBe(34)
				expect(provider.isRowCountApproximate).toBe(true)
				expect(provider.rowCountMeta).toEqual({
					accuracy: 'approximate',
					verifiedCount: 4,
					upperBound: 34,
					hasMore: true,
					refillCapped: true,
					refillPagesFetched: 4
				})
			} finally {
				hydration.setHydrationAdapter(previousAdapter)
			}
		})
	})

	describe('resolveRangeRows abort forwarding', () => {
		it('forwards AbortSignal to candidate refill waves and returns [] when aborted', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const plain: ITestRow[] = Array.from({ length: 30 }, (_, i) => ({
				id: i + 1,
				name: i % 5 === 0 ? `katlux-rng-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`,
				amount: 100,
				category: 'alpha'
			}))
			const encrypted = await encryptRows(cipher, plain, ['name'])

			const controller = new AbortController()
			let aborted = false
			const waveStarted = createDeferred<boolean>()
			const deferred = createDeferred<{ rows: ITestRow[]; rowCount: number }>()

			const provider = new CFlatServerDataProvider<ITestRow>({
				idKey: 'id',
				pageSize: 5,
				maxCandidateRefillPages: 3,
				candidateRefillConcurrency: 2,
				filter: { operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true },
				encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
			})
			provider.pageDataHandler = async (page, size, _f, _s, opts) => {
				if (page === 1) {
					return { rows: encrypted.slice(0, size), rowCount: encrypted.length }
				}
				opts?.signal?.addEventListener('abort', () => {
					aborted = true
				})
				waveStarted.resolve(true)
				return await deferred.promise
			}

			const rangePromise = provider.resolveRangeRows(0, 5, { signal: controller.signal })
			await waveStarted.promise
			controller.abort()
			deferred.resolve({ rows: encrypted.slice(5, 10), rowCount: encrypted.length })
			const rows = await rangePromise

			expect(aborted).toBe(true)
			expect(rows).toEqual([])
		})

		it('does not leak sort mutations across parallel refill requests', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const plain: ITestRow[] = Array.from({ length: 20 }, (_, i) => ({
				id: i + 1,
				name: i % 5 === 0 ? `katlux-srt-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`,
				amount: (i + 1) * 50,
				category: 'alpha'
			}))
			const encrypted = await encryptRows(cipher, plain, ['name', 'amount'])
			const sortList: IDataSort[] = [{ field: 'amount', direction: 'asc' }]
			const seenSorts: string[] = []

			const provider = new CFlatServerDataProvider<ITestRow>({
				idKey: 'id',
				pageSize: 5,
				sortList,
				maxCandidateRefillPages: 3,
				candidateRefillConcurrency: 2,
				encryption: { enabled: true, key: AES_KEY, fields: ['name', 'amount'], rangeBuckets: RANGE_BUCKETS }
			})
			provider.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
			provider.cancelPending()
			await provider.setPageDataHandler(async (page, size, _f, s) => {
				seenSorts.push(JSON.stringify(s))
				const start = (page - 1) * size
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			})

			expect(seenSorts).toEqual([
				JSON.stringify(sortList),
				JSON.stringify(sortList),
				JSON.stringify(sortList)
			])
		})
	})
})
