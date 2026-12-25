import { describe, it, expect, vi } from 'vitest'
import {
	DEFAULT_MIN_BUCKET_STEP,
	DEFAULT_MAX_BUCKET_COUNT,
	DEFAULT_ALLOWED_DATE_GRANULARITIES,
	RANGE_BUCKET_POLICY,
	validateRangeBucketConfig,
	computeDateBucket,
	computeSteppedBucket,
	computeRangeBucket,
	resolveBucketsForRange
} from '#providers/EncryptionProvider/rangeBucketing'
import { CSearchIndex } from '#providers/EncryptionProvider/CSearchIndex'
import { rewriteEncryptedFilters } from '#providers/EncryptionProvider/rewriteEncryptedFilters'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { EDataFilterOperator } from '#providers/types'

describe('validateRangeBucketConfig', () => {
	describe('1. Universal Safe Defaults & Non-Weakening Width Enforcement (Language-Independent)', () => {
		it('exposes universal safe default constants on RANGE_BUCKET_POLICY', () => {
			expect(DEFAULT_MIN_BUCKET_STEP).toBe(100)
			expect(DEFAULT_MAX_BUCKET_COUNT).toBe(200)
			expect(DEFAULT_ALLOWED_DATE_GRANULARITIES).toEqual(['year', 'quarter', 'month'])
			expect(RANGE_BUCKET_POLICY.defaultMinStep).toBe(DEFAULT_MIN_BUCKET_STEP)
			expect(RANGE_BUCKET_POLICY.defaultMaxBucketCount).toBe(DEFAULT_MAX_BUCKET_COUNT)
			expect(RANGE_BUCKET_POLICY.defaultAllowedDateGranularities).toEqual(['year', 'quarter', 'month'])
		})

		it('prevents non-English and compound fields (base_salary, maas, tckn) from weakening DEFAULT_MIN_BUCKET_STEP via minStep/minBucketWidth', () => {
			// Negative: cannot lower floor below DEFAULT_MIN_BUCKET_STEP via minStep/minBucketWidth
			for (const field of ['maas', 'tckn', 'gehalt', 'col_42', undefined]) {
				expect(() =>
					validateRangeBucketConfig({ type: 'stepped', step: 10, minStep: 10, sensitivity: 'standard' }, field)
				).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
				expect(() =>
					validateRangeBucketConfig({ type: 'stepped', step: 50, minBucketWidth: 50, sensitivity: 'standard' }, field)
				).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
				expect(() =>
					validateRangeBucketConfig({ type: 'tier', thresholds: [0, 20, 40], minStep: 10, sensitivity: 'standard' }, field)
				).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
				expect(() =>
					computeSteppedBucket(
						50000,
						10,
						0,
						field
							? { fieldName: field, minStep: 10, sensitivity: 'standard' }
							: { minStep: 10, sensitivity: 'standard' }
					)
				).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			}

			// Positive: tightening minStep ABOVE universal floor is enforced cleanly
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 200, minStep: 500, sensitivity: 'standard' }, 'maas')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 500, minStep: 500, sensitivity: 'standard' }, 'maas')
			).not.toThrow()
		})

		it('enforces bounded-domain bucket density cap regardless of field naming or locale (maas, tckn)', () => {
			// Negative: narrow steps across large numeric domains (e.g. Turkish national ID / salary) are rejected
			expect(() =>
				validateRangeBucketConfig(
					{ type: 'stepped', step: 100, min: 0, max: 500_000, sensitivity: 'standard' },
					'maas'
				)
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			expect(() =>
				validateRangeBucketConfig(
					{ type: 'stepped', step: 1_000_000, min: 10_000_000_000, max: 99_999_999_999, sensitivity: 'standard' },
					'tckn'
				)
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// High-density tier list (> 200 buckets) is rejected
			const excessiveTiers = Array.from({ length: 205 }, (_, i) => i * 100)
			expect(() =>
				validateRangeBucketConfig({ type: 'tier', thresholds: excessiveTiers, sensitivity: 'standard' }, 'maas')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Positive: coarse steps within safe bucket count succeed without warning
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 10_000, min: 0, max: 500_000, sensitivity: 'standard' }, 'maas')
			).not.toThrow()
			expect(() =>
				validateRangeBucketConfig(
					{ type: 'stepped', step: 1_000_000_000, min: 10_000_000_000, max: 99_999_999_999, sensitivity: 'standard' },
					'tckn'
				)
			).not.toThrow()
			// Coarse logarithmic tiers (only 6 buckets) succeed cleanly
			expect(() =>
				validateRangeBucketConfig(
					{ type: 'tier', thresholds: [0, 1000, 10_000, 100_000, 1_000_000], sensitivity: 'standard' },
					'maas'
				)
			).not.toThrow()
			expect(warnSpy).not.toHaveBeenCalled()

			// Explicit per-field opt-in allows dense buckets with warning
			expect(() =>
				validateRangeBucketConfig(
					{ type: 'stepped', step: 100, min: 0, max: 500_000, sensitivity: 'standard', allowNarrowStep: true },
					'maas'
				)
			).not.toThrow()
			expect(warnSpy).toHaveBeenCalledTimes(1)
			warnSpy.mockRestore()
		})
	})

	describe('2. Compound Field-Name Defense-in-Depth & Schema-Driven Sensitivity Policy', () => {
		it('catches compound sensitive field names (base_salary, user_ssn, user_birthday) without false positives on page/stage', () => {
			// Negative: compound sensitive names cannot bypass sensitive-field policy
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 100, sensitivity: 'standard' }, 'base_salary')
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 500, sensitivity: 'financial', allowSensitiveBucket: true }, 'base_salary')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 500, sensitivity: 'financial', allowSensitiveBucket: true }, 'employee.baseSalary')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 10_000, sensitivity: 'identifier', allowSensitiveBucket: true }, 'user_ssn')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				validateRangeBucketConfig({ type: 'date', granularity: 'year', sensitivity: 'standard' }, 'birthday')
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() =>
				validateRangeBucketConfig({ type: 'date', granularity: 'month', sensitivity: 'sensitiveDate', allowSensitiveBucket: true }, 'user_birthday')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Positive: meeting per-class floors with allowSensitiveBucket: true passes cleanly
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 10_000, sensitivity: 'financial', allowSensitiveBucket: true }, 'base_salary')
			).not.toThrow()
			expect(() =>
				validateRangeBucketConfig({ type: 'date', granularity: 'year', sensitivity: 'sensitiveDate', allowSensitiveBucket: true }, 'birthday')
			).not.toThrow()
			// Non-sensitive words containing 'age' substring are NOT falsely blocked when explicitly classified as standard
			for (const safeField of ['page', 'stage', 'average', 'package', 'storage', 'mileage']) {
				expect(() => validateRangeBucketConfig({ type: 'stepped', step: 100, sensitivity: 'standard' }, safeField)).not.toThrow()
			}
			expect(warnSpy).not.toHaveBeenCalled()
			warnSpy.mockRestore()
		})

		it('enforces schema-driven sensitivity & fieldPolicies identically on non-English fields (maas, tckn, dogum_tarihi)', () => {
			// Direct config.sensitivity works regardless of column language
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 25_000, sensitivity: 'financial' }, 'maas')
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() =>
				validateRangeBucketConfig(
					{ type: 'stepped', step: 5_000, sensitivity: 'financial', allowSensitiveBucket: true },
					'maas'
				)
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				validateRangeBucketConfig(
					{ type: 'stepped', step: 10_000, sensitivity: 'financial', allowSensitiveBucket: true },
					'maas'
				)
			).not.toThrow()

			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 500_000, sensitivity: 'identifier' }, 'tckn')
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() =>
				validateRangeBucketConfig(
					{ type: 'stepped', step: 500_000, sensitivity: 'identifier', allowSensitiveBucket: true },
					'tckn'
				)
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				validateRangeBucketConfig(
					{ type: 'stepped', step: 1_000_000, sensitivity: 'identifier', allowSensitiveBucket: true },
					'tckn'
				)
			).not.toThrow()

			expect(() =>
				validateRangeBucketConfig(
					{ type: 'date', granularity: 'month', sensitivity: 'sensitiveDate', allowSensitiveBucket: true },
					'dogum_tarihi'
				)
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				validateRangeBucketConfig(
					{ type: 'date', granularity: 'quarter', sensitivity: 'sensitiveDate', allowSensitiveBucket: true },
					'dogum_tarihi'
				)
			).not.toThrow()

			// Policy-driven fieldPolicies map + prototype-pollution resilience
			const schemaPolicy = {
				defaultMinStep: 500,
				fieldPolicies: {
					maas: 'financial' as const,
					tckn: 'identifier' as const,
					dogum_tarihi: 'sensitiveDate' as const,
					customMetric: { classification: 'standard' as const, minStep: 2000, maxBucketCount: 50 }
				}
			}

			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 200, sensitivity: 'standard' }, 'anyField', { policy: schemaPolicy })
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 500, sensitivity: 'standard' }, 'anyField', { policy: schemaPolicy })
			).not.toThrow()
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 1000 }, 'customMetric', { policy: schemaPolicy })
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 2000 }, 'customMetric', { policy: schemaPolicy })
			).not.toThrow()
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 5000, allowSensitiveBucket: true }, 'person.maas', {
					policy: schemaPolicy
				})
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			// Prototype keys must not throw unexpected TypeErrors or match Object.prototype
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 500, sensitivity: 'standard' }, '__proto__', { policy: schemaPolicy })
			).not.toThrow()
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 500, sensitivity: 'standard' }, 'toString', { policy: schemaPolicy })
			).not.toThrow()
		})
	})

	describe('3. Universal Day-Precision & Fine Date Granularity Protection', () => {
		it('rejects day-precision and week-precision date buckets across ALL fields (birthday, dogum_tarihi, eventDate, unnamed)', () => {
			// Named sensitive field (birthday)
			expect(() =>
				validateRangeBucketConfig({ type: 'date', granularity: 'day' }, 'birthday')
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() =>
				validateRangeBucketConfig(
					{ type: 'date', granularity: 'day', sensitivity: 'sensitiveDate', allowSensitiveBucket: true },
					'birthday'
				)
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Non-English & general fields (no keyword match!) — STILL rejected universally even with explicit sensitivity: 'standard'
			for (const field of ['dogum_tarihi', 'geburtstag', 'eventDate', 'created_at', undefined]) {
				expect(() =>
					validateRangeBucketConfig({ type: 'date', granularity: 'day', sensitivity: 'standard' }, field)
				).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
				expect(() =>
					validateRangeBucketConfig({ type: 'date', granularity: 'week', sensitivity: 'standard' }, field)
				).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
				expect(() =>
					computeRangeBucket('1990-05-12', { type: 'date', granularity: 'day', sensitivity: 'standard' }, field)
				).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
				expect(() =>
					resolveBucketsForRange(
						'between',
						['1990-05-01', '1990-05-31'],
						{ type: 'date', granularity: 'day', sensitivity: 'standard' },
						undefined,
						field
					)
				).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			}

			// Direct computeDateBucket without options/fieldName fails closed (unclassified) and day/week with standard fails width check
			expect(() => computeDateBucket('1990-05-12', 'day')).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)
			expect(() => computeDateBucket('1990-05-12', 'day', { sensitivity: 'standard' })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => computeDateBucket('1990-05-12', 'week', { sensitivity: 'standard' })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => computeDateBucket('1990-05-12', 'day', 'dogum_tarihi', { sensitivity: 'standard' })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => computeDateBucket('1990-05-12', 'day', 'birthday')).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
		})

		it('allows coarse date granularities (year, quarter, month) cleanly and permits explicit per-field opt-in with warning', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			// Positive: coarse granularities succeed with zero warnings on explicitly classified date fields
			expect(computeDateBucket('1990-05-12', 'year', 'dogum_tarihi', { sensitivity: 'standard' })).toBe('1990')
			expect(computeDateBucket('1990-05-12', 'quarter', 'dogum_tarihi', { sensitivity: 'standard' })).toBe('1990-Q2')
			expect(computeDateBucket('1990-05-12', 'month', 'dogum_tarihi', { sensitivity: 'standard' })).toBe('1990-05')
			expect(
				computeDateBucket('1990-05-12', 'year', 'birthday', { sensitivity: 'sensitiveDate', allowSensitiveBucket: true })
			).toBe('1990')
			expect(
				computeDateBucket('1990-05-12', 'quarter', 'birthday', { sensitivity: 'sensitiveDate', allowSensitiveBucket: true })
			).toBe('1990-Q2')
			expect(warnSpy).not.toHaveBeenCalled()

			// Explicit per-field opt-in computes day bucket and logs a warning
			expect(
				computeDateBucket('1990-05-12', 'day', 'dogum_tarihi', { sensitivity: 'standard', allowNarrowGranularity: true })
			).toBe('1990-05-12')
			expect(warnSpy).toHaveBeenCalledTimes(1)
			expect(warnSpy.mock.calls[0][0]).toMatch(/Day-precision buckets expose exact calendar dates/)

			warnSpy.mockClear()
			expect(
				computeDateBucket('1990-05-12', 'day', 'birthday', {
					sensitivity: 'sensitiveDate',
					allowSensitiveBucket: true,
					allowNarrowGranularity: true
				})
			).toBe('1990-05-12')
			expect(warnSpy).toHaveBeenCalledTimes(1)
			expect(warnSpy.mock.calls[0][0]).toMatch(/High-sensitivity date field "birthday"/)
			warnSpy.mockRestore()
		})
	})

	describe('4. End-to-End Enforcement in CSearchIndex, rewriteEncryptedFilters, and CFlatClientDataProvider', () => {
		it('enforces day-precision rejection, compound field guards, and rangeBucketPolicy across all entry points', async () => {
			// CSearchIndex rejects day-precision on birthday and dogum_tarihi
			expect(
				() =>
					new CSearchIndex('task153-hmac-key', ['dogum_tarihi'], {
						rangeBuckets: { dogum_tarihi: { type: 'date', granularity: 'day', sensitivity: 'standard' } }
					})
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			expect(
				() =>
					new CSearchIndex('task153-hmac-key', ['base_salary'], {
						rangeBuckets: { base_salary: { type: 'stepped', step: 500 } }
					})
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)

			// CSearchIndex forwards schema-driven rangeBucketPolicy for maas & tckn
			expect(
				() =>
					new CSearchIndex('task153-hmac-key', ['maas'], {
						allowSensitiveBucket: true,
						rangeBucketPolicy: { fieldPolicies: { maas: 'financial' } },
						rangeBuckets: { maas: { type: 'stepped', step: 500 } }
					})
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// rewriteEncryptedFilters enforces universal day-precision rejection & rangeBucketPolicy
			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Between, field: { dogum_tarihi: ['1990-01-01', '1990-12-31'] }, active: true },
					{ rangeBuckets: { dogum_tarihi: { type: 'date', granularity: 'day', sensitivity: 'standard' } } }
				)
			).rejects.toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.GreaterThan, field: { tckn: 50_000_000_000 }, active: true },
					{
						allowSensitiveBucket: true,
						rangeBucketPolicy: { fieldPolicies: { tckn: 'identifier' } },
						rangeBuckets: { tckn: { type: 'stepped', step: 10_000, min: 10_000_000_000, max: 99_999_999_999 } }
					}
				)
			).rejects.toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// CFlatClientDataProvider forwards rangeBucketPolicy and rejects unsafe maas / day-precision birthday
			expect(
				() =>
					new CFlatClientDataProvider({
						idKey: 'id',
						encryption: {
							enabled: true,
							key: 'task153-aes-key-32bytes-padding!',
							hmacKey: 'task153-hmac-key',
							fields: ['maas'],
							allowSensitiveBucket: true,
							rangeBucketPolicy: { fieldPolicies: { maas: 'financial' } },
							rangeBuckets: { maas: { type: 'stepped', step: 500 } }
						}
					})
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			expect(
				() =>
					new CFlatClientDataProvider({
						idKey: 'id',
						encryption: {
							enabled: true,
							key: 'task153-aes-key-32bytes-padding!',
							hmacKey: 'task153-hmac-key',
							fields: ['birthday'],
							allowSensitiveBucket: true,
							rangeBuckets: { birthday: { type: 'date', granularity: 'day', sensitivity: 'sensitiveDate' } }
						}
					})
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Positive: compliant coarse schema configuration succeeds across all 3 entry points
			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				encryption: {
					enabled: true,
					key: 'task153-aes-key-32bytes-padding!',
					hmacKey: 'task153-hmac-key',
					fields: ['maas', 'dogum_tarihi'],
					allowSensitiveBucket: true,
					rangeBucketPolicy: {
						fieldPolicies: {
							maas: 'financial',
							dogum_tarihi: 'sensitiveDate'
						}
					},
					rangeBuckets: {
						maas: { type: 'stepped', step: 25_000, min: 0, max: 500_000 },
						dogum_tarihi: { type: 'date', granularity: 'year' }
					}
				}
			})
			expect(provider.searchIndex).toBeDefined()
		})
	})
})

