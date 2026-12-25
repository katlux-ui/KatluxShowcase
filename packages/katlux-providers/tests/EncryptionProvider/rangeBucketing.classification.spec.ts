import { describe, it, expect, vi } from 'vitest'
import {
	DEFAULT_REQUIRE_CLASSIFICATION,
	RANGE_BUCKET_POLICY,
	RANGE_BUCKET_SENSITIVITY_CLASSES,
	validateRangeBucketConfig,
	computeDateBucket,
	computeSteppedBucket,
	computeTierBucket,
	computeRangeBucket,
	resolveBucketsForRange
} from '#providers/EncryptionProvider/rangeBucketing'
import { CSearchIndex } from '#providers/EncryptionProvider/CSearchIndex'
import { rewriteEncryptedFilters } from '#providers/EncryptionProvider/rewriteEncryptedFilters'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { prepareOutboundFilter } from '#providers/DataProvider/outboundFilter'
import { EDataFilterOperator, type IProviderEncryptionOptions } from '#providers/types'

describe('validateRangeBucketConfig', () => {
	describe('1. Fail-Closed Explicit Sensitivity Classification (Language-Independent)', () => {
		it('exposes fail-closed classification defaults and sensitivity classes on RANGE_BUCKET_POLICY', () => {
			expect(DEFAULT_REQUIRE_CLASSIFICATION).toBe(true)
			expect(RANGE_BUCKET_POLICY.requireClassification).toBe(true)
			expect(RANGE_BUCKET_SENSITIVITY_CLASSES).toEqual([
				'standard',
				'financial',
				'identifier',
				'creditScore',
				'age',
				'sensitiveDate'
			])
		})

		it('rejects unclassified range-bucketed fields regardless of language (tckn, maas, dogum_tarihi, gehalt, score, unnamed)', () => {
			for (const field of ['tckn', 'maas', 'dogum_tarihi', 'gehalt', 'col_42', 'price', 'score', 'page', undefined]) {
				expect(() =>
					validateRangeBucketConfig({ type: 'stepped', step: 10_000 }, field)
				).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

				expect(() =>
					validateRangeBucketConfig({ type: 'tier', thresholds: [0, 10_000, 50_000] }, field)
				).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

				expect(() =>
					validateRangeBucketConfig({ type: 'date', granularity: 'year' }, field)
				).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)
			}
		})

		it('rejects unrecognized sensitivity values and custom fieldPolicies rules omitting classification', () => {
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 1000, sensitivity: 'low' as any }, 'tckn')
			).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 1000 }, 'maas', { sensitivity: '' as any })
			).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 1000 }, 'maas', {
					policy: { fieldPolicies: { maas: 'public' as any } }
				})
			).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 2000 }, 'customMetric', {
					policy: { fieldPolicies: { customMetric: { minStep: 2000, maxBucketCount: 50 } } }
				})
			).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)
		})

		it('still requires explicit sensitivity even when allowSensitiveBucket: true is set on an English heuristic field', () => {
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 25_000 }, 'salary')
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)

			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 25_000, allowSensitiveBucket: true }, 'salary')
			).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

			expect(() =>
				validateRangeBucketConfig({ type: 'date', granularity: 'year', allowSensitiveBucket: true }, 'birthday')
			).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)
		})
	})

	describe('2. Explicit sensitivity: "standard" & Defense-in-Depth Keyword Escalation', () => {
		it('accepts explicit sensitivity: "standard" cleanly with zero warnings via config, options, or fieldPolicies', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 100, sensitivity: 'standard' }, 'score')
			).not.toThrow()
			expect(() =>
				validateRangeBucketConfig({ type: 'tier', thresholds: [0, 500, 1000], sensitivity: 'standard' }, 'orderTotal')
			).not.toThrow()
			expect(() =>
				validateRangeBucketConfig({ type: 'date', granularity: 'month', sensitivity: 'standard' }, 'createdAt')
			).not.toThrow()
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 500 }, 'metric', { sensitivity: 'standard' })
			).not.toThrow()
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 500 }, 'metric', {
					policy: { fieldPolicies: { metric: 'standard' } }
				})
			).not.toThrow()
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 2000 }, 'customMetric', {
					policy: { fieldPolicies: { customMetric: { classification: 'standard', minStep: 2000 } } }
				})
			).not.toThrow()

			expect(warnSpy).not.toHaveBeenCalled()
			warnSpy.mockRestore()
		})

		it('keeps English keyword heuristics as defense-in-depth escalation even when sensitivity: "standard" is declared', () => {
			// Declaring 'standard' cannot downgrade a sensitive English field
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 25_000, sensitivity: 'standard' }, 'salary')
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 25_000, sensitivity: 'standard' }, 'employee.base_salary')
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 1_000_000, sensitivity: 'standard' }, 'user_ssn')
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
			expect(() =>
				validateRangeBucketConfig({ type: 'date', granularity: 'year', sensitivity: 'standard' }, 'birthday')
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)

			// Even with allowSensitiveBucket: true, per-class floors still escalate over 'standard'
			expect(() =>
				validateRangeBucketConfig(
					{ type: 'stepped', step: 500, sensitivity: 'standard', allowSensitiveBucket: true },
					'salary'
				)
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				validateRangeBucketConfig(
					{ type: 'date', granularity: 'month', sensitivity: 'standard', allowSensitiveBucket: true },
					'dob'
				)
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Policy-level sensitive classification also escalates config-level 'standard'
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 25_000, sensitivity: 'standard' }, 'maas', {
					policy: { fieldPolicies: { maas: 'financial' } }
				})
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)
		})
	})

	describe('3. Documented Migration Opt-Out (requireClassification: false)', () => {
		it('allows unclassified coarse configs with a warning when opted out, while still enforcing width, date, and heuristic guards', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 1000 }, 'maas', {
					policy: { requireClassification: false }
				})
			).not.toThrow()
			expect(warnSpy).toHaveBeenCalledTimes(1)
			expect(warnSpy.mock.calls[0][0]).toMatch(/requireClassification: false/)

			// Direct option also works
			expect(() =>
				validateRangeBucketConfig({ type: 'date', granularity: 'month' }, 'dogum_tarihi', {
					requireClassification: false
				})
			).not.toThrow()
			expect(warnSpy).toHaveBeenCalledTimes(2)

			// Universal width and day-precision floors still hold under opt-out
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 50 }, 'maas', {
					policy: { requireClassification: false }
				})
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				validateRangeBucketConfig({ type: 'date', granularity: 'day' }, 'dogum_tarihi', {
					policy: { requireClassification: false }
				})
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// English sensitive heuristics still block under opt-out
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 25_000 }, 'salary', {
					policy: { requireClassification: false }
				})
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)

			// Explicit per-call requireClassification: true overrides policy requireClassification: false
			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 1000 }, 'maas', {
					requireClassification: true,
					policy: { requireClassification: false }
				})
			).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

			warnSpy.mockRestore()
		})
	})

	describe('4. Consistent Enforcement Across All Entry Points', () => {
		it('enforces explicit classification in direct compute*Bucket and resolveBucketsForRange entry points', () => {
			// Undeclared calls fail closed
			expect(() => computeDateBucket('2026-03-15', 'month')).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)
			expect(() => computeDateBucket('2026-03-15', 'year', 'dogum_tarihi')).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)
			expect(() => computeSteppedBucket(50_000, 1000)).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)
			expect(() => computeSteppedBucket(12345678901, 1000, 0, 'tckn')).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)
			expect(() => computeTierBucket(50_000, [0, 10_000, 50_000])).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)
			expect(() => computeTierBucket(50_000, [0, 10_000, 50_000], 'maas')).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)
			expect(() => computeRangeBucket(50_000, { type: 'stepped', step: 1000 }, 'maas')).toThrow(
				/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/
			)
			expect(() =>
				resolveBucketsForRange('>=', 50_000, { type: 'stepped', step: 1000, min: 0, max: 100_000 }, undefined, 'maas')
			).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

			// Explicit sensitivity: 'standard' succeeds cleanly with zero warnings
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			expect(computeDateBucket('2026-03-15', 'month', 'createdAt', { sensitivity: 'standard' })).toBe('2026-03')
			expect(computeSteppedBucket(50_000, 1000, 0, 'orderTotal', { sensitivity: 'standard' })).toBe('50000-50999')
			expect(computeTierBucket(50_000, [0, 10_000, 50_000], 'orderTotal', { sensitivity: 'standard' })).toBe('>=50000')
			expect(computeRangeBucket(50_000, { type: 'stepped', step: 1000, sensitivity: 'standard' }, 'orderTotal')).toBe(
				'50000-50999'
			)
			expect(
				Array.from(
					resolveBucketsForRange(
						'==',
						50_000,
						{ type: 'stepped', step: 1000, sensitivity: 'standard' },
						undefined,
						'orderTotal'
					)
				)
			).toEqual(['50000-50999'])
			expect(warnSpy).not.toHaveBeenCalled()

			// Migration opt-out succeeds with warning across direct entry points
			expect(computeDateBucket('2026-03-15', 'month', 'dogum_tarihi', { requireClassification: false })).toBe('2026-03')
			expect(computeSteppedBucket(50_000, 1000, 0, 'maas', { requireClassification: false })).toBe('50000-50999')
			expect(computeTierBucket(50_000, [0, 10_000, 50_000], 'maas', { requireClassification: false })).toBe('>=50000')
			expect(warnSpy).toHaveBeenCalledTimes(3)
			warnSpy.mockRestore()
		})

		it('enforces explicit classification across CSearchIndex constructor, setRangeBuckets, computeRangeBucket, and resolveBucketsForRange', () => {
			// Undeclared fails closed
			expect(
				() =>
					new CSearchIndex('classification-hmac-key', ['tckn'], {
						rangeBuckets: { tckn: { type: 'stepped', step: 10_000 } }
					})
			).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

			const idx = new CSearchIndex('classification-hmac-key', [])
			expect(() => idx.setRangeBuckets({ maas: { type: 'stepped', step: 10_000 } })).toThrow(
				/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/
			)
			expect(() => idx.computeRangeBucket(1000, { type: 'stepped', step: 1000 }, 'maas')).toThrow(
				/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/
			)
			expect(() =>
				idx.resolveBucketsForRange('==', 1000, { type: 'stepped', step: 1000 }, undefined, 'maas')
			).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

			// Explicit classification via config.sensitivity and rangeBucketPolicy.fieldPolicies succeeds cleanly
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const classifiedIdx = new CSearchIndex('classification-hmac-key', ['score', 'tckn'], {
				allowSensitiveBucket: true,
				rangeBucketPolicy: {
					fieldPolicies: { tckn: 'identifier' }
				},
				rangeBuckets: {
					score: { type: 'stepped', step: 100, sensitivity: 'standard' },
					tckn: { type: 'stepped', step: 1_000_000 }
				}
			})
			expect(classifiedIdx.computeRangeBucket(250, 'score')).toBe('200-299')
			expect(
				classifiedIdx.computeRangeBucket(250, { type: 'stepped', step: 100 }, 'adHocMetric', { sensitivity: 'standard' })
			).toBe('200-299')
			expect(
				Array.from(
					classifiedIdx.resolveBucketsForRange(
						'==',
						250,
						{ type: 'stepped', step: 100 },
						undefined,
						'adHocMetric',
						{ sensitivity: 'standard' }
					)
				)
			).toEqual(['200-299'])
			expect(warnSpy).not.toHaveBeenCalled()

			// Migration opt-out via rangeBucketPolicy: { requireClassification: false }
			const legacyIdx = new CSearchIndex('classification-hmac-key', ['maas'], {
				rangeBucketPolicy: { requireClassification: false },
				rangeBuckets: { maas: { type: 'stepped', step: 10_000 } }
			})
			expect(legacyIdx.computeRangeBucket(50_000, 'maas')).toBe('50000-59999')
			expect(warnSpy).toHaveBeenCalled()
			warnSpy.mockRestore()
		})

		it('enforces explicit classification in rewriteEncryptedFilters, CFlatClientDataProvider, and prepareOutboundFilter', async () => {
			// rewriteEncryptedFilters rejects unclassified non-English fields across rangeBuckets, rangeBucketFields, and fields
			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.GreaterThan, field: { tckn: 50_000_000_000 }, active: true },
					{ rangeBuckets: { tckn: { type: 'stepped', step: 10_000, min: 10_000_000_000, max: 99_999_999_999 } } }
				)
			).rejects.toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Equal, field: { maas: 50_000 }, active: true },
					{ rangeBucketFields: { maas: { column: 'maas_bkt', config: { type: 'stepped', step: 10_000 } } } }
				)
			).rejects.toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

			await expect(
				rewriteEncryptedFilters(
					{ operator: EDataFilterOperator.Equal, field: { dogum_tarihi: '1990-05-12' }, active: true },
					{ fields: { dogum_tarihi: { rangeBucket: { type: 'date', granularity: 'year' } } } }
				)
			).rejects.toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

			// Positive: explicit sensitivity (config, IRangeBucketFieldConfig, or fieldPolicies) succeeds cleanly
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const rewrittenStandard = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Equal, field: { score: 250 }, active: true },
				{ rangeBuckets: { score: { type: 'stepped', step: 100, sensitivity: 'standard' } } }
			)
			expect(rewrittenStandard.filters).toMatchObject({
				operator: EDataFilterOperator.In,
				field: { score_bucket: ['200-299'] }
			})

			const rewrittenFieldCfg = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Equal, field: { maas: 50_000 }, active: true },
				{
					rangeBucketFields: {
						maas: {
							column: 'maas_bkt',
							sensitivity: 'financial',
							allowSensitiveBucket: true,
							config: { type: 'stepped', step: 25_000 }
						}
					}
				}
			)
			expect(rewrittenFieldCfg.filters).toMatchObject({
				operator: EDataFilterOperator.In,
				field: { maas_bkt: ['50000-74999'] }
			})
			expect(warnSpy).not.toHaveBeenCalled()

			// Migration opt-out in rewriteEncryptedFilters
			const rewrittenOptOut = await rewriteEncryptedFilters(
				{ operator: EDataFilterOperator.Equal, field: { maas: 50_000 }, active: true },
				{
					rangeBucketPolicy: { requireClassification: false },
					rangeBuckets: { maas: { type: 'stepped', step: 25_000 } }
				}
			)
			expect(rewrittenOptOut.filters).toMatchObject({
				operator: EDataFilterOperator.In,
				field: { maas_bucket: ['50000-74999'] }
			})
			expect(warnSpy).toHaveBeenCalledTimes(1)

			// CFlatClientDataProvider rejects unclassified fields
			expect(
				() =>
					new CFlatClientDataProvider({
						idKey: 'id',
						encryption: {
							enabled: true,
							key: 'classification-aes-key-32bytes!!',
							hmacKey: 'classification-hmac-key',
							fields: ['tckn'],
							rangeBuckets: { tckn: { type: 'stepped', step: 1_000_000 } }
						}
					})
			).toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

			// prepareOutboundFilter rejects unclassified fields AND forwards rangeBucketPolicy (fieldPolicies & opt-out)
			const baseEnc: IProviderEncryptionOptions = {
				enabled: true,
				key: 'classification-aes-key-32bytes!!',
				hmacKey: 'classification-hmac-key',
				fields: ['tckn'],
				rangeBuckets: {
					tckn: { type: 'stepped', step: 1_000_000 }
				}
			}
			await expect(
				prepareOutboundFilter({ operator: EDataFilterOperator.Equal, field: { tckn: 12345678901 }, active: true }, baseEnc)
			).rejects.toThrow(/ERR_RANGE_BUCKET_UNCLASSIFIED_FIELD/)

			// Policy fieldPolicies forwarded by prepareOutboundFilter enforces sensitive class & opt-in
			await expect(
				prepareOutboundFilter(
					{ operator: EDataFilterOperator.Equal, field: { tckn: 12345678901 }, active: true },
					{
						...baseEnc,
						rangeBucketPolicy: { fieldPolicies: { tckn: 'identifier' } }
					}
				)
			).rejects.toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)

			const outboundOk = await prepareOutboundFilter(
				{ operator: EDataFilterOperator.Equal, field: { tckn: 12345678901 }, active: true },
				{
					...baseEnc,
					allowSensitiveBucket: true,
					rangeBucketPolicy: { fieldPolicies: { tckn: 'identifier' } }
				}
			)
			expect(outboundOk.field).toHaveProperty('tckn_bucket')

			// Migration opt-out forwarded by prepareOutboundFilter
			warnSpy.mockClear()
			const outboundOptOut = await prepareOutboundFilter(
				{ operator: EDataFilterOperator.Equal, field: { tckn: 12345678901 }, active: true },
				{
					...baseEnc,
					rangeBucketPolicy: { requireClassification: false }
				}
			)
			expect(outboundOptOut.field).toHaveProperty('tckn_bucket')
			expect(warnSpy).toHaveBeenCalledTimes(1)
			warnSpy.mockRestore()
		})
	})
})
