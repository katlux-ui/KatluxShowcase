import { describe, it, expect, vi, afterEach } from 'vitest'
import {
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
	resolveBucketsForRange
} from './rangeBucketing'
import { EDataFilterOperator } from '../types'

describe('rangeBucketing branch coverage', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	it('validateRangeBucketConfig enforces sensitive field policy and per-class floors', () => {
		// Non-object / null
		validateRangeBucketConfig(null as any)

		// Sensitive fields throw without allowSensitiveBucket
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 10000 }, 'user.salary')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 1000000 }, 'ssn')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 100 }, 'creditScore')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 10 }, 'age')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
		expect(() => validateRangeBucketConfig({ type: 'date', granularity: 'year' }, 'dob')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)

		// Allowed with allowSensitiveBucket
		validateRangeBucketConfig({ type: 'stepped', step: 10000, allowSensitiveBucket: true }, 'salary')
		validateRangeBucketConfig({ type: 'date', granularity: 'year', allowSensitiveBucket: true }, 'dob')

		// Sensitive date narrow granularity
		expect(() => validateRangeBucketConfig({ type: 'date', granularity: 'month', allowSensitiveBucket: true }, 'birthDate')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		validateRangeBucketConfig({ type: 'date', granularity: 'day', allowSensitiveBucket: true, allowNarrowGranularity: true }, 'birthDate')
		expect(warnSpy).toHaveBeenCalled()
	})

	it('validateRangeBucketConfig validates stepped and tier configs', () => {
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

		// Stepped invalid
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 0 }, 'price')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: NaN }, 'price')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 1 }, 'price')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 50 }, 'price')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

		validateRangeBucketConfig({ type: 'stepped', step: 50, allowNarrowStep: true }, 'price')
		expect(warnSpy).toHaveBeenCalled()

		// Tier configs
		validateRangeBucketConfig({ type: 'tier', thresholds: [100] }, 'price')
		expect(() => validateRangeBucketConfig({ type: 'tier', thresholds: [100, 110] }, 'price')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		validateRangeBucketConfig({ type: 'tier', thresholds: [100, 110], allowNarrowStep: true }, 'price')
		expect(warnSpy).toHaveBeenCalledTimes(2)
	})

	it('parseDateValue handles all input formats and edge cases', () => {
		expect(parseDateValue(null)).toBeNull()
		expect(parseDateValue('')).toBeNull()
		expect(parseDateValue('   ')).toBeNull()
		expect(parseDateValue({})).toBeNull()

		// Date instances
		const d = new Date('2023-05-15T00:00:00Z')
		expect(parseDateValue(d)).toBe(d)
		expect(parseDateValue(new Date('invalid'))).toBeNull()

		// Numbers (seconds vs ms, NaN)
		expect(parseDateValue(NaN)).toBeNull()
		expect(parseDateValue(Infinity)).toBeNull()
		expect(parseDateValue(1700000000)?.getUTCFullYear()).toBe(2023)
		expect(parseDateValue(1700000000000)?.getUTCFullYear()).toBe(2023)

		// Strings
		expect(parseDateValue('2023-05-15')?.toISOString()).toBe('2023-05-15T00:00:00.000Z')
		expect(parseDateValue('2023-05-15 12:30:45.12')?.toISOString()).toBe('2023-05-15T12:30:45.120Z')
		expect(parseDateValue('2023-05-15T12:00:00+03:00')).toBeInstanceOf(Date)
		expect(parseDateValue('May 15, 2023 00:30:00')).toBeInstanceOf(Date)
		expect(parseDateValue('not-a-date')).toBeNull()
	})

	it('parseNumericValue handles numbers, currency strings, and invalid inputs', () => {
		expect(parseNumericValue(null)).toBeNull()
		expect(parseNumericValue('')).toBeNull()
		expect(parseNumericValue({})).toBeNull()
		expect(parseNumericValue(NaN)).toBeNull()
		expect(parseNumericValue(42.5)).toBe(42.5)
		expect(parseNumericValue('$1,234.56')).toBe(1234.56)
		expect(parseNumericValue('abc')).toBeNull()
	})

	it('computeDateBucket and getDateBucketRange cover all granularities and validation', () => {
		const date = '2023-05-15T12:00:00Z'
		expect(computeDateBucket(null, 'month')).toBeUndefined()
		expect(computeDateBucket(date, 'year')).toBe('2023')
		expect(computeDateBucket(date, 'quarter')).toBe('2023-Q2')
		expect(computeDateBucket(date, 'month', 'createdAt')).toBe('2023-05')
		expect(computeDateBucket(date, 'week', { fieldName: 'createdAt' })).toMatch(/^2023-W\d{2}$/)
		expect(computeDateBucket(date, 'day')).toBe('2023-05-15')
		expect(computeDateBucket(date, 'unknown' as any)).toBe('2023-05')

		expect(getDateBucketRange('', 'month')).toBeNull()
		expect(getDateBucketRange('2023', 'year')).toEqual({
			min: Date.UTC(2023, 0, 1),
			max: Date.UTC(2024, 0, 1) - 1
		})
		expect(getDateBucketRange('2023-Q2', 'quarter')?.min).toBe(Date.UTC(2023, 3, 1))
		expect(getDateBucketRange('2023-05', 'month')?.min).toBe(Date.UTC(2023, 4, 1))
		expect(getDateBucketRange('2023-05-15', 'day')?.min).toBe(Date.UTC(2023, 4, 15))
		expect(getDateBucketRange('2023-W20', 'week')?.min).toBeGreaterThan(0)
	})

	it('computeSteppedBucket, getSteppedBucketRange, and computeTierBucket cover all branches', () => {
		expect(computeSteppedBucket(null, 100)).toBeUndefined()
		expect(computeSteppedBucket(150, 100, 0, 'score')).toBe('100-199')
		expect(computeSteppedBucket(250, 100, 50)).toBe('250-349')

		expect(getSteppedBucketRange('')).toBeNull()
		expect(getSteppedBucketRange('invalid')).toBeNull()
		expect(getSteppedBucketRange('100-199')).toEqual({ min: 100, max: 200 })
		expect(getSteppedBucketRange('100-199', 100)).toEqual({ min: 100, max: 200 })

		expect(computeTierBucket(null, [100, 200])).toBeUndefined()
		expect(computeTierBucket(50, [100, 300])).toBe('<100')
		expect(computeTierBucket(150, [100, 300])).toBe('100-299')
		expect(computeTierBucket(350, [100, 300])).toBe('>=300')

		expect(getTierBucketRange('', [100, 300])).toBeNull()
		expect(getTierBucketRange('<100', [100, 300])).toEqual({ min: -Infinity, max: 100 })
		expect(getTierBucketRange('>=300', [100, 300])).toEqual({ min: 300, max: Infinity })
		expect(getTierBucketRange('100-299', [100, 300])).toEqual({ min: 100, max: 300 })
		expect(getTierBucketRange('invalid', [100, 300])).toBeNull()

		expect(computeRangeBucketUnchecked(150, null as any)).toBeUndefined()
		expect(computeRangeBucketUnchecked('2023-05-15', { type: 'date', granularity: 'month' })).toBe('2023-05')
		expect(computeRangeBucket(150, { type: 'stepped', step: 100 }, 'price')).toBe('100-199')
		expect(computeRangeBucket(150, { type: 'tier', thresholds: [100, 300] }, 'price')).toBe('100-299')
		expect(getRangeBucketRange('2023-05', { type: 'date', granularity: 'month' })?.min).toBe(Date.UTC(2023, 4, 1))
	})

	it('resolveBucketsForRange handles stepped, tier, and date configs across operators', () => {
		const steppedCfg = { type: 'stepped' as const, step: 100 }
		const steppedBuckets = new Set(['0-99', '100-199', '200-299'])
		expect(resolveBucketsForRange(EDataFilterOperator.GreaterThan, 150, steppedCfg, steppedBuckets).has('100-199')).toBe(true)
		expect(resolveBucketsForRange(EDataFilterOperator.LessThan, 150, steppedCfg, steppedBuckets).has('0-99')).toBe(true)
		expect(resolveBucketsForRange(EDataFilterOperator.Between, [50, 250], steppedCfg, steppedBuckets).size).toBe(3)
		expect(resolveBucketsForRange(EDataFilterOperator.Equal, 150, steppedCfg, steppedBuckets).has('100-199')).toBe(true)

		const tierCfg = { type: 'tier' as const, thresholds: [100, 300] }
		const tierBuckets = new Set(['<100', '100-299', '>=300'])
		expect(resolveBucketsForRange(EDataFilterOperator.GreaterThanOrEqual, 100, tierCfg, tierBuckets).has('100-299')).toBe(true)
		expect(resolveBucketsForRange(EDataFilterOperator.LessThanOrEqual, 100, tierCfg, tierBuckets).has('<100')).toBe(true)

		const dateCfg = { type: 'date' as const, granularity: 'month' as const }
		const dateBuckets = new Set(['2023-04', '2023-05', '2023-06'])
		expect(resolveBucketsForRange(EDataFilterOperator.Between, ['2023-04-15', '2023-06-15'], dateCfg, dateBuckets).size).toBe(3)
		expect(resolveBucketsForRange(EDataFilterOperator.GreaterThan, '2023-05-01', dateCfg, dateBuckets).has('2023-06')).toBe(true)
		expect(resolveBucketsForRange(EDataFilterOperator.LessThan, '2023-05-01', dateCfg, dateBuckets).has('2023-04')).toBe(true)
		expect(resolveBucketsForRange(EDataFilterOperator.Equal, '2023-05-15', dateCfg, dateBuckets).has('2023-05')).toBe(true)
		expect(resolveBucketsForRange(EDataFilterOperator.In, [50, 150], steppedCfg, steppedBuckets).size).toBe(2)
	})

	it('resolveBucketsForRange handles date bucketing without knownBuckets and unbounded errors', () => {
		const boundedDateCfg = {
			type: 'date' as const,
			granularity: 'month' as const,
			minDate: '2023-01-01',
			maxDate: '2023-06-30',
		}
		expect(resolveBucketsForRange(EDataFilterOperator.Between, ['2023-02-01', '2023-04-01'], boundedDateCfg).size).toBe(3)
		expect(resolveBucketsForRange(EDataFilterOperator.GreaterThan, '2023-04-01', boundedDateCfg).size).toBeGreaterThanOrEqual(2)
		expect(resolveBucketsForRange(EDataFilterOperator.LessThan, '2023-03-01', boundedDateCfg).size).toBeGreaterThanOrEqual(2)
		expect(resolveBucketsForRange(EDataFilterOperator.NotEqual, '2023-03-01', boundedDateCfg).size).toBe(6)

		const unboundedDateCfg = { type: 'date' as const, granularity: 'month' as const }
		expect(() => resolveBucketsForRange(EDataFilterOperator.GreaterThan, '2023-04-01', unboundedDateCfg)).toThrow()
		expect(() => resolveBucketsForRange(EDataFilterOperator.LessThan, '2023-04-01', unboundedDateCfg)).toThrow()
		expect(() => resolveBucketsForRange(EDataFilterOperator.NotEqual, '2023-04-01', unboundedDateCfg)).toThrow()
		expect(() => resolveBucketsForRange(EDataFilterOperator.Between, [null, null], unboundedDateCfg)).toThrow()
	})
})

