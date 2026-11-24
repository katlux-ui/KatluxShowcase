import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest'
import { CAPIFlatServerDataProvider } from '../../services/DataProvider/CAPIFlatServerDataProvider'
import { CFlatServerDataProvider } from '../../services/DataProvider/CFlatServerDataProvider'
import { CAPITreeServerDataProvider } from '../../services/DataProvider/CAPITreeServerDataProvider'
import { CTreeServerDataProvider } from '../../services/DataProvider/CTreeServerDataProvider'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CKeyManager } from '../../services/EncryptionProvider/CKeyManager'
import { extractTrigrams } from '../../services/EncryptionProvider/CSearchIndex'
import {
	shouldPostVerifyServerFilter,
	verifyServerCandidateRows
} from '../../services/DataProvider/candidateVerification'
import { EDataFilterOperator, type IDataFilter } from '../../services/types'

async function encryptRow(
	cipher: CWebCryptoEncryptionProvider,
	row: Record<string, any>,
	fields: string[]
): Promise<Record<string, any>> {
	const out: Record<string, any> = { ...row }
	for (const f of fields) {
		if (row[f] !== undefined) {
			out[f] = await cipher.encryptField(row[f], { recordId: row.id, fieldName: f })
		}
	}
	return out
}

async function computeTrigramSet(
	value: string,
	hmacKey: CryptoKey,
	field: string,
	normOpts?: { locale?: string; asciiFold?: boolean }
): Promise<Set<string>> {
	const trigrams = extractTrigrams(value, normOpts)
	const tokens = new Set<string>()
	for (const tri of trigrams) {
		const tok = await CKeyManager.computeBlindIndex(tri, hmacKey, {
			...normOpts,
			field,
			type: 'tri'
		})
		if (tok) tokens.add(tok)
	}
	return tokens
}

function serverMatchesTrigramFilter(rowTokens: Set<string>, queryTokens: string[]): boolean {
	return queryTokens.every(tok => rowTokens.has(tok))
}

describe('BUG-082: Server Data Providers Post-Decryption Verification for Trigram & Candidate Filters', () => {
	const AES_KEY = 'bug082-aes-encryption-key-material-32'
	const HMAC_KEY = 'bug082-hmac-blind-index-key-material!'

	beforeEach(() => {
		vi.restoreAllMocks()
	})

	afterEach(() => {
		vi.unstubAllGlobals()
	})

	describe('1. CAPIFlatServerDataProvider Trigram Post-Decryption Pruning & Telemetry', () => {
		it('prunes trigram false-positive candidates after decryption and logs debug telemetry', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const hmacKey = await CKeyManager.deriveBlindIndexHmacKey(HMAC_KEY)

			// Notice: "kat_atl_tlu_lux" contains trigrams "kat", "atl", "tlu", "lux"
			// so server-side trigram matching returns it as a false positive for "katlux"!
			const plainRecords = [
				{ id: 1, name: 'katlux-toolkit', role: 'Core' },
				{ id: 2, name: 'kat_atl_tlu_lux', role: 'Noise-A' },
				{ id: 3, name: 'my-katlux-app', role: 'App' },
				{ id: 4, name: 'xkat_atlx_tlu_luxy', role: 'Noise-B' },
				{ id: 5, name: 'unrelated-row', role: 'Other' }
			]

			const encryptedDb = await Promise.all(
				plainRecords.map(async rec => ({
					encryptedRow: await encryptRow(cipher, rec, ['name']),
					trigrams: await computeTrigramSet(rec.name, hmacKey, 'name')
				}))
			)

			const capturedFilters: any[] = []
			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				const query = opts?.query ?? {}
				capturedFilters.push(query.filter)
				const pageNumber = Number(query.pageNumber ?? 1)
				const pageSize = Number(query.pageSize ?? 10)

				let matching = encryptedDb
				const sentTrigrams: string[] | undefined = query.filter?.field?.name_trigrams
				if (Array.isArray(sentTrigrams)) {
					matching = encryptedDb.filter(entry =>
						serverMatchesTrigramFilter(entry.trigrams, sentTrigrams)
					)
				}
				const start = (pageNumber - 1) * pageSize
				return {
					rows: matching.slice(start, start + pageSize).map(e => e.encryptedRow),
					rowCount: matching.length
				}
			})
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			const debugSpy = vi.spyOn(console, 'debug').mockImplementation(() => {})

			const provider = new CAPIFlatServerDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: AES_KEY,
					hmacKey: HMAC_KEY,
					searchIndex: true,
					fields: ['name']
				}
			})

			await provider.setAPIUrl('/api/projects')
			await provider.setFilter({
				operator: EDataFilterOperator.Contains,
				field: { name: 'katlux' },
				active: true
			}, true)

			// Outbound query used trigram tokens, never plaintext "katlux"
			const lastFilter = capturedFilters[capturedFilters.length - 1]
			expect(JSON.stringify(lastFilter)).not.toContain('katlux')
			expect(lastFilter.field).toHaveProperty('name_trigrams')

			// Server matched 4 candidates (ids 1, 2, 3, 4); client pruned ids 2 and 4
			expect(provider.pageData.map((r: any) => r.id)).toEqual([1, 3])
			expect(provider.pageData.map((r: any) => r.name)).toEqual(['katlux-toolkit', 'my-katlux-app'])
			expect(provider.rowCount).toBe(2)
			expect(provider.hasMore).toBe(false)

			// Telemetry debug log emitted for the 2 discarded false positives
			expect(debugSpy).toHaveBeenCalledWith(
				expect.stringContaining('pruned 2 false-positive candidate(s) out of 4 server row(s)')
			)
		})

		it('invalidates verified stream on delete() / refresh() and reflects updated matches', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const hmacKey = await CKeyManager.deriveBlindIndexHmacKey(HMAC_KEY)

			let plainRecords = [
				{ id: 1, name: 'katlux-alpha' },
				{ id: 2, name: 'kat_atl_tlu_lux' },
				{ id: 3, name: 'katlux-beta' }
			]

			const buildDb = async () => Promise.all(
				plainRecords.map(async rec => ({
					encryptedRow: await encryptRow(cipher, rec, ['name']),
					trigrams: await computeTrigramSet(rec.name, hmacKey, 'name')
				}))
			)

			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				if (opts?.method === 'DELETE') {
					const deletedIds = new Set(opts.body?.id ?? [])
					plainRecords = plainRecords.filter(r => !deletedIds.has(r.id))
					return { ok: true }
				}
				const db = await buildDb()
				const sentTrigrams: string[] | undefined = opts?.query?.filter?.field?.name_trigrams
				const matching = Array.isArray(sentTrigrams)
					? db.filter(e => serverMatchesTrigramFilter(e.trigrams, sentTrigrams))
					: db
				return {
					rows: matching.map(e => e.encryptedRow),
					rowCount: matching.length
				}
			})
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			const provider = new CAPIFlatServerDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: AES_KEY,
					hmacKey: HMAC_KEY,
					searchIndex: true,
					fields: ['name']
				}
			})

			await provider.setAPIUrl('/api/projects')
			await provider.setFilter({
				operator: EDataFilterOperator.Contains,
				field: { name: 'katlux' },
				active: true
			}, true)

			expect(provider.pageData.map((r: any) => r.id)).toEqual([1, 3])
			expect(provider.rowCount).toBe(2)

			await provider.delete([{ id: 1, name: 'katlux-alpha' }])
			expect(provider.pageData.map((r: any) => r.id)).toEqual([3])
			expect(provider.rowCount).toBe(1)
		})
	})

	describe('2. CFlatServerDataProvider Pagination Refill, loadMore, fetchAll & Virtual Scroll', () => {
		it('refills under-filled pages across multiple server pages and updates rowCount accurately', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)

			// 15 server candidates across 3 pages of 5:
			// Page 1: 2 true, 3 FP | Page 2: 2 true, 3 FP | Page 3: 3 true, 2 FP => 7 true total
			const candidates = [
				{ id: 1, name: 'katlux-1' },
				{ id: 2, name: 'kat_atl_tlu_lux_2' },
				{ id: 3, name: 'kat_atl_tlu_lux_3' },
				{ id: 4, name: 'katlux-4' },
				{ id: 5, name: 'kat_atl_tlu_lux_5' },

				{ id: 6, name: 'kat_atl_tlu_lux_6' },
				{ id: 7, name: 'katlux-7' },
				{ id: 8, name: 'kat_atl_tlu_lux_8' },
				{ id: 9, name: 'kat_atl_tlu_lux_9' },
				{ id: 10, name: 'katlux-10' },

				{ id: 11, name: 'katlux-11' },
				{ id: 12, name: 'kat_atl_tlu_lux_12' },
				{ id: 13, name: 'katlux-13' },
				{ id: 14, name: 'kat_atl_tlu_lux_14' },
				{ id: 15, name: 'katlux-15' }
			]
			const encrypted = await Promise.all(candidates.map(r => encryptRow(cipher, r, ['name'])))
			const fetchedPages: number[] = []

			const provider = new CFlatServerDataProvider({
				idKey: 'id',
				pageSize: 5,
				encryption: {
					enabled: true,
					key: AES_KEY,
					fields: ['name']
				}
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

			// Page 1 must be filled to full pageSize = 5 (pulled from server pages 1, 2, 3)
			expect(fetchedPages).toEqual([1, 2, 3])
			expect(provider.pageData.map((r: any) => r.id)).toEqual([1, 4, 7, 10, 11])
			expect(provider.rowCount).toBe(7)
			expect(provider.hasMore).toBe(true)

			// Navigating to Page 2 serves remaining 2 verified rows without re-fetching pages 1..3
			const callsBeforePage2 = fetchedPages.length
			await provider.setCurrentPage(2)
			expect(fetchedPages.length).toBe(callsBeforePage2)
			expect(provider.pageData.map((r: any) => r.id)).toEqual([13, 15])
			expect(provider.rowCount).toBe(7)
			expect(provider.hasMore).toBe(false)

			// Navigating back to Page 1 also reuses the verified stream
			await provider.setCurrentPage(1)
			expect(fetchedPages.length).toBe(callsBeforePage2)
			expect(provider.pageData.map((r: any) => r.id)).toEqual([1, 4, 7, 10, 11])

			// Calling refresh() invalidates the stream and re-fetches from page 1
			fetchedPages.length = 0
			await provider.refresh()
			expect(fetchedPages).toEqual([1, 2, 3])
			expect(provider.pageData.map((r: any) => r.id)).toEqual([1, 4, 7, 10, 11])
		})

		it('handles loadMore(), fetchAll(), and virtual scroll resolveRangeRows() with contiguous verified windows', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)

			// 12 server candidates, every odd id is true match, every even id is trigram FP -> 6 true matches
			const candidates = Array.from({ length: 12 }, (_, i) => ({
				id: i + 1,
				name: (i + 1) % 2 === 1 ? `katlux-item-${i + 1}` : `kat_atl_tlu_lux_${i + 1}`
			}))
			const encrypted = await Promise.all(candidates.map(r => encryptRow(cipher, r, ['name'])))

			const provider = new CFlatServerDataProvider({
				idKey: 'id',
				pageSize: 3,
				encryption: {
					enabled: true,
					key: AES_KEY,
					fields: ['name']
				}
			})

			provider.setFilter({
				operator: EDataFilterOperator.Contains,
				field: { name: 'katlux' },
				active: true
			})

			await provider.setPageDataHandler(async (page, size) => {
				if (size === 0) return { rows: encrypted, rowCount: encrypted.length }
				const start = (page - 1) * size
				return {
					rows: encrypted.slice(start, start + size),
					rowCount: encrypted.length
				}
			})

			// Page 1 (size 3): verified ids [1, 3, 5]
			expect(provider.pageData.map((r: any) => r.id)).toEqual([1, 3, 5])
			expect(provider.hasMore).toBe(true)

			// Virtual scroll window [3, 6) returns contiguous verified rows [7, 9, 11] with zero empty slots
			const window2 = await provider.resolveRangeRows(3, 6)
			expect(window2.map((r: any) => r.id)).toEqual([7, 9, 11])
			expect(provider.rowCount).toBe(6)

			// loadMore() appends contiguous verified page [7, 9, 11]
			await provider.loadMore()
			expect(provider.pageData.map((r: any) => r.id)).toEqual([1, 3, 5, 7, 9, 11])
			expect(provider.hasMore).toBe(false)

			// fetchAll() also prunes all false positives
			const allVerified = await provider.fetchAll()
			expect(allVerified.map((r: any) => r.id)).toEqual([1, 3, 5, 7, 9, 11])
		})
	})

	describe('3. CAPITreeServerDataProvider & CTreeServerDataProvider Post-Decryption Tree Pruning', () => {
		it('preserves matching descendants and ancestors while pruning false positives and dangling ancestors in CAPITreeServerDataProvider', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const hmacKey = await CKeyManager.deriveBlindIndexHmacKey(HMAC_KEY)

			const plainNodes = [
				{ id: 1, parentId: null, name: 'Workspace Alpha' },          // ancestor of true match id 2
				{ id: 2, parentId: 1, name: 'katlux-core' },                 // TRUE match
				{ id: 3, parentId: null, name: 'Workspace Beta' },           // ancestor of FP id 4 -> must be pruned!
				{ id: 4, parentId: 3, name: 'kat_atl_tlu_lux' },             // FALSE positive
				{ id: 5, parentId: null, name: 'katlux-docs' },              // TRUE match root
				{ id: 6, parentId: null, name: 'kat_atl_tlu_lux_root' }      // FALSE positive root
			]

			const encryptedNodes = await Promise.all(
				plainNodes.map(async node => ({
					row: await encryptRow(cipher, node, ['name']),
					trigrams: await computeTrigramSet(node.name, hmacKey, 'name')
				}))
			)

			const capturedQueries: any[] = []
			const mockFetch = vi.fn().mockImplementation(async (_url: string, opts: any) => {
				capturedQueries.push(opts?.query)
				const sentTrigrams: string[] | undefined = opts?.query?.filter?.field?.name_trigrams
				if (!Array.isArray(sentTrigrams)) {
					return { rows: encryptedNodes.map(e => e.row), rowCount: encryptedNodes.length }
				}
				// Simulate server returning trigram candidates + their parent ancestors (ids 1, 2, 3, 4, 5, 6)
				const matchingIds = new Set(
					encryptedNodes
						.filter(e => serverMatchesTrigramFilter(e.trigrams, sentTrigrams))
						.map(e => e.row.id)
				)
				const visible = encryptedNodes.filter(e => {
					if (matchingIds.has(e.row.id)) return true
					// Include parent folders whose children matched trigram candidate search
					return encryptedNodes.some(c => c.row.parentId === e.row.id && matchingIds.has(c.row.id))
				})
				return {
					rows: visible.map(e => e.row),
					rowCount: visible.length
				}
			})
			vi.stubGlobal('$fetch', mockFetch)
			;(globalThis as any).$fetch = mockFetch

			const treeProvider = new CAPITreeServerDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: AES_KEY,
					hmacKey: HMAC_KEY,
					searchIndex: true,
					fields: ['name']
				}
			})

			await treeProvider.setAPIUrl('/api/tree')
			await treeProvider.setFilter({
				operator: EDataFilterOperator.Contains,
				field: { name: 'katlux' },
				active: true
			}, true)

			// Outbound filter was rewritten to trigram tokens
			const lastSent = capturedQueries[capturedQueries.length - 1]
			expect(JSON.stringify(lastSent?.filter)).not.toContain('katlux')
			expect(lastSent?.filter?.field).toHaveProperty('name_trigrams')

			// Kept: Workspace Alpha (1) -> katlux-core (2), and katlux-docs (5).
			// Pruned: Workspace Beta (3), kat_atl_tlu_lux (4), kat_atl_tlu_lux_root (6).
			expect(treeProvider.pageData.map((r: any) => r.id)).toEqual([1, 2, 5])
			expect(treeProvider.rowCount).toBe(3)
		})

		it('supports paginated tree refill, paginateBy="root", loadMore(), and resolveRangeRows() in CTreeServerDataProvider', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)

			const plainNodes = [
				{ id: 1, parentId: null, name: 'Folder 1' },
				{ id: 2, parentId: 1, name: 'kat_atl_tlu_lux_fp1' }, // FP subtree 1
				{ id: 3, parentId: null, name: 'Folder 2' },
				{ id: 4, parentId: 3, name: 'katlux-match-1' },      // True subtree 1 (2 nodes)
				{ id: 5, parentId: null, name: 'kat_atl_tlu_lux_fp2' }, // FP root
				{ id: 6, parentId: null, name: 'katlux-match-2' }       // True root 2 (1 node)
			]
			const encrypted = await Promise.all(plainNodes.map(n => encryptRow(cipher, n, ['name'])))

			// A. paginateBy: 'all', pageSize: 2
			const treeAll = new CTreeServerDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 2,
				paginateBy: 'all',
				encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
			})
			treeAll.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
			await treeAll.setPageDataHandler(async (page, size) => {
				const start = (page - 1) * size
				return { rows: encrypted.slice(start, start + size), rowCount: encrypted.length }
			})

			// Page 1 gets [3 (Folder 2), 4 (katlux-match-1)] after pruning [1, 2]
			expect(treeAll.pageData.map((r: any) => r.id)).toEqual([3, 4])
			expect(treeAll.hasMore).toBe(true)

			// loadMore() fetches remaining page and includes [6 (katlux-match-2)]
			await treeAll.loadMore()
			expect(treeAll.pageData.map((r: any) => r.id)).toEqual([3, 4, 6])
			expect(treeAll.rowCount).toBe(3)
			expect(treeAll.hasMore).toBe(false)

			// Virtual scroll range [1, 3) returns [4, 6]
			const rangeRows = await treeAll.resolveRangeRows(1, 3)
			expect(rangeRows.map((r: any) => r.id)).toEqual([4, 6])

			// B. paginateBy: 'root', pageSize: 1
			const treeRoot = new CTreeServerDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 1,
				paginateBy: 'root',
				encryption: { enabled: true, key: AES_KEY, fields: ['name'] }
			})
			treeRoot.setFilter({ operator: EDataFilterOperator.Contains, field: { name: 'katlux' }, active: true })
			// Group encrypted nodes by root for server paginateBy='root' simulation
			const rootGroups = [
				[encrypted[0], encrypted[1]], // Root 1 + child (all FP)
				[encrypted[2], encrypted[3]], // Root 3 + child (True!)
				[encrypted[4]],               // Root 5 (FP)
				[encrypted[5]]                // Root 6 (True!)
			]
			await treeRoot.setPageDataHandler(async (page, size) => {
				const start = (page - 1) * size
				const slice = rootGroups.slice(start, start + size).flat()
				return { rows: slice, rowCount: rootGroups.length }
			})

			// Page 1 (1 root) refills past FP root 1 and serves Root 3 + Child 4
			expect(treeRoot.pageData.map((r: any) => r.id)).toEqual([3, 4])
			expect(treeRoot.hasMore).toBe(true)

			await treeRoot.setCurrentPage(2)
			expect(treeRoot.pageData.map((r: any) => r.id)).toEqual([6])
			expect(treeRoot.rowCount).toBe(2)
			expect(treeRoot.hasMore).toBe(false)
		})
	})

	describe('4. Boundary & Dual-Case Verification Rules', () => {
		it('handles compound filters, direct field descriptors, asciiFold normalization, short queries, and range buckets', async () => {
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)

			const rows = await Promise.all([
				encryptRow(cipher, { id: 1, name: 'Ahmet ÇELİK', role: 'Admin', salary: 85000 }, ['name', 'salary']),
				encryptRow(cipher, { id: 2, name: 'cel_eli_lik', role: 'Admin', salary: 90000 }, ['name', 'salary']),
				encryptRow(cipher, { id: 3, name: 'Ahmet CELIK', role: 'Guest', salary: 76000 }, ['name', 'salary'])
			])

			const encryptionOpts: any = {
				enabled: true,
				key: AES_KEY,
				fields: ['name', 'salary'],
				asciiFold: true,
				locale: 'tr',
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000 }
				}
			}

			// 1. Compound AND filter: name Contains 'celik' (asciiFold) AND salary >= 82000 (rangeBucket)
			const compoundFilter: IDataFilter = {
				operator: EDataFilterOperator.And,
				active: true,
				field: [
					{ field: 'name', operator: 'contains', value: 'celik', active: true } as any,
					{ operator: EDataFilterOperator.GreaterThanOrEqual, field: { salary: 82000 }, active: true }
				]
			}
			expect(shouldPostVerifyServerFilter(compoundFilter, encryptionOpts)).toBe(true)

			const provider = new CFlatServerDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: encryptionOpts
			})
			provider.setFilter(compoundFilter)
			await provider.setPageDataHandler(async () => ({ rows, rowCount: rows.length }))

			// Only row 1 ('Ahmet ÇELİK' with salary 85000 >= 82000) passes both predicates;
			// row 2 fails name ('cel_eli_lik'), row 3 fails salary (76000 < 82000).
			expect(provider.pageData.map((r: any) => r.id)).toEqual([1])
			expect(provider.rowCount).toBe(1)

			// 2. Short query (< 3 chars) triggers post-verification; exact Equal (>= 3 chars) on non-bucketed field does not
			expect(shouldPostVerifyServerFilter(
				{ operator: EDataFilterOperator.Equal, field: { name: 'al' }, active: true },
				encryptionOpts
			)).toBe(true)
			expect(shouldPostVerifyServerFilter(
				{ operator: EDataFilterOperator.Equal, field: { name: 'Ahmet' }, active: true },
				encryptionOpts
			)).toBe(false)

			// 3. Dual negative: unencrypted field filter does not trigger candidate post-verification
			expect(shouldPostVerifyServerFilter(
				{ operator: EDataFilterOperator.Contains, field: { role: 'Adm' }, active: true },
				encryptionOpts
			)).toBe(false)

			// 4. Direct helper sanity check when encryption is disabled
			expect(shouldPostVerifyServerFilter(compoundFilter, { enabled: false })).toBe(false)
			expect(verifyServerCandidateRows([], compoundFilter, encryptionOpts)).toEqual({
				verifiedRows: [],
				discardedCount: 0
			})
		})
	})
})

