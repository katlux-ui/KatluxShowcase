import { describe, it, expect } from 'vitest'
import { validateRangeBucketConfig } from '../../services/EncryptionProvider/rangeBucketing'

describe('rangeBucketing branch coverage', () => {
	it('ignores null/non-object config', () => {
		expect(() => validateRangeBucketConfig(null as any)).not.toThrow()
		expect(() => validateRangeBucketConfig('bad' as any)).not.toThrow()
	})

	it('enforces sensitive field policy across all 5 classifications', () => {
		for (const field of ['salary', 'ssn', 'creditScore', 'age', 'birthDate']) {
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 1000 }, field)).toThrow(
				'ERR_RANGE_BUCKET_SENSITIVE_FIELD'
			)
		}
		expect(() =>
			validateRangeBucketConfig({ type: 'stepped', step: 10000 }, 'user.salary', { allowSensitiveBucket: true })
		).not.toThrow()
		expect(() =>
			validateRangeBucketConfig({ type: 'stepped', step: 1000000 }, 'ssn', { allowSensitiveBucket: true })
		).not.toThrow()
		expect(() =>
			validateRangeBucketConfig({ type: 'stepped', step: 100 }, 'creditScore', { allowSensitiveBucket: true })
		).not.toThrow()
		expect(() =>
			validateRangeBucketConfig({ type: 'stepped', step: 10 }, 'age', { allowSensitiveBucket: true })
		).not.toThrow()
	})

	it('validates stepped bucket width errors and allowNarrowStep bypass', () => {
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 0 })).toThrow('ERR_BUCKET_STEP_TOO_NARROW')
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: NaN })).toThrow('ERR_BUCKET_STEP_TOO_NARROW')
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 1 }, 'score')).toThrow(
			'ERR_BUCKET_STEP_TOO_NARROW'
		)
		expect(() => validateRangeBucketConfig({ type: 'stepped', step: 50 }, 'score')).toThrow(
			'ERR_BUCKET_STEP_TOO_NARROW'
		)
		expect(() =>
			validateRangeBucketConfig({ type: 'stepped', step: 100, allowSensitiveBucket: true }, 'salary')
		).toThrow('ERR_BUCKET_STEP_TOO_NARROW')
		expect(() =>
			validateRangeBucketConfig({ type: 'stepped', step: 1, allowNarrowStep: true }, 'score')
		).not.toThrow()
	})
})
