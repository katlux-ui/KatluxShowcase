import { describe, it, expect, beforeEach } from 'vitest'
import {
	resolveBucketsForRange
} from '#providers/EncryptionProvider/rangeBucketing'
import {
	rewriteEncryptedFilters,
	CKeyManager,
	CSearchIndex,
	type IBlindIndexKeyring
} from '#providers/EncryptionProvider'
import { EDataFilterOperator, type IDataFilter } from '#providers/types'

async function createHmacKey(secret = 'test-secret-key-material'): Promise<CryptoKey> {
	const enc = new TextEncoder()
	return crypto.subtle.importKey(
		'raw',
		enc.encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign', 'verify']
	)
}

describe('BUG-066: Searchable Encryption & Filter Rewriter Defects', () => {
	let keyring: IBlindIndexKeyring

	beforeEach(async () => {
		const keyV1 = await createHmacKey('hmac-secret-v1-2025')
		const keyV2 = await createHmacKey('hmac-secret-v2-2026')
		keyring = {
			activeKid: 'v2',
			keys: {
				v1: { key: keyV1, status: 'search-only' },
				v2: { key: keyV2, status: 'active' }
			}
		}
	})

	describe('1. Range Queries Without knownBuckets (rangeBucketing.ts)', () => {
		it('enforces sound-or-throw for stepped >= without knownBuckets (throws ERR_BUCKET_RANGE_UNBOUNDED if unbounded, returns complete set when max is provided)', () => {
			const unboundedStepped = { type: 'stepped' as const, step: 25000, min: 0, sensitivity: 'standard' as const }
			expect(() => resolveBucketsForRange('>=', 82000, unboundedStepped)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)

			const boundedStepped = { type: 'stepped' as const, step: 25000, min: 0, max: 150000, sensitivity: 'standard' as const }
			const buckets = resolveBucketsForRange('>=', 82000, boundedStepped)

			expect(buckets.size).toBe(4)
			expect(buckets.has('75000-99999')).toBe(true)
			expect(buckets.has('100000-124999')).toBe(true)
			expect(buckets.has('125000-149999')).toBe(true)
			expect(buckets.has('150000-174999')).toBe(true)
			expect(buckets.has('0-24999')).toBe(false)
			expect(buckets.has('50000-74999')).toBe(false)
		})

		it('returns non-empty matching bucket set for salary <= 50000 without knownBuckets (stepped config)', () => {
			const steppedConfig = { type: 'stepped' as const, step: 25000, min: 0, sensitivity: 'standard' as const }
			const buckets = resolveBucketsForRange('<=', 50000, steppedConfig)

			expect(buckets.size).toBeGreaterThan(0)
			expect(buckets.has('0-24999')).toBe(true)
			expect(buckets.has('25000-49999')).toBe(true)
			expect(buckets.has('50000-74999')).toBe(true)
			expect(buckets.has('75000-99999')).toBe(false)
		})

		it('returns non-empty matching bucket set for salary >= 82000 without knownBuckets (tier config)', () => {
			const tierConfig = { type: 'tier' as const, thresholds: [0, 50000, 100000, 200000], sensitivity: 'standard' as const }
			const buckets = resolveBucketsForRange('>=', 82000, tierConfig)

			expect(buckets.size).toBeGreaterThan(0)
			expect(buckets.has('50000-99999')).toBe(true)
			expect(buckets.has('100000-199999')).toBe(true)
			expect(buckets.has('>=200000')).toBe(true)
			expect(buckets.has('0-49999')).toBe(false)
			expect(buckets.has('<0')).toBe(false)
		})

		it('enforces sound-or-throw for date >= without knownBuckets (throws ERR_BUCKET_RANGE_UNBOUNDED if unbounded, returns complete set when maxDate is provided)', () => {
			const unboundedDate = { type: 'date' as const, granularity: 'quarter' as const, sensitivity: 'standard' as const }
			expect(() => resolveBucketsForRange('>=', '2026-03-15', unboundedDate)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)

			const boundedDate = { type: 'date' as const, granularity: 'quarter' as const, maxDate: '2026-12-31', sensitivity: 'standard' as const }
			const buckets = resolveBucketsForRange('>=', '2026-03-15', boundedDate)

			expect(Array.from(buckets)).toEqual(['2026-Q1', '2026-Q2', '2026-Q3', '2026-Q4'])
		})

		it('handles between queries with object value without knownBuckets', () => {
			const steppedConfig = { type: 'stepped' as const, step: 25000, min: 0, sensitivity: 'standard' as const }
			const buckets = resolveBucketsForRange('between', { min: 60000, max: 85000 }, steppedConfig)

			expect(buckets.has('50000-74999')).toBe(true)
			expect(buckets.has('75000-99999')).toBe(true)
			expect(buckets.has('0-24999')).toBe(false)
			expect(buckets.has('100000-124999')).toBe(false)
		})
	})

	describe('2. Blind Index Domain Separation (rewriteEncryptedFilters.ts)', () => {
		it('produces domain-separated tokens matching write-time computeWriteBlindIndex with field context', async () => {
			const email = 'alice@example.corp'
			const filter: IDataFilter = {
				operator: EDataFilterOperator.Equal,
				field: { email },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: { email: keyring }
			})

			const rewrittenTokens = (rewritten.filters as any).field.email_bidx
			expect(rewrittenTokens).toBeDefined()
			expect(rewrittenTokens.length).toBe(2)

			// Expected write token for active kid v2 with field 'email' and type 'eq'
			const expectedActiveToken = await CKeyManager.computeWriteBlindIndex(email, keyring, {
				field: 'email',
				type: 'eq'
			})

			expect(rewrittenTokens[0]).toBe(expectedActiveToken)

			// Verifying cross-column correlation prevention: email vs backup_email
			const backupRewritten = await rewriteEncryptedFilters({
				operator: EDataFilterOperator.Equal,
				field: { backup_email: email },
				active: true
			}, {
				blindIndexFields: { backup_email: keyring }
			})

			const backupTokens = (backupRewritten.filters as any).field.backup_email_bidx
			expect(backupTokens[0]).not.toBe(rewrittenTokens[0])
		})
	})

	describe('3. Multi-Key Trigram Rewriting (rewriteEncryptedFilters.ts)', () => {
		it('generates an OR structure across key IDs rather than a single flattened array', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.Contains,
				field: { name: 'Alice' },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				trigramFields: { name: keyring }
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.Or,
				field: expect.any(Array),
				active: true
			})

			const orBranches = (rewritten.filters as any).field
			expect(orBranches.length).toBe(2) // 2 keys in keyring

			// Each branch has contains targeting name_trigrams with its own key tokens
			expect(orBranches[0]).toMatchObject({
				operator: EDataFilterOperator.Contains,
				field: { name_trigrams: expect.any(Array) },
				active: true
			})
			expect(orBranches[1]).toMatchObject({
				operator: EDataFilterOperator.Contains,
				field: { name_trigrams: expect.any(Array) },
				active: true
			})

			// Tokens across branches should be different (different HMAC keys)
			expect(orBranches[0].field.name_trigrams).not.toEqual(orBranches[1].field.name_trigrams)
		})
	})

	describe('4. Negation Over Candidate Supersets (CSearchIndex.ts)', () => {
		it('does NOT drop valid rows under NOR compound filter (salary >= 82000)', async () => {
			const hmacSecret = 'blind-index-hmac-secret-32b-bug066'
			const index = new CSearchIndex(hmacSecret, ['salary'], {
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000, min: 0, sensitivity: 'financial', allowSensitiveBucket: true }
				}
			})

			// Row 1: salary 76000 (bucket 75000-99999). Should NOT match salary >= 82000, so NOR MUST KEEP it!
			// Row 2: salary 85000 (bucket 75000-99999). SHOULD match salary >= 82000, so NOR MUST DROP it!
			// Row 3: salary 110000 (bucket 100000-124999). SHOULD match salary >= 82000, so NOR MUST DROP it!
			const rowValid = { id: 1, salary: 76000 }
			const rowInvalid1 = { id: 2, salary: 85000 }
			const rowInvalid2 = { id: 3, salary: 110000 }

			await index.indexRows([rowValid, rowInvalid1, rowInvalid2])

			const norFilter: IDataFilter = {
				operator: EDataFilterOperator.Nor,
				field: [
					{
						operator: EDataFilterOperator.GreaterThanOrEqual,
						field: { salary: 82000 },
						active: true
					}
				],
				active: true
			}

			const evaluator = await index.createFilterEvaluator(norFilter)
			expect(evaluator).not.toBeNull()

			// rowValid (76000) must evaluate to true under NOR(salary >= 82000)
			expect(evaluator!(rowValid)).toBe(true)
			expect(evaluator!(rowInvalid1)).toBe(false)
			expect(evaluator!(rowInvalid2)).toBe(false)
		})
	})

	describe('5. Compound Dictionary Scalar Encryption (rewriteEncryptedFilters.ts)', () => {
		it('encrypts email in compound filter { email: "alice@x.com", status: { eq: "active" } }', async () => {
			const compoundShorthand: any = {
				email: 'alice@x.com',
				status: { eq: 'active' }
			}

			const rewritten = await rewriteEncryptedFilters(compoundShorthand, {
				blindIndexFields: { email: keyring }
			})

			// The rewritten filter must be an AND compound containing email_bidx, NOT email in plaintext
			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.And,
				field: expect.any(Array)
			})

			const children = (rewritten.filters as any).field
			const emailChild = children.find((c: any) => c.field && c.field.email_bidx !== undefined)
			const plaintextEmailChild = children.find((c: any) => c.field && c.field.email !== undefined)

			expect(emailChild).toBeDefined()
			expect(plaintextEmailChild).toBeUndefined()
			expect(emailChild.operator).toBe(EDataFilterOperator.In)
		})

		it('encrypts scalar fields when wrapped in { and: { email: "alice@x.com", status: { eq: "active" } } }', async () => {
			const compoundDict: any = {
				and: {
					email: 'alice@x.com',
					status: { eq: 'active' }
				}
			}

			const rewritten = await rewriteEncryptedFilters(compoundDict, {
				blindIndexFields: { email: keyring }
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.And,
				field: expect.any(Array)
			})

			const children = (rewritten.filters as any).field
			const emailChild = children.find((c: any) => c.field && c.field.email_bidx !== undefined)
			const plaintextEmailChild = children.find((c: any) => c.field && c.field.email !== undefined)

			expect(emailChild).toBeDefined()
			expect(plaintextEmailChild).toBeUndefined()
		})
	})

	describe('6. Pure Bucket Fields Rewriting (rewriteEncryptedFilters.ts)', () => {
		it('handles != on pure bucket field without dropping all buckets', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.NotEqual,
				field: { salary: 82000 },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000, sensitivity: 'financial', allowSensitiveBucket: true }
				},
				knownBuckets: {
					salary: ['0-24999', '25000-49999', '50000-74999', '75000-99999', '100000-124999']
				}
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					salary_bucket: expect.any(Array)
				},
				active: true
			})

			const buckets = (rewritten.filters as any).field.salary_bucket
			expect(buckets.length).toBeGreaterThan(0)
		})

		it('handles in on pure bucket field with array of values', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.In,
				field: { salary: [50000, 82000] },
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000, sensitivity: 'financial', allowSensitiveBucket: true }
				}
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.In,
				field: {
					salary_bucket: ['50000-74999', '75000-99999']
				},
				active: true
			})
		})
	})
})

