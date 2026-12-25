import { describe, it, expect, vi, afterEach } from 'vitest'
import { CSearchIndex } from '#providers/EncryptionProvider/CSearchIndex'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { filterData } from '#providers/utils/filterLogic'
import { EDataFilterOperator } from '#providers/types'

describe('CSearchIndex Indexing Optimization, Memoization & Compact Storage', () => {
	const hmacSecret = 'search-index-opt-hmac-secret-32b!'

	afterEach(() => {
		vi.restoreAllMocks()
		CKeyManager.clearBlindIndexKeyCache()
	})

	it('deduplicates repeated (field, trigram) and (field, term) HMAC derivations across rows and coalesces concurrent calls', async () => {
		const bidxSpy = vi.spyOn(CKeyManager, 'computeBlindIndex')
		const index = new CSearchIndex(hmacSecret, ['name', 'department'], {
			kdfIterations: 1000,
			blindIndexFields: ['department'],
			trigramFields: ['name']
		})

		// 100 rows sharing overlapping trigrams and repeated department terms
		const rows = Array.from({ length: 100 }, (_, i) => ({
			id: i + 1,
			name: i % 2 === 0 ? 'Alice Anderson' : 'Alicia Henderson',
			department: i % 3 === 0 ? 'Engineering' : (i % 3 === 1 ? 'Security' : 'Research')
		}))

		await index.indexRows(rows)

		// Unique trigram count across 'alice anderson' and 'alicia henderson' is small (<= 24)
		// Unique department count is 3
		// Without memoization this would be ~100 * 14 = 1,400+ calls
		expect(bidxSpy.mock.calls.length).toBeLessThanOrEqual(30)

		const eqCalls = bidxSpy.mock.calls.filter(c => (c[2] as { type?: string } | undefined)?.type === 'eq')
		const triCalls = bidxSpy.mock.calls.filter(c => (c[2] as { type?: string } | undefined)?.type === 'tri')
		expect(eqCalls.length).toBe(3)
		expect(triCalls.length).toBeGreaterThan(0)
		expect(triCalls.length).toBeLessThanOrEqual(25)

		// Subsequent query evaluation hits memoized tokens with zero new HMAC derivations
		const callsBeforeQuery = bidxSpy.mock.calls.length
		const evaluator = await index.createFilterEvaluator({
			operator: EDataFilterOperator.And,
			field: [
				{ operator: EDataFilterOperator.Equal, field: { department: 'Engineering' }, active: true },
				{ operator: EDataFilterOperator.Contains, field: { name: 'Anderson' }, active: true }
			],
			active: true
		})
		expect(evaluator).not.toBeNull()
		expect(bidxSpy.mock.calls.length).toBe(callsBeforeQuery)
	})

	it('preserves domain separation across fields and token types when memoizing', async () => {
		const bidxSpy = vi.spyOn(CKeyManager, 'computeBlindIndex')
		const index = new CSearchIndex(hmacSecret, ['primary', 'secondary'], {
			kdfIterations: 1000
		})

		const tokPrimary = await index.computeToken('shared-term', 'primary')
		const tokSecondary = await index.computeToken('shared-term', 'secondary')
		const triPrimary = await index.computeTrigramTokens('nyc', 'primary')
		const eqPrimaryShort = await index.computeToken('nyc', 'primary')

		expect(tokPrimary).not.toBe(tokSecondary)
		expect(triPrimary.has(eqPrimaryShort)).toBe(false)
		expect(bidxSpy).toHaveBeenCalledTimes(4)

		// Repeating exact same calls hits cache
		expect(await index.computeToken('shared-term', 'primary')).toBe(tokPrimary)
		expect(await index.computeToken('shared-term', 'secondary')).toBe(tokSecondary)
		expect(bidxSpy).toHaveBeenCalledTimes(4)
	})

	it('enforces bounded LRU token cache capacity via maxTokenCacheSize and allows disabling with 0', async () => {
		const bidxSpy = vi.spyOn(CKeyManager, 'computeBlindIndex')

		const bounded = new CSearchIndex(hmacSecret, ['tag'], {
			kdfIterations: 1000,
			maxTokenCacheSize: 2
		})
		const t1 = await bounded.computeToken('alpha', 'tag')
		const t2 = await bounded.computeToken('beta', 'tag')
		const t3 = await bounded.computeToken('gamma', 'tag') // evicts 'alpha'
		expect(bidxSpy).toHaveBeenCalledTimes(3)

		// 'gamma' and 'beta' are still cached
		expect(await bounded.computeToken('beta', 'tag')).toBe(t2)
		expect(await bounded.computeToken('gamma', 'tag')).toBe(t3)
		expect(bidxSpy).toHaveBeenCalledTimes(3)

		// 'alpha' was evicted, so recomputing derives identical token via computeBlindIndex
		expect(await bounded.computeToken('alpha', 'tag')).toBe(t1)
		expect(bidxSpy).toHaveBeenCalledTimes(4)

		// maxTokenCacheSize: 0 disables memoization completely
		const uncached = new CSearchIndex(hmacSecret, ['tag'], {
			kdfIterations: 1000,
			maxTokenCacheSize: 0
		})
		await uncached.computeToken('delta', 'tag')
		await uncached.computeToken('delta', 'tag')
		expect(bidxSpy).toHaveBeenCalledTimes(6)
	})

	it('stores compact interned token IDs and sorted Uint32Array trigram IDs while preserving getEntry() compatibility', async () => {
		const index = new CSearchIndex(hmacSecret, ['email', 'name'], {
			kdfIterations: 1000,
			blindIndexFields: ['email'],
			trigramFields: ['name']
		})

		const rows = Array.from({ length: 50 }, (_, i) => ({
			id: i + 1,
			email: `user${i % 5}@example.com`,
			name: 'Katherine Montgomery'
		}))

		await index.indexRows(rows)

		// Internal compact entry stores numeric tokenId and Uint32Array trigramIds (no per-row 64-char hex Sets)
		const compactName = (index as any)._getCompactEntry(rows[0], 'name')
		const compactEmail = (index as any)._getCompactEntry(rows[0], 'email')
		expect(compactName.tokenId).toBe(0)
		expect(compactName.trigramIds).toBeInstanceOf(Uint32Array)
		expect(compactName.trigramIds.length).toBeGreaterThan(0)
		// Verify Uint32Array is strictly sorted ascending
		for (let i = 1; i < compactName.trigramIds.length; i++) {
			expect(compactName.trigramIds[i]).toBeGreaterThan(compactName.trigramIds[i - 1])
		}

		expect(compactEmail.tokenId).toBeGreaterThan(0)
		expect(compactEmail.trigramIds).toBeUndefined()

		// Intern table deduplicates identical tokens across all 50 rows
		// 5 unique emails + <= 18 unique trigrams + 1 sentinel '' at index 0
		const internCount = ((index as any)._idToToken as string[]).length
		expect(internCount).toBeLessThan(30)

		// Public getEntry() materializes compatible ISearchIndexRowEntry on demand
		const entryEmail = index.getEntry(rows[0], 'email')
		const entryName = index.getEntry(rows[0], 'name')
		expect(entryEmail?.token).toMatch(/^[a-f0-9]{64}$/)
		expect(entryEmail?.trigrams.size).toBe(0)
		expect(entryName?.token).toBe('')
		expect(entryName?.trigrams.size).toBe(compactName.trigramIds.length)
	})

	it('purges token memoization caches on clearKeys() and full intern tables on dispose(), blocking stale in-flight writes', async () => {
		const index = new CSearchIndex(hmacSecret, ['name'], { kdfIterations: 1000 })
		const row = { id: 1, name: 'Elena Vance' }
		await index.indexRow(row)

		expect(((index as any)._termTokenCache as Map<string, string>).size).toBeGreaterThan(0)
		expect(((index as any)._trigramTokenCache as Map<string, string>).size).toBeGreaterThan(0)
		expect(((index as any)._tokenToId as Map<string, number>).size).toBeGreaterThan(0)

		// Simulate an in-flight token derivation interrupted by clearKeys()
		let resolveDelayed!: (val: string) => void
		const originalCompute = CKeyManager.computeBlindIndex
		vi.spyOn(CKeyManager, 'computeBlindIndex').mockImplementationOnce(
			() => new Promise<string>(resolve => { resolveDelayed = resolve })
		)
		const pendingTokenPromise = index.computeToken('in-flight-term', 'name')
		// Wait a microtask so _computeBlindIndexMemoized reaches CKeyManager.computeBlindIndex
		await Promise.resolve()
		await Promise.resolve()

		index.clearKeys()
		expect(((index as any)._termTokenCache as Map<string, string>).size).toBe(0)
		expect(((index as any)._trigramTokenCache as Map<string, string>).size).toBe(0)
		expect(((index as any)._inflightTokenCache as Map<string, Promise<string>>).size).toBe(0)

		// Resolve the pre-clearKeys in-flight call: must NOT repopulate _termTokenCache
		resolveDelayed('a'.repeat(64))
		await pendingTokenPromise
		expect(((index as any)._termTokenCache as Map<string, string>).size).toBe(0)

		// Subsequent calls must throw ERR_BIDX_MISSING_HMAC_KEY (never return stale cached tokens)
		await expect(index.computeToken('Elena Vance', 'name')).rejects.toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)
		await expect(index.computeTrigramTokens('Elena', 'name')).rejects.toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)

		vi.spyOn(CKeyManager, 'computeBlindIndex').mockImplementation(originalCompute)

		// dispose() clears intern tables and row entries too
		const index2 = new CSearchIndex(hmacSecret, ['name'], {
			kdfIterations: 1000,
			rangeBuckets: { score: { type: 'stepped', step: 100, sensitivity: 'standard' } }
		})
		await index2.indexRow({ id: 2, name: 'Marcus Sterling', score: 250 })
		expect(((index2 as any)._tokenToId as Map<string, number>).size).toBeGreaterThan(0)
		expect(index2.getBucketsForField('score').size).toBe(1)

		index2.dispose()
		expect(((index2 as any)._tokenToId as Map<string, number>).size).toBe(0)
		expect(((index2 as any)._idToToken as string[]).length).toBe(1)
		expect(index2.getBucketsForField('score').size).toBe(0)
		expect(index2.getEntry({ id: 2 }, 'name')).toBeUndefined()
	})

	it('maintains 100% query parity across equality, trigram, negation, multi-field, range-bucket, and legacy unscoped filters', async () => {
		const index = new CSearchIndex(hmacSecret, ['email', 'name', 'department'], {
			kdfIterations: 1000,
			blindIndexFields: ['email', 'department'],
			trigramFields: ['name'],
			rangeBuckets: {
				orderTotal: { type: 'stepped', step: 1000, min: 0, max: 10000, sensitivity: 'standard' }
			}
		})

		const plainRows = [
			{ id: 1, email: 'alice@corp.io', name: 'Alice Anderson', department: 'Engineering', orderTotal: 1500 },
			{ id: 2, email: 'bob@corp.io', name: 'Bob Henderson', department: 'Security', orderTotal: 3200 },
			{ id: 3, email: 'carol@corp.io', name: 'Carol Vance', department: 'Engineering', orderTotal: 4800 },
			{ id: 4, email: 'dave@corp.io', name: 'Dave Anderson', department: 'Research', orderTotal: 750 },
			{ id: 5, email: 'eve@corp.io', name: 'Eve Sterling', department: 'Security', orderTotal: 8900 }
		]

		// Simulated encrypted rows (fields replaced by encrypted envelopes, resolved via decryptedMap on stage-2)
		const encRows = plainRows.map(r => ({
			id: r.id,
			email: { __encrypted: true, ciphertext: `c_${r.id}`, iv: 'iv' },
			name: { __encrypted: true, ciphertext: `n_${r.id}`, iv: 'iv' },
			department: { __encrypted: true, ciphertext: `d_${r.id}`, iv: 'iv' },
			orderTotal: { __encrypted: true, ciphertext: `o_${r.id}`, iv: 'iv' }
		}))
		const plainByEncRow = new Map(encRows.map((enc, i) => [enc, plainRows[i]]))

		await index.indexRows(encRows, plainByEncRow)

		const filters = [
			{ operator: EDataFilterOperator.Equal, field: { email: 'carol@corp.io' }, active: true },
			{ operator: EDataFilterOperator.NotEqual, field: { department: 'Security' }, active: true },
			{ operator: EDataFilterOperator.In, field: { department: ['Engineering', 'Research'] }, active: true },
			{ operator: EDataFilterOperator.NotIn, field: { email: ['alice@corp.io', 'eve@corp.io'] }, active: true },
			{ operator: EDataFilterOperator.Contains, field: { name: 'Anderson' }, active: true },
			{ operator: EDataFilterOperator.In, field: { name: 'der' }, active: true },
			{ operator: EDataFilterOperator.NotIn, field: { name: 'Anderson' }, active: true },
			{ operator: EDataFilterOperator.GreaterThanOrEqual, field: { orderTotal: 3000 }, active: true },
			{ operator: EDataFilterOperator.Between, field: { orderTotal: [1000, 5000] }, active: true },
			{
				operator: EDataFilterOperator.And,
				field: [
					{ operator: EDataFilterOperator.Equal, field: { department: 'Engineering' }, active: true },
					{ operator: EDataFilterOperator.Contains, field: { name: 'Alice' }, active: true }
				],
				active: true
			},
			{
				operator: EDataFilterOperator.Nor,
				field: [
					{ operator: EDataFilterOperator.Equal, field: { department: 'Security' }, active: true },
					{ operator: EDataFilterOperator.Contains, field: { name: 'Carol' }, active: true }
				],
				active: true
			}
		]

		for (const filter of filters) {
			const expectedIds = filterData(plainRows, filter).results.map(r => r.id)
			const evaluator = await index.createFilterEvaluator(filter)
			expect(evaluator).not.toBeNull()

			const stage1Candidates = encRows.filter(r => evaluator!(r))
			const decryptedCandidates = stage1Candidates.map(r => plainByEncRow.get(r)!)
			const verifiedIds = index.verifyDecryptedRows(decryptedCandidates, filter).map(r => r.id)

			expect(verifiedIds).toEqual(expectedIds)
		}

		// Verify evaluateField direct parity as well
		expect(await index.evaluateField(EDataFilterOperator.Equal, encRows[0], 'email', 'alice@corp.io')).toBe(true)
		expect(await index.evaluateField(EDataFilterOperator.Equal, encRows[0], 'email', 'bob@corp.io')).toBe(false)
		expect(await index.evaluateField(EDataFilterOperator.Contains, encRows[0], 'name', 'Ander')).toBe(true)
		expect(await index.evaluateField(EDataFilterOperator.Contains, encRows[0], 'name', 'Sterling')).toBe(false)
		expect(await index.evaluateField(EDataFilterOperator.GreaterThanOrEqual, encRows[1], 'orderTotal', 3000)).toBe(true)
		expect(await index.evaluateField(EDataFilterOperator.GreaterThanOrEqual, encRows[3], 'orderTotal', 3000)).toBe(false)

		// Verify explicit NOT and NAND compound negation parity
		const notFilter = {
			operator: 'not',
			field: { operator: EDataFilterOperator.Contains, field: { name: 'Anderson' }, active: true },
			active: true
		}
		const notEval = await index.createFilterEvaluator(notFilter)
		expect(notEval).not.toBeNull()
		const notVerified = index.verifyDecryptedRows(
			encRows.filter(r => notEval!(r)).map(r => plainByEncRow.get(r)!),
			notFilter
		).map(r => r.id)
		expect(notVerified).toEqual([2, 3, 5])

		// Verify tree-wrapped row.data lookup and precomputed encrypted row ingestion
		const hmacKey = await CKeyManager.deriveBlindIndexHmacKey(hmacSecret, { kdfIterations: 1000 })
		const legacyTok = await CKeyManager.computeBlindIndex('legacy-secret', hmacKey)
		const legacyTri = await CKeyManager.computeBlindIndex('leg', hmacKey, { type: 'tri' })
		const legacyIdx = new CSearchIndex(hmacSecret, ['tag', 'note'], {
			kdfIterations: 1000,
			allowLegacyUnscopedTokens: true
		})
		const wrappedNode = {
			id: 'tree-1',
			data: {
				tag: { __encrypted: true, ciphertext: 'x', iv: 'y' },
				note: { __encrypted: true, ciphertext: 'z', iv: 'w' },
				tag_bidx: legacyTok,
				tag_bidx_scheme: 'lp1|scope=unscoped|locale=default|asciiFold=0|norm=none',
				note_trigrams: [legacyTri],
				note_trigrams_scheme: 'lp1|scope=unscoped|locale=default|asciiFold=0|norm=none'
			}
		}
		await legacyIdx.indexRow(wrappedNode.data)
		expect(legacyIdx.getEntry(wrappedNode, 'tag')?.token).toBe(legacyTok)
		expect(legacyIdx.getEntry(wrappedNode, 'note')?.trigrams.has(legacyTri)).toBe(true)
		expect(await legacyIdx.evaluateField(EDataFilterOperator.Equal, wrappedNode, 'tag', 'legacy-secret')).toBe(true)
		expect(await legacyIdx.evaluateField(EDataFilterOperator.Contains, wrappedNode, 'note', 'leg')).toBe(true)
	})

	it('benchmarks 2,000 rows x 3 fields with dramatically reduced HMAC derivations and compact memory footprint', async () => {
		const bidxSpy = vi.spyOn(CKeyManager, 'computeBlindIndex')
		const index = new CSearchIndex(hmacSecret, ['fullName', 'email', 'company'], {
			kdfIterations: 1000
		})

		const firstNames = ['Alice', 'Bob', 'Charlie', 'Diana', 'Edward', 'Fiona', 'George', 'Hannah', 'Ivan', 'Julia']
		const lastNames = ['Anderson', 'Montgomery', 'Henderson', 'Richardson', 'Cunningham', 'Washington', 'Fitzgerald', 'Williamson', 'MacDonald', 'Zimmerman']
		const companies = ['Northstar Analytics', 'Meridian Security', 'Helios Systems', 'Apex BioLabs', 'Vanguard Robotics']

		const rows = Array.from({ length: 2000 }, (_, i) => {
			const fn = firstNames[i % firstNames.length]
			const ln = lastNames[Math.floor(i / firstNames.length) % lastNames.length]
			const comp = companies[i % companies.length]
			return {
				id: i + 1,
				fullName: `${fn} ${ln} Division ${i % 20}`,
				email: `${fn.toLowerCase()}.${ln.toLowerCase()}.${i % 50}@${comp.toLowerCase().replace(/\s+/g, '')}.example.com`,
				company: `${comp} Global Sector ${i % 10}`
			}
		})

		const startMs = performance.now()
		await index.indexRows(rows)
		const elapsedMs = performance.now() - startMs

		// Count total logical trigram + equality tokens across 2,000 rows x 3 fields
		let logicalTokenCount = 0
		for (const row of rows) {
			const compactName = (index as any)._getCompactEntry(row, 'fullName')
			const compactEmail = (index as any)._getCompactEntry(row, 'email')
			const compactComp = (index as any)._getCompactEntry(row, 'company')
			logicalTokenCount += 3 + (compactName.trigramIds?.length ?? 0) + (compactEmail.trigramIds?.length ?? 0) + (compactComp.trigramIds?.length ?? 0)
		}

		// Should index ~150k-250k logical tokens in well under 2 seconds and with >95% HMAC deduplication
		expect(logicalTokenCount).toBeGreaterThan(100_000)
		expect(elapsedMs).toBeLessThan(3000)
		expect(bidxSpy.mock.calls.length).toBeLessThan(logicalTokenCount * 0.05)

		// Intern table holds only unique tokens (< 5% of total logical tokens)
		const uniqueInterned = ((index as any)._idToToken as string[]).length - 1
		expect(uniqueInterned).toBeLessThan(logicalTokenCount * 0.05)

		// Query works accurately across the 2,000-row dataset
		const evaluator = await index.createFilterEvaluator({
			operator: EDataFilterOperator.Contains,
			field: { fullName: 'Montgomery' },
			active: true
		})
		expect(evaluator).not.toBeNull()
		const matched = rows.filter(r => evaluator!(r))
		expect(matched.length).toBe(200)
	})
})
