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
			validateRangeBucketConfig({ type: 'stepped', step: 10_000 }, 'salary', { allowSensitiveBucket: true })
		).not.toThrow()
	})

	it('validateRangeBucketConfig validates stepped bucket widths and allowNarrowStep', () => {
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 0 })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: -10 })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: Number.NaN })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 1 })).toThrow(/1:1 single-value/)
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 50 })).toThrow(/minimum width/)
		expect(() =>
			validateRangeBucketConfig({ type: 'stepped', step: 5000 }, 'salary', { allowSensitiveBucket: true })
		).toThrow(/per-class minimum floor/)

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		expect(() =>
			validateRangeBucketConfig({ type: 'stepped', step: 50, allowNarrowStep: true }, 'price')
		).not.toThrow()
		expect(warnSpy).toHaveBeenCalled()
		warnSpy.mockRestore()

		expect(() => validateRangeBucketConfig({ type: 'stepped', step: DEFAULT_MIN_BUCKET_STEP })).not.toThrow()
	})

	it('validateRangeBucketConfig validates tier/threshold configs and date granularities', () => {
		expect(() => validateRangeBucketConfig({ type: 'tier', thresholds: [10] })).not.toThrow()
		expect(() => validateRangeBucketConfig({ type: 'tier', thresholds: [100, 120] })).toThrow(
			/ERR_BUCKET_STEP_TOO_NARROW/
		)
		expect(() =>
			validateRangeBucketConfig({ type: 'tier', thresholds: [1000, 2000] }, 'salary', { allowSensitiveBucket: true })
		).toThrow(/per-class minimum floor/)

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		expect(() =>
			validateRangeBucketConfig({ type: 'tier', thresholds: [100, 120], allowNarrowStep: true })
		).not.toThrow()
		expect(warnSpy).toHaveBeenCalledTimes(1)
		expect(() =>
			validateRangeBucketConfig({ type: 'date', granularity: 'month' }, 'dob', { allowSensitiveBucket: true })
		).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		expect(() =>
			validateRangeBucketConfig(
				{ type: 'date', granularity: 'month', allowNarrowGranularity: true },
				'dob',
				{ allowSensitiveBucket: true }
			)
		).not.toThrow()
		expect(warnSpy).toHaveBeenCalledTimes(2)
		expect(() =>
			validateRangeBucketConfig({ type: 'date', granularity: 'year' }, 'dob', { allowSensitiveBucket: true })
		).not.toThrow()
		expect(warnSpy).toHaveBeenCalledTimes(2)
		warnSpy.mockRestore()
	})
})
