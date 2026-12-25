import { describe, it, expect, vi } from 'vitest'
import {
	validateRangeBucketConfig,
	DEFAULT_MIN_BUCKET_STEP
} from '../../services/EncryptionProvider/rangeBucketing'

describe('rangeBucketing — branch coverage', () => {
	it('validateRangeBucketConfig handles null/non-object and sensitive field policies', () => {
		expect(() => validateRangeBucketConfig(null as any)).not.toThrow()
		expect(() => validateRangeBucketConfig('bad' as any)).not.toThrow()

		for (const field of ['user.salary', 'ssn', 'creditScore', 'age', 'birthDate']) {
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 1000 }, field)).toThrow(
				/ERR_RANGE_BUCKET_SENSITIVE_FIELD/
			)
		}

		expect(() =>
			validateRangeBucketConfig({ type: 'stepped', step: 10_000, sensitivity: 'financial' }, 'salary', { allowSensitiveBucket: true })
		).not.toThrow()
	})

	it('validateRangeBucketConfig validates stepped bucket widths and allowNarrowStep', () => {
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 0, sensitivity: 'standard' })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: -10, sensitivity: 'standard' })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: Number.NaN, sensitivity: 'standard' })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 1, sensitivity: 'standard' })).toThrow(/1:1 single-value/)
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 50, sensitivity: 'standard' })).toThrow(/minimum width/)
		expect(() =>
			validateRangeBucketConfig({ type: 'stepped', step: 5000, sensitivity: 'financial' }, 'salary', { allowSensitiveBucket: true })
		).toThrow(/per-class minimum floor/)

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		expect(() =>
			validateRangeBucketConfig({ type: 'stepped', step: 50, sensitivity: 'standard', allowNarrowStep: true }, 'price')
		).not.toThrow()
		expect(warnSpy).toHaveBeenCalled()
		warnSpy.mockRestore()

		expect(() => validateRangeBucketConfig({ type: 'stepped', step: DEFAULT_MIN_BUCKET_STEP, sensitivity: 'standard' })).not.toThrow()
	})

	it('validateRangeBucketConfig validates tier/threshold configs and date granularities', () => {
		expect(() => validateRangeBucketConfig({ type: 'tier', thresholds: [10], sensitivity: 'standard' })).not.toThrow()
		expect(() => validateRangeBucketConfig({ type: 'tier', thresholds: [100, 120], sensitivity: 'standard' })).toThrow(
			/ERR_BUCKET_STEP_TOO_NARROW/
		)
		expect(() =>
			validateRangeBucketConfig({ type: 'tier', thresholds: [1000, 2000], sensitivity: 'financial' }, 'salary', { allowSensitiveBucket: true })
		).toThrow(/per-class minimum floor/)

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		expect(() =>
			validateRangeBucketConfig({ type: 'tier', thresholds: [100, 120], sensitivity: 'standard', allowNarrowStep: true })
		).not.toThrow()
		expect(warnSpy).toHaveBeenCalledTimes(1)
		expect(() =>
			validateRangeBucketConfig({ type: 'date', granularity: 'month', sensitivity: 'sensitiveDate' }, 'dob', { allowSensitiveBucket: true })
		).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		expect(() =>
			validateRangeBucketConfig(
				{ type: 'date', granularity: 'month', sensitivity: 'sensitiveDate', allowNarrowGranularity: true },
				'dob',
				{ allowSensitiveBucket: true }
			)
		).not.toThrow()
		expect(warnSpy).toHaveBeenCalledTimes(2)
		expect(() =>
			validateRangeBucketConfig({ type: 'date', granularity: 'year', sensitivity: 'sensitiveDate' }, 'dob', { allowSensitiveBucket: true })
		).not.toThrow()
		expect(warnSpy).toHaveBeenCalledTimes(2)
		warnSpy.mockRestore()
	})
})
