import { describe, it, expect, vi } from 'vitest'
import {
	validateRangeBucketConfig,
	parseDateValue,
	computeRangeBucket,
	resolveBucketsForRangeUnchecked,
	getRangeBucketRange,
	parseNumericValue
} from '../../services/EncryptionProvider/rangeBucketing'
import { EDataFilterOperator } from '../../services/types'

describe('rangeBucketing branch coverage', () => {
	describe('validateRangeBucketConfig', () => {
		it('throws on sensitive fields without allowSensitiveBucket', () => {
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 10000 }, 'salary')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 1000000 }, 'ssn')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 100 }, 'creditScore')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 10 }, 'age')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() => validateRangeBucketConfig({ type: 'date', granularity: 'year' }, 'dob')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
		})

		it('validates stepped config: invalid step, step <= 1, below minStep, and allowNarrowStep', () => {
			expect(() => validateRangeBucketConfig(null as any)).not.toThrow()
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 0 }, 'price')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: -5 }, 'price')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 1 }, 'price')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 50 }, 'price')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 5000, allowSensitiveBucket: true }, 'salary')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 50, allowNarrowStep: true }, 'price')).not.toThrow()
			expect(warnSpy).toHaveBeenCalled()
			warnSpy.mockRestore()
		})

		it('validates tier config: < 2 thresholds, narrow gap, and allowNarrowStep', () => {
			expect(() => validateRangeBucketConfig({ type: 'tier', thresholds: [10] }, 'price')).not.toThrow()
			expect(() => validateRangeBucketConfig({ type: 'tier', thresholds: [0, 50, 200] }, 'price')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => validateRangeBucketConfig({ type: 'tier', thresholds: [0, 50, 200], allowSensitiveBucket: true }, 'age')).not.toThrow()

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			expect(() => validateRangeBucketConfig({ type: 'tier', thresholds: [0, 50, 200], allowNarrowStep: true }, 'price')).not.toThrow()
			expect(warnSpy).toHaveBeenCalled()
			warnSpy.mockRestore()
		})

		it('validates date config on sensitiveDate fields', () => {
			expect(() => validateRangeBucketConfig({ type: 'date', granularity: 'month', allowSensitiveBucket: true }, 'birthDate')).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			expect(() => validateRangeBucketConfig({ type: 'date', granularity: 'day', allowSensitiveBucket: true, allowNarrowGranularity: true }, 'birthDate')).not.toThrow()
			expect(warnSpy).toHaveBeenCalled()
			warnSpy.mockRestore()
		})
	})

	describe('parseDateValue', () => {
		it('handles null, empty, Date, numbers (sec vs ms), naive ISO, TZ-aware, and non-ISO strings', () => {
			expect(parseDateValue(null)).toBeNull()
			expect(parseDateValue('')).toBeNull()
			expect(parseDateValue(new Date('invalid'))).toBeNull()
			expect(parseDateValue(new Date('2026-01-01T00:00:00Z'))).toBeInstanceOf(Date)
			expect(parseDateValue(NaN)).toBeNull()
			expect(parseDateValue(1700000000)).toBeInstanceOf(Date) // seconds
			expect(parseDateValue(1700000000000)).toBeInstanceOf(Date) // ms
			expect(parseDateValue('   ')).toBeNull()
			expect(parseDateValue('2026-05-15')).toBeInstanceOf(Date)
			expect(parseDateValue('2026-05-15 12:30:45.123')).toBeInstanceOf(Date)
			expect(parseDateValue('2026-05-15T12:30:45+03:00')).toBeInstanceOf(Date)
			expect(parseDateValue('May 15, 2026 00:30:00')).toBeInstanceOf(Date)
		})
	})

	describe('computeRangeBucket & generateCandidateBuckets', () => {
		it('computes stepped, tier, and date buckets', () => {
			expect(computeRangeBucket(250, { type: 'stepped', step: 100 })).toBeDefined()
			expect(computeRangeBucket(null, { type: 'stepped', step: 100 })).toBeUndefined()
			expect(computeRangeBucket(50, { type: 'tier', thresholds: [0, 100, 500] })).toBeDefined()
			expect(computeRangeBucket('2026-05-15', { type: 'date', granularity: 'year' })).toBeDefined()
			expect(computeRangeBucket('2026-05-15', { type: 'date', granularity: 'quarter' })).toBeDefined()
			expect(computeRangeBucket('2026-05-15', { type: 'date', granularity: 'month' })).toBeDefined()
			expect(computeRangeBucket('2026-05-15', { type: 'date', granularity: 'week' })).toBeDefined()
			expect(computeRangeBucket('2026-05-15', { type: 'date', granularity: 'day' })).toBeDefined()
		})

		it('resolves buckets for stepped, tier, and date ranges across operators', () => {
			const stepped = { type: 'stepped' as const, step: 100 }
			expect(resolveBucketsForRangeUnchecked(EDataFilterOperator.Equal, 250, stepped)).toBeDefined()
			expect(resolveBucketsForRangeUnchecked(EDataFilterOperator.Between, [100, 350], stepped)).toBeDefined()
			expect(resolveBucketsForRangeUnchecked(EDataFilterOperator.In, [150, 250], stepped)).toBeDefined()
			expect(() => resolveBucketsForRangeUnchecked(EDataFilterOperator.GreaterThan, 100, stepped)).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)

			const tier = { type: 'tier' as const, thresholds: [0, 100, 500] }
			expect(resolveBucketsForRangeUnchecked(EDataFilterOperator.GreaterThan, 100, tier)).toBeDefined()
			expect(resolveBucketsForRangeUnchecked(EDataFilterOperator.GreaterThanOrEqual, 100, tier)).toBeDefined()
			expect(resolveBucketsForRangeUnchecked(EDataFilterOperator.LessThan, 100, tier)).toBeDefined()
			expect(resolveBucketsForRangeUnchecked(EDataFilterOperator.LessThanOrEqual, 100, tier)).toBeDefined()
			expect(resolveBucketsForRangeUnchecked(EDataFilterOperator.Between, [50, 250], tier)).toBeDefined()

			const dateCfg = { type: 'date' as const, granularity: 'month' as const }
			expect(resolveBucketsForRangeUnchecked(EDataFilterOperator.Between, ['2026-01-01', '2026-03-15'], dateCfg)).toBeDefined()
			expect(resolveBucketsForRangeUnchecked(EDataFilterOperator.Equal, '2026-02-01', dateCfg)).toBeDefined()

			expect(getRangeBucketRange('2026-02', dateCfg)).toBeDefined()
			expect(getRangeBucketRange('200-299', stepped)).toBeDefined()
			expect(parseNumericValue('123.45')).toBe(123.45)
			expect(parseNumericValue('bad')).toBeNull()
		})
	})
})
