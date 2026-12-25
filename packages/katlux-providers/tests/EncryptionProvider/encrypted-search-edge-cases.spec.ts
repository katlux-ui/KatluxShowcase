import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
	rewriteEncryptedFilters,
	CKeyManager,
	CSearchIndex,
	CWebCryptoEncryptionProvider,
	extractTrigrams,
	type IBlindIndexKeyring
} from '#providers/EncryptionProvider'
import { computeRangeBucketUnchecked } from '#providers/EncryptionProvider/rangeBucketing'
import { prepareOutboundSortList } from '#providers/DataProvider/outboundFilter'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'
import { CAPITreeServerDataProvider } from '#providers/DataProvider/CAPITreeServerDataProvider'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { shouldPostVerifyServerFilter } from '#providers/DataProvider/candidateVerification'
import { EDataFilterOperator, SEARCH_FILTER_NOT_OPERATOR, type IDataFilter, type IDataSort, type IProviderEncryptionOptions } from '#providers/types'
import { evaluateFilter } from '#providers/utils/filterLogic'

async function createHmacKey(secret: string): Promise<CryptoKey> {
	return crypto.subtle.importKey(
		'raw',
		new TextEncoder().encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign', 'verify']
	)
}

function evaluateServerIndexedNode(node: any, row: Record<string, any>): boolean {
	if (!node || typeof node !== 'object' || node.active === false) return true
	const op = node.operator
	if (op === EDataFilterOperator.And) {
		const children = Array.isArray(node.field) ? node.field : Object.values(node.field || {})
		return children.every((c: any) => evaluateServerIndexedNode(c, row))
	}
	if (op === EDataFilterOperator.Or) {
		const children = Array.isArray(node.field) ? node.field : Object.values(node.field || {})
		return children.length === 0 ? true : children.some((c: any) => evaluateServerIndexedNode(c, row))
	}
	if (op === EDataFilterOperator.Nor) {
		const children = Array.isArray(node.field) ? node.field : Object.values(node.field || {})
		return children.length === 0 ? true : !children.some((c: any) => evaluateServerIndexedNode(c, row))
	}
	if (op === EDataFilterOperator.Nand) {
		const children = Array.isArray(node.field) ? node.field : Object.values(node.field || {})
		return children.length === 0 ? false : !children.every((c: any) => evaluateServerIndexedNode(c, row))
	}
	if (op === SEARCH_FILTER_NOT_OPERATOR) {
		return !evaluateServerIndexedNode(node.field, row)
	}
	if (typeof node.field === 'string') {
		return evaluateFilter({ operator: op, field: { [node.field]: node.value }, active: true }, row)
	}
	return evaluateFilter(node, row)
}

describe('Encrypted Search Edge Cases', () => {
	const AES_KEY = 'edge-cases-aes-encryption-key-32b!'
	const HMAC_KEY = 'edge-cases-hmac-blind-index-key-32'

	let keyring: IBlindIndexKeyring

	beforeEach(async () => {
		const keyV1 = await createHmacKey('edge-cases-hmac-v1-secret-material')
		const keyV2 = await createHmacKey('edge-cases-hmac-v2-secret-material')
		keyring = {
			activeKid: 'v2',
			keys: {
				v1: { key: keyV1, status: 'search-only' },
				v2: { key: keyV2, status: 'active' }
			}
		}
	})

	describe('1. Server-side sorting on encrypted fields', () => {
		it('passes plaintext sorts unchanged and is a no-op when encryption is disabled', () => {
			const sortList: IDataSort[] = [{ field: 'status', direction: 'asc' }]
			expect(prepareOutboundSortList(sortList, undefined)).toEqual(sortList)
			expect(prepareOutboundSortList(sortList, { enabled: false, fields: ['status'] })).toEqual(sortList)
			expect(
				prepareOutboundSortList(sortList, {
					enabled: true,
					key: AES_KEY,
					fields: ['ssn', 'email']
				})
			).toEqual(sortList)
		})

		it('rejects server-side sorting on unindexed, blind-indexed, and trigram-indexed encrypted fields with ERR_ENCRYPTED_SORT_UNSUPPORTED', () => {
			const encryption: IProviderEncryptionOptions = {
				enabled: true,
				key: AES_KEY,
				hmacKey: HMAC_KEY,
				fields: ['ssn', 'email', 'bio'],
				blindIndexFields: ['email'],
				trigramFields: ['bio']
			}

			expect(() => prepareOutboundSortList([{ field: 'ssn', direction: 'asc' }], encryption)).toThrow(
				/ERR_ENCRYPTED_SORT_UNSUPPORTED/
			)
			expect(() => prepareOutboundSortList([{ field: 'email', direction: 'desc' }], encryption)).toThrow(
				/ERR_ENCRYPTED_SORT_UNSUPPORTED/
			)
			expect(() => prepareOutboundSortList([{ field: 'bio', direction: 'asc' }], encryption)).toThrow(
				/ERR_ENCRYPTED_SORT_UNSUPPORTED/
			)
			expect(() =>
				prepareOutboundSortList(
					[
						{ field: 'status', direction: 'asc' },
						{ field: 'ssn', direction: 'desc' }
					],
					encryption
				)
			).toThrow(/ERR_ENCRYPTED_SORT_UNSUPPORTED/)
		})

		it('rewrites sorts on range-bucketed encrypted fields to their companion bucket column without mutating input', () => {
			const input: IDataSort[] = [
				{ field: 'status', direction: 'asc' },
				{ field: 'createdAt', direction: 'desc' },
				{ field: 'orderTotal', direction: 'asc' }
			]
			const encryption: IProviderEncryptionOptions = {
				enabled: true,
				key: AES_KEY,
				fields: ['createdAt', 'orderTotal'],
				rangeBuckets: {
					createdAt: { type: 'date', granularity: 'month', sensitivity: 'standard' }
				},
				shadowBuckets: {
					orderTotal: { type: 'stepped', step: 25000, min: 0, max: 250000, sensitivity: 'standard' }
				}
			}

			const prepared = prepareOutboundSortList(input, encryption)
			expect(prepared).toEqual([
				{ field: 'status', direction: 'asc' },
				{ field: 'createdAt_bucket', direction: 'desc' },
				{ field: 'orderTotal_bucket', direction: 'asc' }
			])
			// Caller input must remain untouched
			expect(input[1].field).toBe('createdAt')
			expect(input[2].field).toBe('orderTotal')
		})

		it('honors custom bucket column names when configured in rangeBucketFields', () => {
			const encryption = {
				enabled: true,
				key: AES_KEY,
				fields: ['createdAt'],
				rangeBucketFields: {
					createdAt: { column: 'created_at_qtr', config: { type: 'date', granularity: 'quarter' } }
				}
			} as IProviderEncryptionOptions

			const prepared = prepareOutboundSortList([{ field: 'createdAt', direction: 'asc' }], encryption)
			expect(prepared).toEqual([{ field: 'created_at_qtr', direction: 'asc' }])
		})

		it('allows opt-in allowPlaintextServerSort only in non-strict mode and still rejects in strict mode', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			try {
				const nonStrictEnc: IProviderEncryptionOptions = {
					enabled: true,
					key: AES_KEY,
					fields: ['ssn'],
					allowPlaintextServerSort: true
				}
				expect(prepareOutboundSortList([{ field: 'ssn', direction: 'asc' }], nonStrictEnc)).toEqual([
					{ field: 'ssn', direction: 'asc' }
				])
				expect(warnSpy).toHaveBeenCalledTimes(1)

				const strictEnc: IProviderEncryptionOptions = {
					enabled: true,
					key: AES_KEY,
					fields: ['ssn'],
					strict: true,
					allowPlaintextServerSort: true
				}
				expect(() => prepareOutboundSortList([{ field: 'ssn', direction: 'asc' }], strictEnc)).toThrow(
					/ERR_ENCRYPTED_SORT_UNSUPPORTED/
				)
			} finally {
				warnSpy.mockRestore()
			}
		})

		it('blocks raw ciphertext sorts in CAPIFlatServerDataProvider and CAPITreeServerDataProvider before firing HTTP requests', async () => {
			const encryption: IProviderEncryptionOptions = {
				enabled: true,
				key: AES_KEY,
				kid: 'test-kid',
				hmacKey: HMAC_KEY,
				fields: ['ssn', 'createdAt'],
				blindIndexFields: ['ssn'],
				rangeBuckets: {
					createdAt: { type: 'date', granularity: 'quarter', sensitivity: 'standard' }
				}
			}

			const flatProvider = new CAPIFlatServerDataProvider({
				apiUrl: '/api/records',
				encryption
			})
			await flatProvider.setAPIUrl('/api/records')
			const flatSpy = vi
				.spyOn((flatProvider as any).requestProvider, 'registerRequest')
				.mockResolvedValue({ rows: [], rowCount: 0 })

			const treeProvider = new CAPITreeServerDataProvider({
				apiUrl: '/api/records-tree',
				encryption
			})
			await treeProvider.setAPIUrl('/api/records-tree')
			const treeSpy = vi
				.spyOn((treeProvider as any).requestProvider, 'registerRequest')
				.mockResolvedValue({ rows: [], rowCount: 0 })

			const treeParams = {
				expandedNodes: [],
				parentKey: 'parentId',
				idKey: 'id',
				paginateBy: 'all' as const,
				expandedByDefault: false
			}

			// Unindexed / blind-index-only field rejected before request
			await expect(
				(flatProvider as any).pageDataHandler(1, 10, null, [{ field: 'ssn', direction: 'asc' }])
			).rejects.toThrow(/ERR_ENCRYPTED_SORT_UNSUPPORTED/)
			expect(flatSpy).not.toHaveBeenCalled()

			await expect(
				(treeProvider as any).pageDataHandler(1, 10, null, [{ field: 'ssn', direction: 'desc' }], treeParams)
			).rejects.toThrow(/ERR_ENCRYPTED_SORT_UNSUPPORTED/)
			expect(treeSpy).not.toHaveBeenCalled()

			// Range-bucketed field rewritten to bucket column and sent via POST JSON body; plaintext field preserved
			await (flatProvider as any).pageDataHandler(1, 10, null, [
				{ field: 'createdAt', direction: 'desc' },
				{ field: 'id', direction: 'asc' }
			])
			expect(flatSpy).toHaveBeenCalledTimes(1)
			const flatSortOpts = (flatSpy.mock.calls[0] as any)[1]
			expect(flatSortOpts.method).toBe('POST')
			expect(flatSortOpts.query).toBeUndefined()
			expect(flatSortOpts.body.sortList).toEqual([
				{ field: 'createdAt_bucket', direction: 'desc' },
				{ field: 'id', direction: 'asc' }
			])

			await (treeProvider as any).pageDataHandler(
				1,
				10,
				null,
				[{ field: 'createdAt', direction: 'asc' }],
				treeParams
			)
			expect(treeSpy).toHaveBeenCalledTimes(1)
			const treeSortOpts = (treeSpy.mock.calls[0] as any)[1]
			expect(treeSortOpts.method).toBe('POST')
			expect(treeSortOpts.query).toBeUndefined()
			expect(treeSortOpts.body.sortList).toEqual([
				{ field: 'createdAt_bucket', direction: 'asc' }
			])
		})
	})

	describe('2. Null filter evaluation (== null, != null, in/nin with null) on encrypted fields', () => {
		it('rewrites == null and != null on blind-indexed fields into explicit null equality/inequality instead of IN [] / NIN []', async () => {
			const eqNull = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Equal, field: { email: null }, active: true },
				{ blindIndexFields: { email: { keyring, column: 'email_bidx' } } }
			)
			expect(eqNull.filters).toEqual({
				operator: EDataFilterOperator.Equal,
				field: { email_bidx: null },
				active: true
			})

			const neqNull = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.NotEqual, field: { email: null }, active: true },
				{ blindIndexFields: { email: { keyring, column: 'email_bidx' } } }
			)
			expect(neqNull.filters).toEqual({
				operator: EDataFilterOperator.NotEqual,
				field: { email_bidx: null },
				active: true
			})

			// Direct descriptors preserve descriptor format
			const directEqNull = await rewriteEncryptedFilters(
				{ field: 'email', operator: EDataFilterOperator.Equal, value: null, active: true } as any,
				{ blindIndexFields: { email: { keyring, column: 'email_bidx' } } }
			)
			expect(directEqNull.filters).toEqual({
				field: 'email_bidx',
				operator: EDataFilterOperator.Equal,
				value: null,
				active: true
			})

			// Negated null checks invert deterministically
			const notEqNull = await rewriteEncryptedFilters(
				{
					operator: SEARCH_FILTER_NOT_OPERATOR as any,
					field: { operator: EDataFilterOperator.Equal, field: { email: null }, active: true },
					active: true
				},
				{ blindIndexFields: { email: { keyring, column: 'email_bidx' } } }
			)
			expect(notEqNull.filters).toEqual({
				operator: EDataFilterOperator.NotEqual,
				field: { email_bidx: null },
				active: true
			})

			const notNeqNull = await rewriteEncryptedFilters(
				{
					operator: SEARCH_FILTER_NOT_OPERATOR as any,
					field: { operator: EDataFilterOperator.NotEqual, field: { email: null }, active: true },
					active: true
				},
				{ blindIndexFields: { email: { keyring, column: 'email_bidx' } } }
			)
			expect(notNeqNull.filters).toEqual({
				operator: EDataFilterOperator.Equal,
				field: { email_bidx: null },
				active: true
			})
		})

		it('handles in/nin arrays containing null alongside non-null values on blind-indexed fields and matches plaintext semantics', async () => {
			const aliceTok = await CKeyManager.computeWriteBlindIndex('alice@example.com', keyring, {
				field: 'email',
				type: 'eq'
			})
			const bobTok = await CKeyManager.computeWriteBlindIndex('bob@example.com', keyring, {
				field: 'email',
				type: 'eq'
			})

			const rows = [
				{ id: 1, email: 'alice@example.com', email_bidx: aliceTok },
				{ id: 2, email: 'bob@example.com', email_bidx: bobTok },
				{ id: 3, email: null, email_bidx: null }
			]

			const cases: Array<{ name: string; filter: IDataFilter; expectedIds: number[] }> = [
				{
					name: '== null',
					filter: { operator: EDataFilterOperator.Equal, field: { email: null }, active: true },
					expectedIds: [3]
				},
				{
					name: '!= null',
					filter: { operator: EDataFilterOperator.NotEqual, field: { email: null }, active: true },
					expectedIds: [1, 2]
				},
				{
					name: 'in [null]',
					filter: { operator: EDataFilterOperator.In, field: { email: [null] }, active: true },
					expectedIds: [3]
				},
				{
					name: 'nin [null]',
					filter: { operator: EDataFilterOperator.NotIn, field: { email: [null] }, active: true },
					expectedIds: [1, 2]
				},
				{
					name: 'in [alice, null]',
					filter: {
						operator: EDataFilterOperator.In,
						field: { email: ['alice@example.com', null] },
						active: true
					},
					expectedIds: [1, 3]
				},
				{
					name: 'nin [alice, null]',
					filter: {
						operator: EDataFilterOperator.NotIn,
						field: { email: ['alice@example.com', null] },
						active: true
					},
					expectedIds: [2]
				}
			]

			for (const testCase of cases) {
				const rewritten = await rewriteEncryptedFilters(testCase.filter, {
					blindIndexFields: { email: { keyring, column: 'email_bidx' } }
				})
				const serverMatchedIds = rows
					.filter(row => evaluateServerIndexedNode(rewritten.filters, row))
					.map(r => r.id)
				const plaintextMatchedIds = rows
					.filter(row => evaluateFilter(testCase.filter, row))
					.map(r => r.id)

				expect(serverMatchedIds, testCase.name).toEqual(testCase.expectedIds)
				expect(plaintextMatchedIds, testCase.name).toEqual(testCase.expectedIds)
			}
		})

		it('handles == null, != null, in/nin with null on range-bucket-only fields without requiring bounds', async () => {
			const bucketCfg = { type: 'stepped' as const, step: 25000, sensitivity: 'standard' as const }
			const rows = [
				{ id: 1, orderTotal: 50000, orderTotal_bucket: computeRangeBucketUnchecked(50000, bucketCfg) },
				{ id: 2, orderTotal: 60000, orderTotal_bucket: computeRangeBucketUnchecked(60000, bucketCfg) },
				{ id: 3, orderTotal: 90000, orderTotal_bucket: computeRangeBucketUnchecked(90000, bucketCfg) },
				{ id: 4, orderTotal: null, orderTotal_bucket: null }
			]

			const eqNull = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Equal, field: { orderTotal: null }, active: true },
				{ rangeBuckets: { orderTotal: bucketCfg } }
			)
			expect(eqNull.filters).toEqual({
				operator: EDataFilterOperator.Equal,
				field: { orderTotal_bucket: null },
				active: true
			})
			expect(rows.filter(r => evaluateServerIndexedNode(eqNull.filters, r)).map(r => r.id)).toEqual([4])

			const neqNull = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.NotEqual, field: { orderTotal: null }, active: true },
				{ rangeBuckets: { orderTotal: bucketCfg } }
			)
			expect(neqNull.filters).toEqual({
				operator: EDataFilterOperator.NotEqual,
				field: { orderTotal_bucket: null },
				active: true
			})
			expect(rows.filter(r => evaluateServerIndexedNode(neqNull.filters, r)).map(r => r.id)).toEqual([1, 2, 3])

			const inWithNull = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.In, field: { orderTotal: [50000, null] }, active: true },
				{ rangeBuckets: { orderTotal: bucketCfg } }
			)
			// Stage-1 superset keeps bucket '50000-74999' (rows 1, 2) and null (row 4)
			const inStage1 = rows.filter(r => evaluateServerIndexedNode(inWithNull.filters, r))
			expect(inStage1.map(r => r.id)).toEqual([1, 2, 4])
			// Stage-2 verification produces exact rows [1, 4]
			expect(
				inStage1
					.filter(r => evaluateFilter({ operator: EDataFilterOperator.In, field: { orderTotal: [50000, null] }, active: true }, r))
					.map(r => r.id)
			).toEqual([1, 4])

			const ninWithNull = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.NotIn, field: { orderTotal: [50000, null] }, active: true },
				{ rangeBuckets: { orderTotal: bucketCfg } }
			)
			expect(ninWithNull.filters).toEqual({
				operator: EDataFilterOperator.NotEqual,
				field: { orderTotal_bucket: null },
				active: true
			})
			const ninStage1 = rows.filter(r => evaluateServerIndexedNode(ninWithNull.filters, r))
			expect(ninStage1.map(r => r.id)).toEqual([1, 2, 3])
			expect(
				ninStage1
					.filter(r => evaluateFilter({ operator: EDataFilterOperator.NotIn, field: { orderTotal: [50000, null] }, active: true }, r))
					.map(r => r.id)
			).toEqual([2, 3])
		})

		it('activates post-decryption verification for null checks on server providers and evaluates null checks accurately on client providers', async () => {
			const serverEnc: IProviderEncryptionOptions = {
				enabled: true,
				key: AES_KEY,
				hmacKey: HMAC_KEY,
				fields: ['email'],
				blindIndexFields: ['email']
			}

			expect(
				shouldPostVerifyServerFilter(
					{ operator: EDataFilterOperator.Equal, field: { email: null }, active: true },
					serverEnc
				)
			).toBe(true)
			expect(
				shouldPostVerifyServerFilter(
					{ operator: EDataFilterOperator.NotEqual, field: { email: null }, active: true },
					serverEnc
				)
			).toBe(true)
			expect(
				shouldPostVerifyServerFilter(
					{ operator: EDataFilterOperator.In, field: { email: ['alice@example.com', null] }, active: true },
					serverEnc
				)
			).toBe(true)

			// Client-side CFlatClientDataProvider with encrypted null, empty string, and non-null values
			const clientProvider = new CFlatClientDataProvider<any>({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: AES_KEY,
					hmacKey: HMAC_KEY,
					fields: ['email', 'orderTotal'],
					blindIndexFields: ['email'],
					rangeBuckets: {
						orderTotal: { type: 'stepped', step: 25000, min: 0, max: 200000, sensitivity: 'standard' }
					}
				}
			})

			await clientProvider.setData([
				{ id: 1, email: 'alice@example.com', orderTotal: 50000 },
				{ id: 2, email: null, orderTotal: null },
				{ id: 3, email: '', orderTotal: 90000 }
			])

			// == null on blind-indexed field returns ONLY row 2 (not empty, not '')
			clientProvider.setFilter({ operator: EDataFilterOperator.Equal, field: { email: null }, active: true })
			await clientProvider.loadPageData()
			expect(clientProvider.pageData.map(r => r.id)).toEqual([2])

			// != null on blind-indexed field returns rows 1 and 3 (excludes row 2)
			clientProvider.setFilter({ operator: EDataFilterOperator.NotEqual, field: { email: null }, active: true })
			await clientProvider.loadPageData()
			expect(clientProvider.pageData.map(r => r.id)).toEqual([1, 3])

			// == null on range-bucketed field returns ONLY row 2
			clientProvider.setFilter({ operator: EDataFilterOperator.Equal, field: { orderTotal: null }, active: true })
			await clientProvider.loadPageData()
			expect(clientProvider.pageData.map(r => r.id)).toEqual([2])

			// != null on range-bucketed field returns rows 1 and 3
			clientProvider.setFilter({ operator: EDataFilterOperator.NotEqual, field: { orderTotal: null }, active: true })
			await clientProvider.loadPageData()
			expect(clientProvider.pageData.map(r => r.id)).toEqual([1, 3])

			// CSearchIndex stage-1 prunes non-null encrypted rows on == null and certifies them on != null
			const cipher = new CWebCryptoEncryptionProvider(AES_KEY)
			const encAliceRow = { id: 1, email: await cipher.encryptField('alice@example.com') }
			const encNullRow = { id: 2, email: await cipher.encryptField(null) }
			const idx = new CSearchIndex(HMAC_KEY, ['email'], { blindIndexFields: ['email'] })
			await idx.indexRow(encAliceRow, { email: 'alice@example.com' })
			await idx.indexRow(encNullRow, { email: null })

			expect(await idx.evaluateField(EDataFilterOperator.Equal, encAliceRow, 'email', null)).toBe(false)
			expect(await idx.evaluateField(EDataFilterOperator.NotEqual, encAliceRow, 'email', null)).toBe(true)

			const eqNullEval = await idx.createFilterEvaluator({
				operator: EDataFilterOperator.Equal,
				field: { email: null },
				active: true
			})
			expect(eqNullEval!(encAliceRow)).toBe(false)
			expect(eqNullEval!(encNullRow)).toBe(true)
		})
	})

	describe('3. Post-normalization 3-character trigram minimum length check', () => {
		it('rejects queries that are >= 3 raw code units but shrink below 3 characters after Unicode normalization or folding', async () => {
			// NFD 'e' + U+0301 + 'a' (3 UTF-16 code units) -> NFKC 'éa' (2 chars)
			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: 'e\u0301a' }, active: true },
					{ trigramFields: { name: { keyring, column: 'name_trigrams' } } }
				)
			).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT/)

			// Turkish capital dotted I + combining dot + 'a' -> 'ia' (2 chars)
			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: '\u0130\u0307a' }, active: true },
					{ trigramFields: { name: { keyring, column: 'name_trigrams' } } }
				)
			).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT/)

			// Combining marks stripped by asciiFold -> 'a' (1 char)
			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: 'a\u0300\u0301' }, active: true },
					{ asciiFold: true, trigramFields: { name: { keyring, column: 'name_trigrams' } } }
				)
			).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT/)

			// All-combining-marks input -> '' (0 chars) throws ERR_TRIGRAM_QUERY_TOO_SHORT (not ERR_BIDX_KEYRING_INVALID)
			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: '\u0300\u0301\u0302' }, active: true },
					{ asciiFold: true, trigramFields: { name: { keyring, column: 'name_trigrams' } } }
				)
			).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT/)
		})

		it('rejects queries that shrink below 3 characters after a custom normalizer', async () => {
			const stripPunctuation = (s: string) => s.replace(/[^a-z0-9]/g, '')

			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: 'a-b' }, active: true },
					{
						normalizer: stripPunctuation,
						trigramFields: { name: { keyring, column: 'name_trigrams' } }
					}
				)
			).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT/)

			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: '---' }, active: true },
					{
						normalizer: stripPunctuation,
						trigramFields: { name: { keyring, column: 'name_trigrams' } }
					}
				)
			).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT/)
		})

		it('accepts queries that are < 3 raw characters when normalization expands them to >= 3 characters', async () => {
			// NFKC ligature U+FB03 ('ﬃ', raw length 1) -> 'ffi' (length 3)
			const ligatureRewritten = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Contains, field: { name: '\uFB03' }, active: true },
				{ trigramFields: { name: { keyring, column: 'name_trigrams' } } }
			)
			const expectedFfiToken = await CKeyManager.computeWriteBlindIndex('ffi', keyring, {
				field: 'name',
				type: 'tri'
			})
			const ligatureBranches = (ligatureRewritten.filters as any).field
			expect(ligatureBranches[0].field.name_trigrams).toEqual([expectedFfiToken])

			// asciiFold expands 'aß' (raw length 2) -> 'ass' (length 3) matching 'Straße' ('strasse')
			const foldedRewritten = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Contains, field: { name: 'aß' }, active: true },
				{
					asciiFold: true,
					trigramFields: { name: { keyring, column: 'name_trigrams' } }
				}
			)
			const expectedAssToken = await CKeyManager.computeWriteBlindIndex('ass', keyring, {
				asciiFold: true,
				field: 'name',
				type: 'tri'
			})
			const foldedBranches = (foldedRewritten.filters as any).field
			expect(foldedBranches[0].field.name_trigrams).toEqual([expectedAssToken])

			// Verify write-side trigrams for 'Straße' with asciiFold contain the queried token
			const strasseTrigrams = await Promise.all(
				extractTrigrams('Straße', { asciiFold: true }).map(tri =>
					CKeyManager.computeWriteBlindIndex(tri, keyring, {
						asciiFold: true,
						field: 'name',
						type: 'tri'
					})
				)
			)
			expect(strasseTrigrams).toContain(expectedAssToken)

			// Custom normalizer expanding '&a' (raw length 2) -> 'anda' (length 4)
			const expandNormalizer = (s: string) => s.replace(/&/g, 'and')
			const customRewritten = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Contains, field: { name: '&a' }, active: true },
				{
					normalizer: expandNormalizer,
					trigramFields: { name: { keyring, column: 'name_trigrams' } }
				}
			)
			const customBranches = (customRewritten.filters as any).field
			expect(customBranches[0].field.name_trigrams).toHaveLength(2) // 'and', 'nda'
		})

		it('handles previousVersions where primary normalizer yields >= 3 chars while a historical spec yields < 3 chars', async () => {
			const rewritten = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Contains, field: { name: 'ßa' }, active: true },
				{
					asciiFold: true,
					version: 'v2',
					versionTag: true,
					previousVersions: [{ version: 'v1', asciiFold: false, versionTag: true }],
					trigramFields: { name: { keyring, column: 'name_trigrams' } }
				}
			)
			const branches = (rewritten.filters as any).field
			expect(branches.length).toBe(2) // v2 activeKid + v2 search-only kid; v1 skipped since 'ßa' has length 2 without asciiFold
			expect(branches[0].field.name_trigrams[0]).toMatch(/^v2:[a-f0-9]{64}$/)
		})
	})
})
