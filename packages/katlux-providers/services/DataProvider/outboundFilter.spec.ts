import { describe, it, expect } from 'vitest'
import { buildEncryptedFilterRewriteOptions, prepareOutboundFilter } from './outboundFilter'
import { CKeyManager } from '../EncryptionProvider/CKeyManager'
import { EDataFilterOperator, type IProviderEncryptionOptions } from '../types'

describe('outboundFilter (BUG-121)', () => {
	const AES_KEY = 'bug121-aes-encryption-key-material-32'
	const HMAC_KEY = 'bug121-hmac-blind-index-key-material!'

	const createEncryptionConfig = (): IProviderEncryptionOptions => ({
		enabled: true,
		key: AES_KEY,
		hmacKey: HMAC_KEY,
		searchIndex: true,
		fields: ['score', 'email'],
		rangeBuckets: {
			score: {
				type: 'stepped',
				step: 25000,
				min: 0,
				max: 150000
			}
		}
	})

	it('populates blindIndexFields and trigramFields alongside rangeBuckets when hmacKey is configured', async () => {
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
