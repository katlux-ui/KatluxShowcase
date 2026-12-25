import { describe, it, expect, vi, afterEach } from 'vitest'
import { buildEncryptedFilterRewriteOptions, prepareOutboundFilter } from '#providers/DataProvider/outboundFilter'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'
import { CAPITreeServerDataProvider } from '#providers/DataProvider/CAPITreeServerDataProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { EDataFilterOperator, type IProviderEncryptionOptions } from '#providers/types'

describe('outboundFilter', () => {
	const AES_KEY = 'selective-index-aes-encryption-key-32!'
	const HMAC_KEY = 'selective-index-hmac-blind-index-key!'

	afterEach(() => {
		vi.restoreAllMocks()
		vi.unstubAllGlobals()
	})

	it('does not auto-generate blindIndexFields or trigramFields for encryption.fields when only hmacKey is configured', async () => {
		const deriveSpy = vi.spyOn(CKeyManager, 'deriveBlindIndexHmacKey')

		const encryption: IProviderEncryptionOptions = {
			enabled: true,
			key: AES_KEY,
			hmacKey: HMAC_KEY,
			kdfIterations: 1000,
			fields: ['email', 'name', 'ssn']
		}

		const options = await buildEncryptedFilterRewriteOptions(encryption)
		expect(options).toBeNull()
		expect(deriveSpy).not.toHaveBeenCalled()

		// Even when searchIndex: true is set, unopted fields must not be auto-indexed
		const optionsWithFlag = await buildEncryptedFilterRewriteOptions({
			...encryption,
			searchIndex: true
		})
		expect(optionsWithFlag).toBeNull()
		expect(deriveSpy).not.toHaveBeenCalled()

		// Filtering any unindexed encrypted field fails closed
		await expect(
			prepareOutboundFilter(
				{ operator: EDataFilterOperator.Equal, field: { ssn: '123-45-6789' }, active: true },
				encryption
			)
		).rejects.toThrow(/ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK/)
	})

	it('does not generate blind-index or trigram configs when hmacKey is paired only with rangeBuckets', async () => {
		const deriveSpy = vi.spyOn(CKeyManager, 'deriveBlindIndexHmacKey')

		const encryption: IProviderEncryptionOptions = {
			enabled: true,
			key: AES_KEY,
			hmacKey: HMAC_KEY,
			kdfIterations: 1000,
			fields: ['orderTotal', 'ssn'],
			rangeBuckets: {
				orderTotal: { type: 'stepped', step: 25000, min: 0, max: 150000, sensitivity: 'standard' }
			}
		}

		const options = await buildEncryptedFilterRewriteOptions(encryption)
		expect(options).not.toBeNull()
		expect(options?.rangeBuckets?.orderTotal).toBeDefined()
		expect(options?.blindIndexFields).toBeUndefined()
		expect(options?.trigramFields).toBeUndefined()
		expect(deriveSpy).not.toHaveBeenCalled()

		// Range query on bucketed field works; unindexed ssn fails closed
		const rangeFilter = await prepareOutboundFilter(
			{ operator: EDataFilterOperator.GreaterThanOrEqual, field: { orderTotal: 75000 }, active: true },
			encryption
		)
		expect(rangeFilter.field).toHaveProperty('orderTotal_bucket')

		await expect(
			prepareOutboundFilter(
				{ operator: EDataFilterOperator.Equal, field: { ssn: '123-45-6789' }, active: true },
				encryption
			)
		).rejects.toThrow(/ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK/)
	})

	it('generates tokens exclusively for explicitly opted-in blindIndexFields and trigramFields', async () => {
		const encryption: IProviderEncryptionOptions = {
			enabled: true,
			key: AES_KEY,
			hmacKey: HMAC_KEY,
			kdfIterations: 1000,
			fields: ['email', 'name', 'ssn', 'salary'],
			blindIndexFields: ['email'],
			trigramFields: ['name']
		}

		const options = await buildEncryptedFilterRewriteOptions(encryption)
		expect(options).not.toBeNull()
		expect(Object.keys(options!.blindIndexFields || {})).toEqual(['email'])
		expect(Object.keys(options!.trigramFields || {})).toEqual(['name'])
		expect(options!.blindIndexFields?.name).toBeUndefined()
		expect(options!.blindIndexFields?.ssn).toBeUndefined()
		expect(options!.blindIndexFields?.salary).toBeUndefined()
		expect(options!.trigramFields?.email).toBeUndefined()
		expect(options!.trigramFields?.ssn).toBeUndefined()
		expect(options!.trigramFields?.salary).toBeUndefined()

		// Positive: email supports equality rewrite -> email_bidx
		const emailEq = await prepareOutboundFilter(
			{ operator: EDataFilterOperator.Equal, field: { email: 'alice@example.com' }, active: true },
			encryption
		)
		expect(emailEq.operator).toBe(EDataFilterOperator.In)
		expect(emailEq.field).toHaveProperty('email_bidx')
		expect(JSON.stringify(emailEq)).not.toContain('alice@example.com')

		// Positive: name supports substring rewrite -> name_trigrams
		const nameContains = await prepareOutboundFilter(
			{ operator: EDataFilterOperator.Contains, field: { name: 'Alice' }, active: true },
			encryption
		)
		expect(JSON.stringify(nameContains)).toContain('name_trigrams')
		expect(JSON.stringify(nameContains)).not.toContain('Alice')

		// Negative: email did NOT opt into trigrams -> substring query fails closed
		await expect(
			prepareOutboundFilter(
				{ operator: EDataFilterOperator.Contains, field: { email: 'alice' }, active: true },
				encryption
			)
		).rejects.toThrow(/ERR_BIDX_UNSUPPORTED_OPERATOR|ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK/)

		// Negative: name did NOT opt into blindIndexFields -> equality query fails closed
		await expect(
			prepareOutboundFilter(
				{ operator: EDataFilterOperator.Equal, field: { name: 'Alice' }, active: true },
				encryption
			)
		).rejects.toThrow(/ERR_BIDX_UNSUPPORTED_OPERATOR|ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK/)

		// Negative: unindexed ssn and salary fail closed with zero companion tokens
		await expect(
			prepareOutboundFilter(
				{ operator: EDataFilterOperator.Equal, field: { ssn: '123-45-6789' }, active: true },
				encryption
			)
		).rejects.toThrow(/ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK/)

		await expect(
			prepareOutboundFilter(
				{ operator: EDataFilterOperator.Equal, field: { salary: '150000' }, active: true },
				encryption
			)
		).rejects.toThrow(/ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK/)
	})

	it('throws ERR_BIDX_MISSING_HMAC_KEY when string-array blindIndexFields or trigramFields lack hmacKey', async () => {
		await expect(
			buildEncryptedFilterRewriteOptions({
				enabled: true,
				key: AES_KEY,
				fields: ['email'],
				blindIndexFields: ['email']
			})
		).rejects.toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)

		await expect(
			buildEncryptedFilterRewriteOptions({
				enabled: true,
				key: AES_KEY,
				fields: ['name'],
				trigramFields: ['name']
			})
		).rejects.toThrow(/ERR_BIDX_MISSING_HMAC_KEY/)
	})

	it('respects explicit selective indexing across CAPIFlatServerDataProvider and CAPITreeServerDataProvider', async () => {
		const capturedFlat: any[] = []
		const capturedTree: any[] = []

		const encryption: IProviderEncryptionOptions = {
			enabled: true,
			key: AES_KEY,
			kid: 'selective-test-kid',
			hmacKey: HMAC_KEY,
			kdfIterations: 1000,
			fields: ['email', 'ssn'],
			blindIndexFields: ['email']
		}

		const flatProvider = new CAPIFlatServerDataProvider({
			apiUrl: '/api/flat-selective',
			encryption
		})
		await flatProvider.setAPIUrl('/api/flat-selective')
		vi.spyOn((flatProvider as any).requestProvider, 'registerRequest').mockImplementation(async (_u: any, opts: any) => {
			capturedFlat.push(opts)
			return { rows: [], rowCount: 0 }
		})

		const treeProvider = new CAPITreeServerDataProvider({
			apiUrl: '/api/tree-selective',
			encryption
		})
		await treeProvider.setAPIUrl('/api/tree-selective')
		vi.spyOn((treeProvider as any).requestProvider, 'registerRequest').mockImplementation(async (_u: any, opts: any) => {
			capturedTree.push(opts)
			return { rows: [], rowCount: 0 }
		})

		// Opted-in field rewrites cleanly on both flat and tree server providers (sent via POST JSON body by default)
		await (flatProvider as any).pageDataHandler(1, 10, {
			operator: EDataFilterOperator.Equal,
			field: { email: 'alice@example.com' },
			active: true
		}, [])
		expect(capturedFlat[0]?.method).toBe('POST')
		expect(capturedFlat[0]?.query).toBeUndefined()
		expect(capturedFlat[0]?.body?.filter?.field).toHaveProperty('email_bidx')

		await (treeProvider as any).pageDataHandler(1, 10, {
			operator: EDataFilterOperator.Equal,
			field: { email: 'alice@example.com' },
			active: true
		}, [], {
			expandedNodes: [],
			parentKey: 'parentId',
			idKey: 'id',
			paginateBy: 'flat' as any,
			expandedByDefault: false
		})
		expect(capturedTree[0]?.method).toBe('POST')
		expect(capturedTree[0]?.query).toBeUndefined()
		expect(capturedTree[0]?.body?.filter?.field).toHaveProperty('email_bidx')

		// Unindexed field fails closed on both flat and tree server providers
		await expect(
			(flatProvider as any).pageDataHandler(1, 10, {
				operator: EDataFilterOperator.Equal,
				field: { ssn: '123-45-6789' },
				active: true
			}, [])
		).rejects.toThrow(/ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK/)

		await expect(
			(treeProvider as any).pageDataHandler(1, 10, {
				operator: EDataFilterOperator.Equal,
				field: { ssn: '123-45-6789' },
				active: true
			}, [], {
				expandedNodes: [],
				parentKey: 'parentId',
				idKey: 'id',
				paginateBy: 'flat' as any,
				expandedByDefault: false
			})
		).rejects.toThrow(/ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK/)
	})

	it('suppresses search token generation when searchIndex is explicitly false even if hmacKey and field lists are set', async () => {
		const deriveSpy = vi.spyOn(CKeyManager, 'deriveBlindIndexHmacKey')

		const options = await buildEncryptedFilterRewriteOptions({
			enabled: true,
			key: AES_KEY,
			hmacKey: HMAC_KEY,
			searchIndex: false,
			fields: ['email'],
			blindIndexFields: ['email'],
			trigramFields: ['email']
		})
		expect(options).toBeNull()
		expect(deriveSpy).not.toHaveBeenCalled()
	})
})
