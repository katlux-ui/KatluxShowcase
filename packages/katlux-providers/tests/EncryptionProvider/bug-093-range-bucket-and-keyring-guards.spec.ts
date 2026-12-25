import { describe, it, expect, vi } from 'vitest'
import {
	RANGE_BUCKET_POLICY,
	rangeBucketPolicy,
	SENSITIVE_RANGE_BUCKET_FIELDS,
	validateRangeBucketConfig,
	computeDateBucket,
	computeSteppedBucket,
	computeTierBucket,
	resolveBucketsForRange,
	resolveBucketsForRangeUnchecked
} from '#providers/EncryptionProvider/rangeBucketing'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { rewriteEncryptedFilters } from '#providers/EncryptionProvider/rewriteEncryptedFilters'
import { evaluateFilter } from '#providers/utils/filterLogic'
import { EDataFilterOperator, type IBlindIndexKeyring, type IDataFilter } from '#providers/types'

async function createHmacKey(secret = 'bug093-hmac-secret'): Promise<CryptoKey> {
	return crypto.subtle.importKey(
		'raw',
		new TextEncoder().encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign', 'verify']
	)
}

function collectBucketInNodes(node: any, out: Array<{ col: string; values: any[] }> = []): Array<{ col: string; values: any[] }> {
	if (!node || typeof node !== 'object') return out
	if (Array.isArray(node)) {
		node.forEach(child => collectBucketInNodes(child, out))
		return out
	}
	if (node.operator === EDataFilterOperator.In) {
		if (typeof node.field === 'string' && node.field.endsWith('_bucket') && Array.isArray(node.value)) {
			out.push({ col: node.field, values: node.value })
		} else if (node.field && typeof node.field === 'object' && !Array.isArray(node.field)) {
			for (const [k, v] of Object.entries(node.field)) {
				if (k.endsWith('_bucket') && Array.isArray(v)) {
					out.push({ col: k, values: v })
				}
			}
		}
	}
	if (node.field && typeof node.field === 'object') {
		collectBucketInNodes(node.field, out)
	}
	return out
}

describe('BUG-093: Range Bucket Soundness, Sensitive-Field Policy & Trigram Keyring Guards', () => {
	describe('1. Open-Ended Range Sound-or-Throw Contract (No Silent Truncation)', () => {
		it('throws ERR_BUCKET_RANGE_UNBOUNDED for unbounded stepped > / >= / < / <= without knownBuckets', () => {
			const noMax = { type: 'stepped' as const, step: 1000, min: 0, sensitivity: 'standard' as const }
			expect(() => resolveBucketsForRange('>', 5000, noMax)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRange('>=', 5000, noMax)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)

			const noMin = { type: 'stepped' as const, step: 1000, max: 100000, sensitivity: 'standard' as const }
			expect(() => resolveBucketsForRange('<', 5000, noMin)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRange('<=', 5000, noMin)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)

			const neither = { type: 'stepped' as const, step: 1000, sensitivity: 'standard' as const }
			expect(() => resolveBucketsForRange('>', 5000, neither)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRange('<', 5000, neither)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
		})

		it('returns complete stepped bucket sets (> 50 steps) when bounded by max/ceiling or min/floor without truncation', () => {
			const bounded = { type: 'stepped' as const, step: 25000, min: 0, max: 2_000_000, sensitivity: 'standard' as const }

			// 81 buckets total (0..80), exceeding the old 50-step silent truncation cap
			const gteZero = resolveBucketsForRange('>=', 0, bounded)
			expect(gteZero.size).toBe(81)
			expect(gteZero.has('0-24999')).toBe(true)
			expect(gteZero.has('1500000-1524999')).toBe(true)
			expect(gteZero.has('2000000-2024999')).toBe(true)

			const lteTwoMil = resolveBucketsForRange('<=', 2_000_000, { type: 'stepped', step: 25000, floor: 0, sensitivity: 'standard' })
			expect(lteTwoMil.size).toBe(81)
			expect(lteTwoMil.has('0-24999')).toBe(true)
			expect(lteTwoMil.has('2000000-2024999')).toBe(true)

			const ceilingOnly = resolveBucketsForRange('>', 50000, { type: 'stepped', step: 25000, ceiling: 1_500_000, sensitivity: 'standard' })
			expect(ceilingOnly.size).toBe(59)
			expect(ceilingOnly.has('50000-74999')).toBe(true)
			expect(ceilingOnly.has('1500000-1524999')).toBe(true)
		})

		it('throws ERR_BUCKET_RANGE_UNBOUNDED for unbounded date > / >= / < / <= without knownBuckets', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const unbounded = { type: 'date' as const, granularity: 'day' as const, sensitivity: 'standard' as const, allowNarrowGranularity: true }
			expect(() => resolveBucketsForRange('>', '2026-03-15', unbounded)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRange('>=', '2026-03-15', unbounded)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRange('<', '2026-03-15', unbounded)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRange('<=', '2026-03-15', unbounded)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			warnSpy.mockRestore()
		})

		it('returns complete date bucket sets (> 5 years and > 60 buckets) when minDate/maxDate are supplied', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			// > 60 days (180 days) with day granularity (explicitly opted in)
			const dayBounded = {
				type: 'date' as const,
				granularity: 'day' as const,
				minDate: '2026-01-01',
				maxDate: '2026-06-30',
				sensitivity: 'standard' as const,
				allowNarrowGranularity: true
			}
			const fromJan = resolveBucketsForRange('>=', '2026-01-01', dayBounded)
			expect(fromJan.size).toBe(181)
			expect(fromJan.has('2026-01-01')).toBe(true)
			expect(fromJan.has('2026-06-30')).toBe(true)

			const untilJun = resolveBucketsForRange('<=', '2026-06-30', dayBounded)
			expect(untilJun.size).toBe(181)
			expect(untilJun.has('2026-01-01')).toBe(true)
			expect(untilJun.has('2026-06-30')).toBe(true)

			// > 5 years & > 60 months (7 full years = 84 months)
			const monthBounded = {
				type: 'date' as const,
				granularity: 'month' as const,
				minDate: '2020-01-01',
				maxDate: '2026-12-31',
				sensitivity: 'standard' as const
			}
			const sevenYears = resolveBucketsForRange('>=', '2020-01-01', monthBounded)
			expect(sevenYears.size).toBe(84)
			expect(sevenYears.has('2020-01')).toBe(true)
			expect(sevenYears.has('2026-12')).toBe(true)
			warnSpy.mockRestore()
		})

		it('handles date between across > 100 buckets and quarter/week boundaries without truncation or skipping', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const h1Days = resolveBucketsForRange('between', ['2026-01-01', '2026-06-30'], {
				type: 'date',
				granularity: 'day',
				sensitivity: 'standard',
				allowNarrowGranularity: true
			})
			expect(h1Days.size).toBe(181)
			expect(h1Days.has('2026-06-30')).toBe(true)

			// Crosses end of Q1 into start of Q2 (previously skipped Q2!)
			const quarters = resolveBucketsForRange('between', ['2026-03-15', '2026-04-10'], {
				type: 'date',
				granularity: 'quarter',
				sensitivity: 'standard'
			})
			expect(Array.from(quarters)).toEqual(['2026-Q1', '2026-Q2'])

			// Sunday afternoon to Monday morning crosses ISO week boundary
			const weeks = resolveBucketsForRange('between', ['2026-04-05T15:00:00Z', '2026-04-06T01:00:00Z'], {
				type: 'date',
				granularity: 'week',
				sensitivity: 'standard',
				allowNarrowGranularity: true
			})
			expect(weeks.size).toBe(2)
			expect(weeks.has('2026-W14')).toBe(true)
			expect(weeks.has('2026-W15')).toBe(true)
			warnSpy.mockRestore()
		})
	})

	describe('2. != and nin (Scalar & Array) on Bucket-Only Stepped, Tier & Date Fields', () => {
		const steppedUnbounded = { type: 'stepped' as const, step: 1000, sensitivity: 'standard' as const }
		const steppedBounded = { type: 'stepped' as const, step: 1000, min: 0, max: 4000, sensitivity: 'standard' as const }
		const tierConfig = { type: 'tier' as const, thresholds: [0, 1000, 5000], sensitivity: 'standard' as const }
		const dateUnbounded = { type: 'date' as const, granularity: 'month' as const, sensitivity: 'standard' as const }
		const dateBounded = { type: 'date' as const, granularity: 'month' as const, minDate: '2026-01-01', maxDate: '2026-03-31', sensitivity: 'standard' as const }

		it('resolves != and nin (scalar and array) to all buckets in resolveBucketsForRangeUnchecked when bounded or knownBuckets supplied', () => {
			// Unbounded without knownBuckets throws ERR_BUCKET_RANGE_UNBOUNDED
			expect(() => resolveBucketsForRangeUnchecked('!=', 1500, steppedUnbounded)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRangeUnchecked('nin', [1500, 2500], steppedUnbounded)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRangeUnchecked('!=', '2026-02-01', dateUnbounded)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRangeUnchecked('nin', ['2026-02-01'], dateUnbounded)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)

			// Bounded stepped without knownBuckets -> all 5 buckets
			for (const [op, val] of [['!=', 1500], ['nin', 1500], ['nin', [1500, 2500]]] as const) {
				const res = resolveBucketsForRangeUnchecked(op, val, steppedBounded)
				expect(Array.from(res)).toEqual(['0-999', '1000-1999', '2000-2999', '3000-3999', '4000-4999'])
			}

			// Bounded date without knownBuckets -> all 3 months
			for (const [op, val] of [['!=', '2026-02-10'], ['nin', '2026-02-10'], ['nin', ['2026-01-10', '2026-03-10']]] as const) {
				const res = resolveBucketsForRangeUnchecked(op, val, dateBounded)
				expect(Array.from(res)).toEqual(['2026-01', '2026-02', '2026-03'])
			}

			// Tier without knownBuckets -> all 4 tier buckets
			for (const [op, val] of [['!=', 1500], ['nin', 1500], ['nin', [500, 6000]]] as const) {
				const res = resolveBucketsForRangeUnchecked(op, val, tierConfig)
				expect(Array.from(res)).toEqual(['<0', '0-999', '1000-4999', '>=5000'])
			}

			// With knownBuckets -> all known buckets for stepped, tier, and date
			const knownStepped = ['0-999', '10000-10999']
			expect(Array.from(resolveBucketsForRangeUnchecked('!=', 500, steppedUnbounded, knownStepped))).toEqual(knownStepped)
			expect(Array.from(resolveBucketsForRangeUnchecked('nin', [500, 10500], steppedUnbounded, knownStepped))).toEqual(knownStepped)

			const knownDate = ['2024-01', '2026-03']
			expect(Array.from(resolveBucketsForRangeUnchecked('!=', '2026-03-01', dateUnbounded, knownDate))).toEqual(knownDate)
			expect(Array.from(resolveBucketsForRangeUnchecked('nin', ['2024-01-01', '2026-03-01'], dateUnbounded, knownDate))).toEqual(knownDate)
		})

		it('rewrites != and nin (scalar and array) on bucket-only fields without ever producing IN [] or throwing unsupported', async () => {
			for (const op of [EDataFilterOperator.NotEqual, EDataFilterOperator.NotIn]) {
				for (const val of [1500, [1500, 2500]]) {
					// Unbounded stepped without knownBuckets -> no server predicate (empty AND tautology)
					const resUnbounded = await rewriteEncryptedFilters(
						{ operator: op, field: { amount: val }, active: true },
						{ rangeBuckets: { amount: steppedUnbounded } }
					)
					expect(collectBucketInNodes(resUnbounded.filters)).toEqual([])
					expect(resUnbounded.filters).toEqual({ operator: EDataFilterOperator.And, field: [], active: true })

					// Bounded stepped without knownBuckets -> all buckets
					const resBounded = await rewriteEncryptedFilters(
						{ operator: op, field: { amount: val }, active: true },
						{ rangeBuckets: { amount: steppedBounded } }
					)
					expect(collectBucketInNodes(resBounded.filters)).toEqual([
						{ col: 'amount_bucket', values: ['0-999', '1000-1999', '2000-2999', '3000-3999', '4000-4999'] }
					])

					// With knownBuckets -> all known buckets
					const resKnown = await rewriteEncryptedFilters(
						{ operator: op, field: { amount: val }, active: true },
						{
							rangeBuckets: { amount: steppedUnbounded },
							knownBuckets: { amount: ['0-999', '2000-2999'] }
						}
					)
					expect(collectBucketInNodes(resKnown.filters)).toEqual([
						{ col: 'amount_bucket', values: ['0-999', '2000-2999'] }
					])

					// Tier without knownBuckets -> all tier buckets
					const resTier = await rewriteEncryptedFilters(
						{ operator: op, field: { amount: val }, active: true },
						{ rangeBuckets: { amount: tierConfig } }
					)
					expect(collectBucketInNodes(resTier.filters)).toEqual([
						{ col: 'amount_bucket', values: ['<0', '0-999', '1000-4999', '>=5000'] }
					])
				}

				for (const dateVal of ['2026-02-15', ['2026-01-15', '2026-03-15']]) {
					const resDateUnbounded = await rewriteEncryptedFilters(
						{ operator: op, field: { createdAt: dateVal }, active: true },
						{ rangeBuckets: { createdAt: dateUnbounded } }
					)
					expect(collectBucketInNodes(resDateUnbounded.filters)).toEqual([])
					expect(resDateUnbounded.filters).toEqual({ operator: EDataFilterOperator.And, field: [], active: true })

					const resDateKnown = await rewriteEncryptedFilters(
						{ operator: op, field: { createdAt: dateVal }, active: true },
						{
							rangeBuckets: { createdAt: dateUnbounded },
							knownBuckets: { createdAt: ['2026-01', '2026-02', '2026-03'] }
						}
					)
					expect(collectBucketInNodes(resDateKnown.filters)).toEqual([
						{ col: 'createdAt_bucket', values: ['2026-01', '2026-02', '2026-03'] }
					])
				}
			}

			// Verify OR-branch soundness when no server predicate is emitted for unbounded !=
			const orRewritten = await rewriteEncryptedFilters(
				{
					operator: EDataFilterOperator.Or,
					field: [
						{ operator: EDataFilterOperator.Equal, field: { department: 'Eng' }, active: true },
						{ operator: EDataFilterOperator.NotEqual, field: { amount: 500 }, active: true }
					],
					active: true
				},
				{ rangeBuckets: { amount: steppedUnbounded } }
			)
			expect(evaluateFilter(orRewritten.filters as IDataFilter, { department: 'Sales', amount_bucket: '0-999' })).toBe(true)
		})

		it('invariant: rewriteEncryptedFilters never produces IN [] on a bucket column for satisfiable filters', async () => {
			const scenarios: Array<{ filter: IDataFilter; options: any }> = [
				{
					filter: { operator: EDataFilterOperator.Equal, field: { amount: 1500 }, active: true },
					options: { rangeBuckets: { amount: steppedUnbounded } }
				},
				{
					filter: { operator: EDataFilterOperator.In, field: { amount: 1500 }, active: true },
					options: { rangeBuckets: { amount: steppedUnbounded } }
				},
				{
					filter: { operator: EDataFilterOperator.In, field: { amount: [500, 1500] }, active: true },
					options: { rangeBuckets: { amount: steppedUnbounded } }
				},
				{
					filter: { operator: EDataFilterOperator.Between, field: { amount: [500, 2500] }, active: true },
					options: { rangeBuckets: { amount: steppedUnbounded } }
				},
				{
					filter: { operator: EDataFilterOperator.GreaterThan, field: { amount: 1500 }, active: true },
					options: { rangeBuckets: { amount: steppedBounded } }
				},
				{
					filter: { operator: EDataFilterOperator.LessThanOrEqual, field: { amount: 1500 }, active: true },
					options: { rangeBuckets: { amount: steppedBounded } }
				},
				{
					filter: { operator: EDataFilterOperator.NotEqual, field: { amount: 1500 }, active: true },
					options: { rangeBuckets: { amount: steppedUnbounded } }
				},
				{
					filter: { operator: EDataFilterOperator.NotIn, field: { amount: [1500, 2500] }, active: true },
					options: { rangeBuckets: { amount: steppedUnbounded } }
				},
				{
					filter: { operator: EDataFilterOperator.Equal, field: { createdAt: '2026-03-15' }, active: true },
					options: { rangeBuckets: { createdAt: dateUnbounded } }
				},
				{
					filter: { operator: EDataFilterOperator.NotEqual, field: { createdAt: '2026-03-15' }, active: true },
					options: { rangeBuckets: { createdAt: dateUnbounded } }
				},
				{
					filter: { operator: EDataFilterOperator.NotIn, field: { createdAt: ['2026-02-01', '2026-03-01'] }, active: true },
					options: { rangeBuckets: { createdAt: dateBounded } }
				},
				{
					filter: { operator: EDataFilterOperator.Between, field: { createdAt: ['2026-01-01', '2026-03-31'] }, active: true },
					options: { rangeBuckets: { createdAt: dateUnbounded } }
				}
			]

			for (const { filter, options } of scenarios) {
				const rewritten = await rewriteEncryptedFilters(filter, options)
				const bucketNodes = collectBucketInNodes(rewritten.filters)
				for (const node of bucketNodes) {
					expect(node.values.length).toBeGreaterThan(0)
				}
			}
		})
	})

	describe('3. Trigram Keyring Missing-Key Guard (ERR_BIDX_KEYRING_INVALID)', () => {
		it('throws ERR_BIDX_KEYRING_INVALID in rewriteEncryptedFilters when a search-only kid lacks a key (never emits contains [])', async () => {
			const activeKey = await createHmacKey('active-secret')
			const brokenKeyring: IBlindIndexKeyring = {
				activeKid: 'k2',
				keys: {
					k1: { key: undefined as any, status: 'search-only' },
					k2: { key: activeKey, status: 'active' }
				}
			}

			expect(() => CKeyManager.validateBlindIndexKeyring(brokenKeyring)).toThrow(/ERR_BIDX_KEYRING_INVALID/)

			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: 'Elena' }, active: true },
					{ trigramFields: { name: brokenKeyring } }
				)
			).rejects.toThrow(/ERR_BIDX_KEYRING_INVALID/)
		})

		it('throws ERR_BIDX_KEYRING_INVALID when search-only key is non-HMAC or activeKid key is missing', async () => {
			const aesKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt', 'decrypt'])
			const activeKey = await createHmacKey('active-secret')

			const nonHmacSearchOnly: IBlindIndexKeyring = {
				activeKid: 'k2',
				keys: {
					k1: { key: aesKey, status: 'search-only' },
					k2: { key: activeKey, status: 'active' }
				}
			}

			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: 'Elena' }, active: true },
					{ trigramFields: { name: nonHmacSearchOnly } }
				)
			).rejects.toThrow(/ERR_BIDX_KEYRING_INVALID/)

			const missingActiveKeyObj: IBlindIndexKeyring = {
				activeKid: 'k1',
				keys: {
					k1: { key: null as any, status: 'active' }
				}
			}
			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Contains, field: { name: 'Elena' }, active: true },
					{ trigramFields: { name: missingActiveKeyObj } }
				)
			).rejects.toThrow(/ERR_BIDX_KEYRING_INVALID/)
		})

		it('succeeds cleanly for valid active + search-only trigram keyring and excludes retired keys', async () => {
			const k1 = await createHmacKey('k1-secret')
			const k2 = await createHmacKey('k2-secret')
			const kRetired = await createHmacKey('retired-secret')

			const validKeyring: IBlindIndexKeyring = {
				activeKid: 'k2',
				keys: {
					k1: { key: k1, status: 'search-only' },
					k2: { key: k2, status: 'active' },
					k0: { key: kRetired, status: 'retired' }
				}
			}

			const rewritten = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Contains, field: { name: 'Elena' }, active: true },
				{ trigramFields: { name: validKeyring } }
			)

			expect((rewritten.filters as any).operator).toBe(EDataFilterOperator.Or)
			const branches = (rewritten.filters as any).field
			expect(branches).toHaveLength(2)
			expect(branches[0].field.name_trigrams.length).toBeGreaterThan(0)
			expect(branches[1].field.name_trigrams.length).toBeGreaterThan(0)
		})
	})

	describe('4. Sensitive-Field Leakage Policy & Per-Class Floors (rangeBucketPolicy)', () => {
		it('exposes rangeBucketPolicy with per-class floors and rejects sensitive fields by default across all entry points', async () => {
			expect(rangeBucketPolicy).toBe(RANGE_BUCKET_POLICY)
			expect(RANGE_BUCKET_POLICY.classes.financial.minStep).toBe(10_000)
			expect(RANGE_BUCKET_POLICY.classes.identifier.minStep).toBe(1_000_000)
			expect(RANGE_BUCKET_POLICY.classes.age.minStep).toBe(10)
			expect(RANGE_BUCKET_POLICY.classes.sensitiveDate.allowedGranularities).toEqual(['year', 'quarter'])

			// All sensitive fields throw ERR_RANGE_BUCKET_SENSITIVE_FIELD by default
			for (const f of SENSITIVE_RANGE_BUCKET_FIELDS) {
				const cfg = ['birthDate', 'dateOfBirth', 'dob'].includes(f)
					? ({ type: 'date', granularity: 'year' } as const)
					: ({ type: 'stepped', step: 1_000_000 } as const)
				expect(() => validateRangeBucketConfig(cfg, f)).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			}

			// Nested paths and snake_case aliases are also caught
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 25000 }, 'employee.salary')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() => validateRangeBucketConfig({ type: 'date', granularity: 'year' }, 'birth_date')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)

			// Non-sensitive fields containing 'age' as a substring are NOT falsely blocked when classified as standard
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 100, sensitivity: 'standard' }, 'page')).not.toThrow()
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 100, sensitivity: 'standard' }, 'stage')).not.toThrow()

			// Direct entry points enforce field-name checks
			expect(() => computeSteppedBucket(80000, 25000, 0, { fieldName: 'salary' })).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() => computeSteppedBucket(80000, 25000, 0, 'salary')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() => computeTierBucket(80000, [50000], { fieldName: 'salary' })).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() => computeTierBucket(80000, [0, 25000, 50000], 'salary')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() => computeDateBucket('1990-05-12', 'year', 'dob')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() => computeDateBucket('1990-05-12', 'month', { fieldName: 'birthDate' })).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() =>
				resolveBucketsForRange('>=', 50000, { type: 'tier', thresholds: [0, 25000, 50000] }, undefined, 'salary')
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)

			// rewriteEncryptedFilters options.fields also validates sensitive fields
			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.GreaterThan, field: { salary: 50000 }, active: true },
					{ fields: { salary: { rangeBucket: { type: 'tier', thresholds: [0, 25000, 50000] } } } }
				)
			).rejects.toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
		})

		it('enforces per-class numeric and date floors even when allowSensitiveBucket: true is passed', () => {
			// Financial floor (10,000): 100 or 5000 or minStep: 100 still fails
			expect(() =>
				computeSteppedBucket(50000, 100, 0, 'salary', { sensitivity: 'financial', allowSensitiveBucket: true })
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				computeSteppedBucket(50000, 5000, 0, 'income', { sensitivity: 'financial', allowSensitiveBucket: true, minStep: 100 })
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				computeTierBucket(50000, [0, 1000, 2000], 'salary', { sensitivity: 'financial', allowSensitiveBucket: true })
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Identifier floor (1,000,000): step 10,000 fails
			expect(() =>
				computeSteppedBucket(123456789, 10000, 0, 'ssn', { sensitivity: 'identifier', allowSensitiveBucket: true })
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Age floor (10): step 5 (even with minStep: 5) fails
			expect(() =>
				computeSteppedBucket(32, 5, 0, 'age', { sensitivity: 'age', allowSensitiveBucket: true, minStep: 5 })
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Sensitive date granularity floor ('year' or 'quarter'): 'month', 'week', 'day' fail
			expect(() =>
				computeDateBucket('1990-05-12', 'month', 'dob', { sensitivity: 'sensitiveDate', allowSensitiveBucket: true })
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				computeDateBucket('1990-05-12', 'week', 'birthDate', { sensitivity: 'sensitiveDate', allowSensitiveBucket: true })
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				computeDateBucket('1990-05-12', 'day', 'dateOfBirth', { sensitivity: 'sensitiveDate', allowSensitiveBucket: true })
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Positive: meeting per-class floors with allowSensitiveBucket: true succeeds cleanly with zero warnings
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			expect(computeSteppedBucket(50000, 10000, 0, 'salary', { sensitivity: 'financial', allowSensitiveBucket: true })).toBe('50000-59999')
			expect(computeTierBucket(50000, [0, 25000, 50000], 'salary', { sensitivity: 'financial', allowSensitiveBucket: true })).toBe('>=50000')
			expect(computeSteppedBucket(123456789, 1_000_000, 0, 'ssn', { sensitivity: 'identifier', allowSensitiveBucket: true })).toBe('123000000-123999999')
			expect(computeSteppedBucket(32, 10, 0, 'age', { sensitivity: 'age', allowSensitiveBucket: true })).toBe('30-39')
			expect(computeDateBucket('1990-05-12', 'year', 'dob', { sensitivity: 'sensitiveDate', allowSensitiveBucket: true })).toBe('1990')
			expect(computeDateBucket('1990-05-12', 'quarter', 'dob', { sensitivity: 'sensitiveDate', allowSensitiveBucket: true })).toBe('1990-Q2')
			expect(warnSpy).not.toHaveBeenCalled()
			warnSpy.mockRestore()
		})
	})
})

