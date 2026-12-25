import { describe, it, expect, vi } from 'vitest'
import { buildEncryptedFilterRewriteOptions, prepareOutboundFilter } from '#providers/DataProvider/outboundFilter'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'
import { CAPITreeServerDataProvider } from '#providers/DataProvider/CAPITreeServerDataProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { EDataFilterOperator, type IProviderEncryptionOptions } from '#providers/types'

describe('outboundFilter (BUG-121)', () => {
	const AES_KEY = 'bug121-aes-encryption-key-material-32'
	const HMAC_KEY = 'bug121-hmac-blind-index-key-material!'

	const createEncryptionConfig = (): IProviderEncryptionOptions => ({
		enabled: true,
		key: AES_KEY,
		hmacKey: HMAC_KEY,
		searchIndex: true,
		fields: ['score', 'email'],
		blindIndexFields: ['score', 'email'],
		trigramFields: ['score', 'email'],
		rangeBuckets: {
			score: {
				type: 'stepped',
				step: 25000,
				min: 0,
				max: 150000,
				sensitivity: 'standard'
			}
		}
	})

	it('populates explicitly opted-in blindIndexFields and trigramFields alongside rangeBuckets when hmacKey is configured', async () => {
		const options = await buildEncryptedFilterRewriteOptions(createEncryptionConfig())

		expect(options).not.toBeNull()
		expect(options?.rangeBuckets?.score).toBeDefined()
		expect(options?.blindIndexFields?.score).toMatchObject({ column: 'score_bidx' })
		expect(options?.trigramFields?.score).toMatchObject({ column: 'score_trigrams' })
		expect(options?.blindIndexFields?.email).toMatchObject({ column: 'email_bidx' })
		expect(options?.trigramFields?.email).toMatchObject({ column: 'email_trigrams' })
	})

	it('rewrites equality, substring, and range filters on a field configured with both hmacKey and rangeBuckets', async () => {
		const encryption = createEncryptionConfig()
		const derivedHmac = await CKeyManager.deriveBlindIndexHmacKey(HMAC_KEY)

		// 1. Equality (==) -> score_bidx
		const eqFilter = await prepareOutboundFilter(
			{
				operator: EDataFilterOperator.Equal,
				field: { score: '85000' },
				active: true
			},
			encryption
		)
		const expectedEqToken = await CKeyManager.computeBlindIndex('85000', derivedHmac, {
			field: 'score',
			type: 'eq'
		})
		expect(eqFilter.operator).toBe(EDataFilterOperator.In)
		expect(eqFilter.field).toHaveProperty('score_bidx')
		expect((eqFilter.field as Record<string, any>).score_bidx).toContain(expectedEqToken)
		expect(JSON.stringify(eqFilter)).not.toContain('85000')

		// 2. Substring (contains) -> score_trigrams
		const containsFilter = await prepareOutboundFilter(
			{
				operator: EDataFilterOperator.Contains,
				field: { score: '8500' },
				active: true
			},
			encryption
		)
		expect(JSON.stringify(containsFilter)).toContain('score_trigrams')
		expect(JSON.stringify(containsFilter)).not.toContain('8500')

		// 3. Range (>=) -> score_bucket
		const rangeFilter = await prepareOutboundFilter(
			{
				operator: EDataFilterOperator.GreaterThanOrEqual,
				field: { score: 82000 },
				active: true
			},
			encryption
		)
		expect(rangeFilter.operator).toBe(EDataFilterOperator.In)
		expect(rangeFilter.field).toHaveProperty('score_bucket')
		expect((rangeFilter.field as Record<string, any>).score_bucket).toEqual(
			expect.arrayContaining(['75000-99999', '100000-124999', '125000-149999', '150000-174999'])
		)
		expect(JSON.stringify(rangeFilter)).not.toContain('82000')
	})
})

describe('ServerDataProvider outbound filter security (BUG-104)', () => {
	const AES_KEY = 'bug104-aes-encryption-key-material-32'
	const HMAC_KEY = 'bug104-hmac-blind-index-key-material!'

	const createMockRequestProvider = () => ({
		registerRequest: vi.fn(async () => ({ rows: [], rowCount: 0 }))
	})

	it('rewrites filters with omitted active (active: undefined) on CAPIFlatServerDataProvider and CAPITreeServerDataProvider', async () => {
		const encryption: IProviderEncryptionOptions = {
			enabled: true,
			key: AES_KEY,
			kid: 'test-kid',
			hmacKey: HMAC_KEY,
			searchIndex: true,
			fields: ['ssn'],
			blindIndexFields: ['ssn']
		}

		const flatProvider = new CAPIFlatServerDataProvider({
			apiUrl: '/api/users',
			encryption
		})
		await flatProvider.setAPIUrl('/api/users')
		const flatRegisterSpy = vi
			.spyOn((flatProvider as any).requestProvider, 'registerRequest')
			.mockResolvedValue({ rows: [], rowCount: 0 })

		const treeProvider = new CAPITreeServerDataProvider({
			apiUrl: '/api/users-tree',
			encryption
		})
		await treeProvider.setAPIUrl('/api/users-tree')
		const treeRegisterSpy = vi
			.spyOn((treeProvider as any).requestProvider, 'registerRequest')
			.mockResolvedValue({ rows: [], rowCount: 0 })

		const filterWithOmittedActive = {
			operator: EDataFilterOperator.Equal,
			field: { ssn: '123-45-6789' }
		}

		await (flatProvider as any).pageDataHandler(1, 10, filterWithOmittedActive as any, [])
		expect(flatRegisterSpy).toHaveBeenCalledTimes(1)
		const flatOpts = (flatRegisterSpy.mock.calls[0] as any)[1]
		expect(flatOpts.method).toBe('POST')
		expect(flatOpts.query).toBeUndefined()
		expect(flatOpts.body.filter).toBeDefined()
		expect(flatOpts.body.filter.field).toHaveProperty('ssn_bidx')
		expect(JSON.stringify(flatOpts.body.filter)).not.toContain('123-45-6789')

		await (treeProvider as any).pageDataHandler(
			1,
			10,
			filterWithOmittedActive as any,
			[],
			{
				expandedNodes: [],
				parentKey: 'parentId',
				idKey: 'id',
				paginateBy: 'flat' as any,
				expandedByDefault: false
			}
		)
		expect(treeRegisterSpy).toHaveBeenCalledTimes(1)
		const treeOpts = (treeRegisterSpy.mock.calls[0] as any)[1]
		expect(treeOpts.method).toBe('POST')
		expect(treeOpts.query).toBeUndefined()
		expect(treeOpts.body.filter).toBeDefined()
		expect(treeOpts.body.filter.field).toHaveProperty('ssn_bidx')
		expect(JSON.stringify(treeOpts.body.filter)).not.toContain('123-45-6789')
	})

	it('refuses to send plaintext filters on encrypted fields in non-strict mode when searchable encryption is not configured', async () => {
		const flatRequestProvider = createMockRequestProvider()
		const treeRequestProvider = createMockRequestProvider()

		const nonStrictEncryption: IProviderEncryptionOptions = {
			enabled: true,
			key: AES_KEY,
			kid: 'test-kid',
			fields: ['ssn']
			// strict is omitted (non-strict), and no hmacKey / blindIndexFields / trigramFields / rangeBuckets
		}

		const flatProvider = new CAPIFlatServerDataProvider({
			apiUrl: '/api/users',
			requestProvider: flatRequestProvider as any,
			encryption: nonStrictEncryption
		} as any)
		await flatProvider.setAPIUrl('/api/users')

		const treeProvider = new CAPITreeServerDataProvider({
			apiUrl: '/api/users-tree',
			requestProvider: treeRequestProvider as any,
			encryption: nonStrictEncryption
		} as any)
		await treeProvider.setAPIUrl('/api/users-tree')

		const filter = {
			operator: EDataFilterOperator.Equal,
			field: { ssn: '123-45-6789' }
		}

		await expect((flatProvider as any).pageDataHandler(1, 10, filter as any, [])).rejects.toThrow(
			/ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK/
		)
		expect(flatRequestProvider.registerRequest).not.toHaveBeenCalled()

		await expect(
			(treeProvider as any).pageDataHandler(1, 10, filter as any, [], {
				expandedNodes: [],
				parentKey: 'parentId',
				idKey: 'id',
				paginateBy: 'flat' as any,
				expandedByDefault: false
			})
		).rejects.toThrow(/ERR_ENCRYPTED_FILTER_PLAINTEXT_LEAK/)
		expect(treeRequestProvider.registerRequest).not.toHaveBeenCalled()
	})
})
