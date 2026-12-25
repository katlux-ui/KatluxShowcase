import { describe, it, expect, vi, beforeEach } from 'vitest'
import { EDataFilterOperator } from '../../services/types'
import type { IBlindIndexKeyring } from '../../services/EncryptionProvider/types'
import {
	DEFAULT_MIN_BUCKET_STEP,
	SENSITIVE_RANGE_BUCKET_FIELDS,
	validateRangeBucketConfig,
	parseDateValue,
	parseNumericValue,
	computeDateBucket,
	getDateBucketRange,
	computeSteppedBucket,
	getSteppedBucketRange,
	computeTierBucket,
	getTierBucketRange,
	computeRangeBucketUnchecked,
	computeRangeBucket,
	getRangeBucketRange,
	compareSteppedBuckets,
	compareRangeBuckets,
	isIntervalMatchingOperator,
	isIntervalFullyMatchingOperator,
	resolveBucketsForRangeUnchecked,
	resolveBucketsForRange
} from '../../services/EncryptionProvider/rangeBucketing'
import { rewriteEncryptedFilters } from '../../services/EncryptionProvider/rewriteEncryptedFilters'

async function makeKeyring(activeKid = 'k1', extraKids: Record<string, 'search-only' | 'retired'> = {}): Promise<IBlindIndexKeyring> {
	const genHmac = () => crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, true, ['sign', 'verify'])
	const key1 = await genHmac()
	const keys: IBlindIndexKeyring['keys'] = {
		[activeKid]: { key: key1, status: 'active' }
	}
	for (const [kid, status] of Object.entries(extraKids)) {
		keys[kid] = { key: await genHmac(), status }
	}
	return { activeKid, keys }
}

describe('rangeBucketing — branch coverage', () => {
	beforeEach(() => {
		vi.restoreAllMocks()
	})

	describe('parseDateValue', () => {
		it('handles null, undefined, empty, and non-date primitives', () => {
			expect(parseDateValue(null)).toBeNull()
			expect(parseDateValue(undefined)).toBeNull()
			expect(parseDateValue('')).toBeNull()
			expect(parseDateValue('   ')).toBeNull()
			expect(parseDateValue({})).toBeNull()
			expect(parseDateValue(true)).toBeNull()
		})

		it('handles Date instances (valid and invalid)', () => {
			const d = new Date('2024-03-15T12:00:00Z')
			expect(parseDateValue(d)).toBe(d)
			expect(parseDateValue(new Date('invalid'))).toBeNull()
		})

		it('handles numeric timestamps in seconds, milliseconds, negative ms, and non-finite', () => {
			expect(parseDateValue(NaN)).toBeNull()
			expect(parseDateValue(Infinity)).toBeNull()
			// Seconds (< 1e10)
			expect(parseDateValue(1700000000)?.toISOString()).toBe('2023-11-14T22:13:20.000Z')
			// Milliseconds (>= 1e10)
			expect(parseDateValue(1700000000000)?.toISOString()).toBe('2023-11-14T22:13:20.000Z')
			// Negative pre-1973 ms
			expect(parseDateValue(-315619200000)?.getUTCFullYear()).toBe(1960)
		})

		it('handles naive ISO/SQL strings, explicit TZ strings, UTC-anchored strings, and invalid strings', () => {
			expect(parseDateValue('2024-05-15')?.toISOString()).toBe('2024-05-15T00:00:00.000Z')
			expect(parseDateValue('2024/05/15 01:02:03.45')?.toISOString()).toBe('2024-05-15T01:02:03.450Z')
			expect(parseDateValue('2024-05-15T01:02:03Z')?.toISOString()).toBe('2024-05-15T01:02:03.000Z')
			expect(parseDateValue('2024-05-15T03:00:00+03:00')?.toISOString()).toBe('2024-05-15T00:00:00.000Z')
			expect(parseDateValue('May 15, 2024 00:30:00')?.toISOString()).toBe('2024-05-15T00:30:00.000Z')
			expect(parseDateValue('not-a-date-at-all')).toBeNull()
		})
	})

	describe('parseNumericValue', () => {
		it('handles numbers, formatted strings, empty, and invalid values', () => {
			expect(parseNumericValue(null)).toBeNull()
			expect(parseNumericValue(undefined)).toBeNull()
			expect(parseNumericValue('')).toBeNull()
			expect(parseNumericValue(NaN)).toBeNull()
			expect(parseNumericValue(42.5)).toBe(42.5)
			expect(parseNumericValue('$1,234.50')).toBe(1234.5)
			expect(parseNumericValue('abc')).toBeNull()
			expect(parseNumericValue('---')).toBeNull()
			expect(parseNumericValue({})).toBeNull()
		})
	})

	describe('computeDateBucket & getDateBucketRange', () => {
		it('computes all date granularities and default fallback', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const d = '2024-05-15T10:00:00Z'
			expect(computeDateBucket(d, 'year', { sensitivity: 'standard' })).toBe('2024')
			expect(computeDateBucket(d, 'quarter', { sensitivity: 'standard' })).toBe('2024-Q2')
			expect(computeDateBucket(d, 'month', { sensitivity: 'standard' })).toBe('2024-05')
			expect(computeDateBucket(d, 'week', { sensitivity: 'standard', allowNarrowGranularity: true })).toBe('2024-W20')
			expect(computeDateBucket(d, 'day', { sensitivity: 'standard', allowNarrowGranularity: true })).toBe('2024-05-15')
			expect(computeDateBucket(d, 'unknown' as any, { sensitivity: 'standard' })).toBe('2024-05')
			expect(computeDateBucket('invalid', 'month', { sensitivity: 'standard' })).toBeUndefined()
			warnSpy.mockRestore()
		})

		it('validates sensitive date fields when fieldName or options are passed', () => {
			expect(() => computeDateBucket('2024-05-15', 'month', 'birthDate')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() =>
				computeDateBucket('2024-05-15', 'month', { fieldName: 'birthDate', sensitivity: 'sensitiveDate', allowSensitiveBucket: true })
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			expect(
				computeDateBucket('2024-05-15', 'month', {
					fieldName: 'birthDate',
					sensitivity: 'sensitiveDate',
					allowSensitiveBucket: true,
					allowNarrowGranularity: true
				})
			).toBe('2024-05')
			expect(warnSpy).toHaveBeenCalled()
		})

		it('resolves getDateBucketRange for all granularities and invalid inputs', () => {
			expect(getDateBucketRange('', 'month')).toBeNull()
			expect(getDateBucketRange(null as any, 'month')).toBeNull()
			expect(getDateBucketRange('2024', 'year')).toEqual({
				min: Date.UTC(2024, 0, 1, 0, 0, 0, 0),
				max: Date.UTC(2024, 11, 31, 23, 59, 59, 999)
			})
			expect(getDateBucketRange('2024-Q2', 'quarter')).toEqual({
				min: Date.UTC(2024, 3, 1, 0, 0, 0, 0),
				max: Date.UTC(2024, 6, 1, 0, 0, 0, 0) - 1
			})
			expect(getDateBucketRange('2024-05', 'month')).toEqual({
				min: Date.UTC(2024, 4, 1, 0, 0, 0, 0),
				max: Date.UTC(2024, 5, 1, 0, 0, 0, 0) - 1
			})
			const weekRange = getDateBucketRange('2024-W20', 'week')
			expect(weekRange).not.toBeNull()
			expect(weekRange!.max - weekRange!.min).toBe(7 * 86400000 - 1)
			expect(getDateBucketRange('2024-05-15', 'day')).toEqual({
				min: Date.UTC(2024, 4, 15, 0, 0, 0, 0),
				max: Date.UTC(2024, 4, 15, 0, 0, 0, 0) + 86400000 - 1
			})
			expect(getDateBucketRange('invalid-key', 'unknown' as any)).toBeNull()
		})
	})

	describe('stepped & tier bucketing + validation', () => {
		it('enforces sensitive field and step floor rules', () => {
			expect(SENSITIVE_RANGE_BUCKET_FIELDS).toContain('salary')
			expect(DEFAULT_MIN_BUCKET_STEP).toBe(100)

			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 0, sensitivity: 'standard' }, 'price')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 1, sensitivity: 'standard' }, 'price')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 50, sensitivity: 'standard' }, 'price')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 10000 }, 'salary')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 500, sensitivity: 'financial', allowSensitiveBucket: true }, 'salary')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			expect(computeSteppedBucket(250, 50, 0, 'price', { sensitivity: 'standard', allowNarrowStep: true })).toBe('250-299')
			expect(warnSpy).toHaveBeenCalled()

			expect(getSteppedBucketRange('100-199')).toEqual({ min: 100, max: 200 })
			expect(getSteppedBucketRange('100-199', 100)).toEqual({ min: 100, max: 200 })
			expect(getSteppedBucketRange('bad')).toBeNull()
			expect(getSteppedBucketRange('')).toBeNull()
		})

		it('computes and validates tier/threshold buckets', () => {
			expect(() =>
				validateRangeBucketConfig({ type: 'tier', thresholds: [0, 50], sensitivity: 'standard' }, 'price')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			expect(computeTierBucket(-5, [0, 50], 'price', { sensitivity: 'standard', allowNarrowStep: true })).toBe('<0')
			expect(warnSpy).toHaveBeenCalled()

			expect(computeTierBucket(150, [200, 100], { sensitivity: 'standard' })).toBe('100-199')
			expect(computeTierBucket(250, [200, 100], { sensitivity: 'standard' })).toBe('>=200')
			expect(computeTierBucket('bad', [100, 200], { sensitivity: 'standard' })).toBeUndefined()

			expect(getTierBucketRange('<100', [100, 200])).toEqual({ min: -Infinity, max: 100 })
			expect(getTierBucketRange('>=200', [100, 200])).toEqual({ min: 200, max: Infinity })
			expect(getTierBucketRange('100-199', [100, 200])).toEqual({ min: 100, max: 200 })
			expect(getTierBucketRange('bad', [100, 200])).toBeNull()
			expect(getTierBucketRange('100-199', [])).toBeNull()
		})

		it('handles computeRangeBucketUnchecked, computeRangeBucket, getRangeBucketRange, and comparators', () => {
			expect(computeRangeBucketUnchecked(10, null as any)).toBeUndefined()
			expect(computeRangeBucketUnchecked(10, { type: 'unknown' } as any)).toBeUndefined()
			expect(computeRangeBucket(10, null as any)).toBeUndefined()
			expect(getRangeBucketRange('', { type: 'stepped', step: 100 })).toBeNull()
			expect(getRangeBucketRange('100-199', { type: 'unknown' } as any)).toBeNull()

			expect(compareSteppedBuckets('100-199', '100-199')).toBe(0)
			expect(compareSteppedBuckets('100-199', '200-299')).toBe(-1)
			expect(compareSteppedBuckets('200-299', '100-199')).toBe(1)
			expect(compareSteppedBuckets('100-199', 'invalid')).toBe(-1)
			expect(compareSteppedBuckets('invalid', '100-199')).toBe(1)
			expect(compareSteppedBuckets('a', 'b')).toBe(-1)

			expect(compareRangeBuckets(5, 5)).toBe(0)
			expect(compareRangeBuckets(5, 10)).toBe(-1)
			expect(compareRangeBuckets('2024-01', '2024-02', { type: 'date', granularity: 'month' })).toBe(-1)
			expect(compareRangeBuckets('100-199', '200-299')).toBe(-1)
			expect(compareRangeBuckets('a', 1 as any)).toBe(0)
		})
	})

	describe('isIntervalMatchingOperator & isIntervalFullyMatchingOperator', () => {
		const interval = { min: 100, max: 200 }

		it('evaluates isIntervalMatchingOperator across all operators', () => {
			expect(isIntervalMatchingOperator(interval, EDataFilterOperator.NotEqual, 150, false)).toBe(true)
			expect(isIntervalMatchingOperator(interval, EDataFilterOperator.Between, [150, 250], false)).toBe(true)
			expect(isIntervalMatchingOperator(interval, 'between', { min: 250, max: 300 }, false)).toBe(false)
			expect(isIntervalMatchingOperator(interval, 'between', { gte: 150 }, false)).toBe(true)
			expect(isIntervalMatchingOperator(interval, 'between', { lte: 50 }, false)).toBe(false)
			expect(isIntervalMatchingOperator(interval, 'between', { a: 120, b: 180 }, false)).toBe(true)
			expect(isIntervalMatchingOperator(interval, 'between', {}, false)).toBe(true)

			expect(isIntervalMatchingOperator(interval, EDataFilterOperator.In, [50, 150], false)).toBe(true)
			expect(isIntervalMatchingOperator(interval, 'in', new Set([50, 250]), false)).toBe(false)
			expect(isIntervalMatchingOperator(interval, 'in', 150, false)).toBe(true)

			expect(isIntervalMatchingOperator(interval, 'gt', 199, false)).toBe(true)
			expect(isIntervalMatchingOperator(interval, 'gte', 200, false)).toBe(true)
			expect(isIntervalMatchingOperator(interval, 'lt', 101, false)).toBe(true)
			expect(isIntervalMatchingOperator(interval, 'lte', 100, false)).toBe(true)
			expect(isIntervalMatchingOperator(interval, 'eq', 150, false)).toBe(true)
			expect(isIntervalMatchingOperator(interval, 'eq', 'unparseable', false)).toBe(true)
			expect(isIntervalMatchingOperator(interval, 'customOp', 150, false)).toBe(true)
		})

		it('evaluates isIntervalFullyMatchingOperator across all operators', () => {
			expect(isIntervalFullyMatchingOperator(interval, 'between', [100, 200], false)).toBe(true)
			expect(isIntervalFullyMatchingOperator(interval, 'between', [150, 200], false)).toBe(false)
			expect(isIntervalFullyMatchingOperator(interval, 'between', { min: 100 }, false)).toBe(false)
			expect(isIntervalFullyMatchingOperator(interval, 'gt', 99, false)).toBe(true)
			expect(isIntervalFullyMatchingOperator(interval, 'gte', 100, false)).toBe(true)
			expect(isIntervalFullyMatchingOperator(interval, 'lt', 201, false)).toBe(true)
			expect(isIntervalFullyMatchingOperator(interval, 'lte', 200, false)).toBe(true)
			expect(isIntervalFullyMatchingOperator({ min: 150, max: 150 }, 'eq', 150, false)).toBe(true)
			expect(isIntervalFullyMatchingOperator(interval, 'eq', 'bad', false)).toBe(false)
			expect(isIntervalFullyMatchingOperator(interval, 'customOp', 150, false)).toBe(false)
		})
	})

	describe('resolveBucketsForRangeUnchecked & resolveBucketsForRange', () => {
		it('resolves with knownBuckets and tier configs', () => {
			const steppedCfg = { type: 'stepped' as const, step: 100 }
			expect(
				Array.from(resolveBucketsForRangeUnchecked('gte', 150, steppedCfg, ['0-99', '100-199', '200-299', 'bad']))
			).toEqual(['100-199', '200-299'])

			const tierCfg = { type: 'tier' as const, thresholds: [100, 300] }
			expect(Array.from(resolveBucketsForRangeUnchecked('lt', 150, tierCfg))).toEqual(['<100', '100-299'])
			expect(Array.from(resolveBucketsForRangeUnchecked('lt', 150, { type: 'tier', thresholds: [] }))).toEqual([])
		})

		it('resolves stepped ranges without knownBuckets and throws on unbounded queries', () => {
			const bounded = { type: 'stepped' as const, step: 100, min: 0, max: 300 }
			expect(Array.from(resolveBucketsForRangeUnchecked('==', 150, bounded))).toEqual(['100-199'])
			expect(Array.from(resolveBucketsForRangeUnchecked('in', new Set([50, 250]), bounded))).toEqual(['0-99', '200-299'])
			expect(Array.from(resolveBucketsForRangeUnchecked('in', 150, bounded))).toEqual(['100-199'])
			expect(Array.from(resolveBucketsForRangeUnchecked('between', [50, 250], bounded))).toEqual(['0-99', '100-199', '200-299'])
			expect(Array.from(resolveBucketsForRangeUnchecked('between', { min: 150 }, bounded))).toEqual(['100-199', '200-299', '300-399'])
			expect(Array.from(resolveBucketsForRangeUnchecked('between', { max: 150 }, bounded))).toEqual(['0-99', '100-199'])
			expect(Array.from(resolveBucketsForRangeUnchecked('!=', 150, bounded))).toEqual(['0-99', '100-199', '200-299', '300-399'])
			expect(Array.from(resolveBucketsForRangeUnchecked('gt', 150, bounded))).toEqual(['100-199', '200-299', '300-399'])
			expect(Array.from(resolveBucketsForRangeUnchecked('lt', 150, bounded))).toEqual(['0-99', '100-199'])

			const unbounded = { type: 'stepped' as const, step: 100 }
			expect(() => resolveBucketsForRangeUnchecked('gt', 150, unbounded)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRangeUnchecked('lt', 150, unbounded)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRangeUnchecked('!=', 150, unbounded)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRangeUnchecked('between', {}, unbounded)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRangeUnchecked('gt', 'bad', bounded)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() =>
				resolveBucketsForRangeUnchecked('between', [0, 20_000_000], unbounded)
			).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
		})

		it('resolves date ranges without knownBuckets and throws on unbounded queries', () => {
			const boundedDate = {
				type: 'date' as const,
				granularity: 'month' as const,
				minDate: '2024-01-01',
				maxDate: '2024-03-31'
			}
			expect(Array.from(resolveBucketsForRangeUnchecked('between', ['2024-01-15', '2024-02-15'], boundedDate))).toEqual([
				'2024-01',
				'2024-02'
			])
			expect(Array.from(resolveBucketsForRangeUnchecked('between', { min: '2024-02-01' }, boundedDate))).toEqual([
				'2024-02',
				'2024-03'
			])
			expect(Array.from(resolveBucketsForRangeUnchecked('between', { max: '2024-02-01' }, boundedDate))).toEqual([
				'2024-01',
				'2024-02'
			])
			expect(Array.from(resolveBucketsForRangeUnchecked('!=', '2024-02-01', boundedDate))).toEqual([
				'2024-01',
				'2024-02',
				'2024-03'
			])
			expect(Array.from(resolveBucketsForRangeUnchecked('gte', '2024-02-15', boundedDate))).toEqual(['2024-02', '2024-03'])
			expect(Array.from(resolveBucketsForRangeUnchecked('lte', '2024-02-15', boundedDate))).toEqual(['2024-01', '2024-02'])

			const unboundedDate = { type: 'date' as const, granularity: 'day' as const }
			expect(() => resolveBucketsForRangeUnchecked('gt', '2024-01-01', unboundedDate)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRangeUnchecked('lt', '2024-01-01', unboundedDate)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRangeUnchecked('!=', '2024-01-01', unboundedDate)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRangeUnchecked('between', {}, unboundedDate)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() => resolveBucketsForRangeUnchecked('gt', 'bad-date', boundedDate)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			expect(() =>
				resolveBucketsForRangeUnchecked('between', ['1700-01-01', '2100-01-01'], unboundedDate)
			).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)

			expect(Array.from(resolveBucketsForRange('==', 150, { type: 'stepped', step: 100, sensitivity: 'standard' }, undefined, 'price'))).toEqual(['100-199'])
			expect(Array.from(resolveBucketsForRange('==', 150, null as any))).toEqual([])
		})
	})
})

describe('rewriteEncryptedFilters — branch coverage', () => {
	it('validates options and expectedTokenScheme', async () => {
		await expect(rewriteEncryptedFilters([], null as any)).rejects.toThrow(/options must be provided/)
		await expect(
			rewriteEncryptedFilters([], { expectedTokenScheme: 'wrong-scheme' })
		).rejects.toThrow(/ERR_BIDX_SCHEME_MISMATCH/)
	})

	it('supports compound operators (and, or, nand, nor) in standard and shorthand forms', async () => {
		const keyring = await makeKeyring()
		const opts = {
			fields: {
				email: { blindIndex: { keyring, column: 'email_bidx' } },
				name: { trigrams: { keyring, column: 'name_tri' } },
				age: { rangeBucket: { config: { type: 'stepped' as const, step: 10, min: 0, max: 100, sensitivity: 'age' as const }, allowSensitiveBucket: true } }
			}
		}

		// Shorthand and / or / nand / nor with array, named map, and criteria dictionary
		const res1 = await rewriteEncryptedFilters(
			{
				and: [
					{ email: 'alice@example.com' },
					{ or: { f1: { operator: EDataFilterOperator.Contains, field: { name: 'Alice' } }, f2: { operator: '==', field: { status: 'active' } } } },
					{ nand: { email: 'bob@example.com', plain: 1 } },
					{ nor: { age: { gte: 20 } } }
				]
			} as any,
			opts
		)
		expect((res1.filters as any).operator).toBe(EDataFilterOperator.And)
		expect((res1.filters as any).field).toHaveLength(4)
		// Child 0: exact blind-index rewrite without plaintext leakage
		expect((res1.filters as any).field[0]).toMatchObject({
			operator: EDataFilterOperator.In,
			field: { email_bidx: expect.any(Array) }
		})
		expect((res1.filters as any).field[0].field.email_bidx).toHaveLength(1)
		expect((res1.filters as any).field[0].field.email_bidx[0]).not.toContain('alice@example.com')
		// Child 1: OR preserving rewritten trigram column + untouched plaintext status filter
		expect((res1.filters as any).field[1].operator).toBe(EDataFilterOperator.Or)
		expect(JSON.stringify((res1.filters as any).field[1])).toContain('name_tri')
		expect(JSON.stringify((res1.filters as any).field[1])).toContain('"status":"active"')
		expect(JSON.stringify((res1.filters as any).field[1])).not.toContain('Alice')
		// Child 2: NAND on exact blind index + plain field retains NAND rewrite
		expect((res1.filters as any).field[2].operator).toBe(EDataFilterOperator.Nand)
		expect(JSON.stringify((res1.filters as any).field[2])).toContain('email_bidx')
		expect(JSON.stringify((res1.filters as any).field[2])).not.toContain('bob@example.com')
		// Negated approximate bucket filter `{ nor: { age: { gte: 20 } } }` must emit match-all rather than unsafe NOR pushdown
		expect((res1.filters as any).field[3]).toEqual({
			operator: EDataFilterOperator.And,
			field: [],
			active: true
		})

		// Standard compound operators
		const res2 = await rewriteEncryptedFilters(
			[
				{ operator: EDataFilterOperator.Or, field: [{ field: 'email', operator: '==', value: 'a@b.com' }] },
				{ operator: EDataFilterOperator.Nand, field: { f1: { field: 'age', operator: 'lt', value: 30 } } },
				{ operator: EDataFilterOperator.Nor, field: { email: 'c@d.com', age: { between: [10, 30] } } }
			] as any,
			opts
		)
		expect(Array.isArray(res2.filters)).toBe(true)
		expect(res2.filters).toHaveLength(3)
		// NAND over bucket range -> match-all
		expect((res2.filters as any)[1]).toEqual({
			operator: EDataFilterOperator.And,
			field: [],
			active: true
		})
		// NOR over exact blind-index + bucket range -> AND pushing down safe exact email_bidx NOT IN while avoiding unsafe bucket negation
		expect((res2.filters as any)[2]).toMatchObject({
			operator: EDataFilterOperator.And,
			field: [
				{
					operator: EDataFilterOperator.NotIn,
					field: { email_bidx: expect.any(Array) },
					active: true
				}
			],
			active: true
		})
	})

	it('handles comparison operators, in/nin, contains/like, between, and unbounded negation on buckets', async () => {
		const keyring = await makeKeyring('k1', { k2: 'search-only' })
		const opts = {
			blindIndexFields: {
				email: {
					keyring,
					allowLegacyUnscopedTokens: true,
					previousVersions: ['unversioned', 1, { version: 2, asciiFold: true }]
				}
			},
			trigramFields: {
				bio: { keyring }
			},
			rangeBucketFields: {
				score: { type: 'stepped' as const, step: 100, sensitivity: 'standard' as const }
			}
		}

		// Blind index: ==, !=, in, nin
		const eqRes = await rewriteEncryptedFilters({ operator: '==', field: { email: 'a@b.com' } } as any, opts)
		expect((eqRes.filters as any).operator).toBe(EDataFilterOperator.In)
		expect((eqRes.filters as any).field.email_bidx.length).toBeGreaterThanOrEqual(4)
		expect((eqRes.filters as any).field.email_bidx.every((t: string) => !t.includes('a@b.com'))).toBe(true)

		const ninRes = await rewriteEncryptedFilters({ field: 'email', operator: 'nin', value: new Set(['a@b.com', 'b@c.com']) } as any, opts)
		expect((ninRes.filters as any).operator).toBe(EDataFilterOperator.NotIn)
		expect((ninRes.filters as any).field).toBe('email_bidx')
		expect(Array.isArray((ninRes.filters as any).value)).toBe(true)
		expect((ninRes.filters as any).value.length).toBeGreaterThanOrEqual(8)
		expect((ninRes.filters as any).value.every((t: string) => !t.includes('a@b.com') && !t.includes('b@c.com'))).toBe(true)

		// Trigram: contains, like, scalar in -> multi-kid OR branches
		const triRes = await rewriteEncryptedFilters({ operator: EDataFilterOperator.Like, field: { bio: 'developer' } } as any, opts)
		expect((triRes.filters as any).operator).toBe(EDataFilterOperator.Or)
		expect((triRes.filters as any).field).toHaveLength(2)
		expect(JSON.stringify(triRes.filters)).toContain('bio_trigrams')
		expect(JSON.stringify(triRes.filters)).not.toContain('developer')

		const scalarInRes = await rewriteEncryptedFilters({ field: 'bio', operator: 'in', value: 'dev' } as any, opts)
		expect((scalarInRes.filters as any).operator).toBe(EDataFilterOperator.Or)
		expect((scalarInRes.filters as any).field).toHaveLength(2)
		expect(JSON.stringify(scalarInRes.filters)).toContain('bio_trigrams')
		expect(JSON.stringify(scalarInRes.filters)).not.toContain('"dev"')

		// Short trigram query throws
		await expect(
			rewriteEncryptedFilters({ operator: 'contains', field: { bio: 'ab' } } as any, opts)
		).rejects.toThrow(/ERR_TRIGRAM_QUERY_TOO_SHORT/)

		// Range bucket: between & unbounded != fallback
		const betweenRes = await rewriteEncryptedFilters({ field: 'score', operator: 'between', value: [100, 250] } as any, opts)
		expect((betweenRes.filters as any).operator).toBe(EDataFilterOperator.In)
		expect((betweenRes.filters as any).field).toBe('score_bucket')
		expect((betweenRes.filters as any).value).toEqual(['100-199', '200-299'])

		const unboundedNeq = await rewriteEncryptedFilters({ operator: '!=', field: { score: 150 } } as any, opts)
		expect(unboundedNeq.filters).toEqual({ operator: EDataFilterOperator.And, field: [], active: true })
	})

	it('enforces maxCandidateTokens and rejects unsupported operators', async () => {
		const keyring = await makeKeyring()
		const opts = {
			maxCandidateTokens: 2,
			blindIndexFields: { email: keyring },
			trigramFields: { bio: keyring },
			rangeBucketFields: { score: { type: 'stepped' as const, step: 100, min: 0, max: 1000, sensitivity: 'standard' as const } }
		}

		await expect(
			rewriteEncryptedFilters({ operator: 'in', field: { email: ['a@b.com', 'c@d.com', 'e@f.com'] } } as any, opts)
		).rejects.toThrow(/ERR_BIDX_TOO_MANY_CANDIDATES/)

		await expect(
			rewriteEncryptedFilters({ operator: 'contains', field: { bio: 'abcdef' } } as any, opts)
		).rejects.toThrow(/ERR_BIDX_TOO_MANY_CANDIDATES/)

		await expect(
			rewriteEncryptedFilters({ operator: 'gte', field: { score: 0 } } as any, opts)
		).rejects.toThrow(/ERR_BIDX_TOO_MANY_CANDIDATES/)

		await expect(
			rewriteEncryptedFilters({ operator: 'gt', field: { email: 'a@b.com' } } as any, opts)
		).rejects.toThrow(/ERR_BIDX_UNSUPPORTED_OPERATOR/)

		await expect(
			rewriteEncryptedFilters({ operator: 'contains', field: { email: 'abc' } } as any, opts)
		).rejects.toThrow(/ERR_BIDX_UNSUPPORTED_OPERATOR/)
	})
})
