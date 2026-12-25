import { describe, it, expect, vi } from 'vitest'
import {
	DEFAULT_MAX_BUCKET_COUNT,
	validateRangeBucketConfig,
	validateObservedSteppedBuckets,
	computeRangeBucket,
	computeRangeBucketUnchecked,
	computeTierBucket,
	getTierBucketRange,
	resolveBucketsForRange,
	resolveBucketsForRangeUnchecked
} from '#providers/EncryptionProvider/rangeBucketing'
import { CSearchIndex } from '#providers/EncryptionProvider/CSearchIndex'
import { rewriteEncryptedFilters } from '#providers/EncryptionProvider/rewriteEncryptedFilters'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { EDataFilterOperator } from '#providers/types'

describe('validateRangeBucketConfig', () => {
	describe('1. Open-ended stepped range bucket count cap at index time (CSearchIndex & CFlatClientDataProvider)', () => {
		it('rejects open-ended stepped configs once distinct observed buckets exceed DEFAULT_MAX_BUCKET_COUNT without allowNarrowStep', async () => {
			const idx = new CSearchIndex('cap-test-hmac-key', [], {
				kdfIterations: 1000,
				rangeBuckets: {
					score: { type: 'stepped', step: 100, sensitivity: 'standard' }
				}
			})

			// Positive: exactly DEFAULT_MAX_BUCKET_COUNT (200) distinct buckets succeed cleanly
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			for (let i = 0; i < DEFAULT_MAX_BUCKET_COUNT; i++) {
				await idx.indexRow({ id: i, score: i * 100 })
			}
			expect(idx.getBucketsForField('score').size).toBe(DEFAULT_MAX_BUCKET_COUNT)
			expect(warnSpy).not.toHaveBeenCalled()

			// Duplicate bucket values on existing buckets still succeed
			await idx.indexRow({ id: 999, score: 50 })
			expect(idx.getBucketsForField('score').size).toBe(DEFAULT_MAX_BUCKET_COUNT)

			// Negative: 201st distinct bucket throws ERR_BUCKET_STEP_TOO_NARROW and does not mutate bucket set
			await expect(idx.indexRow({ id: 1000, score: DEFAULT_MAX_BUCKET_COUNT * 100 })).rejects.toThrow(
				/ERR_BUCKET_STEP_TOO_NARROW/
			)
			expect(idx.getBucketsForField('score').size).toBe(DEFAULT_MAX_BUCKET_COUNT)
			warnSpy.mockRestore()
		})

		it('rejects sparse wide observed domains on open-ended stepped configs even with few rows', async () => {
			const idx = new CSearchIndex('cap-test-hmac-key', [], {
				kdfIterations: 1000,
				rangeBuckets: {
					maas: { type: 'stepped', step: 100, sensitivity: 'standard' }
				}
			})

			// Row 1 alone has observed span = 1 bucket -> succeeds
			await idx.indexRow({ id: 1, maas: 10_000 })
			expect(idx.getBucketsForField('maas').size).toBe(1)

			// Row 2 expands observed domain to [10_000, 500_000] (4,901 buckets > 200) -> throws
			await expect(idx.indexRow({ id: 2, maas: 500_000 })).rejects.toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(idx.getBucketsForField('maas').size).toBe(1)
		})

		it('enforces observed cap when only min/floor or only max/ceiling is configured', async () => {
			const floorOnly = new CSearchIndex('cap-test-hmac-key', [], {
				kdfIterations: 1000,
				rangeBuckets: {
					amount: { type: 'stepped', step: 100, min: 0, sensitivity: 'standard' }
				}
			})
			// Positive: within 200 buckets from min: 0
			await floorOnly.indexRow({ id: 1, amount: 19_950 })
			expect(floorOnly.getBucketsForField('amount').has('19900-19999')).toBe(true)
			// Negative: 20_000 creates 201-bucket span from min: 0
			await expect(floorOnly.indexRow({ id: 2, amount: 20_000 })).rejects.toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			const ceilingOnly = new CSearchIndex('cap-test-hmac-key', [], {
				kdfIterations: 1000,
				rangeBuckets: {
					amount: { type: 'stepped', step: 100, ceiling: 20_000, sensitivity: 'standard' }
				}
			})
			// Positive: within 200 buckets of ceiling: 20_000
			await ceilingOnly.indexRow({ id: 1, amount: 100 })
			expect(ceilingOnly.getBucketsForField('amount').has('100-199')).toBe(true)
			// Negative: 0 creates 201-bucket span to ceiling: 20_000
			await expect(ceilingOnly.indexRow({ id: 2, amount: 0 })).rejects.toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		})

		it('enforces custom maxBucketCount, propagates errors through indexRows and CFlatClientDataProvider, and handles precomputed buckets', async () => {
			const idx = new CSearchIndex('cap-test-hmac-key', [], {
				kdfIterations: 1000,
				rangeBuckets: {
					metric: { type: 'stepped', step: 100, maxBucketCount: 5, sensitivity: 'standard' }
				}
			})

			// Positive: 5 buckets via indexRows succeeds
			await idx.indexRows([
				{ id: 1, metric: 0 },
				{ id: 2, metric: 100 },
				{ id: 3, metric: 200 },
				{ id: 4, metric: 300 },
				{ id: 5, metric: 400 }
			])
			expect(idx.getBucketsForField('metric').size).toBe(5)

			// Negative: 6th bucket rejects through indexRows (not swallowed by Promise.allSettled)
			await expect(idx.indexRows([{ id: 6, metric: 500 }])).rejects.toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Negative: pre-encrypted row with wide precomputed bucket rejects
			const preEncIdx = new CSearchIndex('cap-test-hmac-key', [], {
				kdfIterations: 1000,
				rangeBuckets: {
					metric: { type: 'stepped', step: 100, maxBucketCount: 5, sensitivity: 'standard' }
				}
			})
			await preEncIdx.indexRow({ id: 1, metric: { __encrypted: true, ciphertext: 'a', iv: 'b' }, metric_bucket: '0-99' })
			await expect(
				preEncIdx.indexRow({ id: 2, metric: { __encrypted: true, ciphertext: 'c', iv: 'd' }, metric_bucket: '1000-1099' })
			).rejects.toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Negative: CFlatClientDataProvider.setData captures observed cap error on provider.error and does not ingest data
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				encryption: {
					enabled: true,
					key: 'cap-test-aes-key-32bytes-padding!',
					hmacKey: 'cap-test-hmac-key',
					kdfIterations: 1000,
					fields: ['metric'],
					rangeBuckets: {
						metric: { type: 'stepped', step: 100, maxBucketCount: 3, sensitivity: 'standard' }
					}
				}
			})
			await provider.setData([
				{ id: 1, metric: 0 },
				{ id: 2, metric: 1000 }
			])
			expect(provider.error).toBeInstanceOf(Error)
			expect((provider.error as Error).message).toMatch(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(provider.allData).toHaveLength(0)
			warnSpy.mockRestore()
		})

		it('allows exceeding observed bucket cap when allowNarrowStep: true is explicitly set (with single warning per field)', async () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const idx = new CSearchIndex('cap-test-hmac-key', [], {
				kdfIterations: 1000,
				rangeBuckets: {
					maas: { type: 'stepped', step: 100, maxBucketCount: 3, sensitivity: 'standard', allowNarrowStep: true }
				}
			})

			await idx.indexRows([
				{ id: 1, maas: 0 },
				{ id: 2, maas: 500 },
				{ id: 3, maas: 1000 },
				{ id: 4, maas: 2000 }
			])
			expect(idx.getBucketsForField('maas').size).toBe(4)
			expect(warnSpy).toHaveBeenCalledTimes(1)
			expect(warnSpy.mock.calls[0][0]).toMatch(/High-density observed stepped buckets/)
			warnSpy.mockRestore()
		})
	})

	describe('2. Open-ended stepped range bucket count cap at query time (resolveBucketsForRange & rewriteEncryptedFilters)', () => {
		it('rejects open-ended between, one-sided floor/ceiling, large IN, and dense knownBuckets without allowNarrowStep', async () => {
			const openCfg = { type: 'stepped' as const, step: 100, sensitivity: 'standard' as const }
			const floorCfg = { type: 'stepped' as const, step: 100, floor: 0, sensitivity: 'standard' as const }
			const ceilingCfg = { type: 'stepped' as const, step: 100, ceiling: 500_000, sensitivity: 'standard' as const }

			// Negative: between producing > 200 buckets
			expect(() => resolveBucketsForRange('between', [0, 500_000], openCfg, undefined, 'maas')).toThrow(
				/ERR_BUCKET_STEP_TOO_NARROW/
			)
			// Negative: one-sided floor/ceiling producing > 200 buckets
			expect(() => resolveBucketsForRange('<=', 500_000, floorCfg, undefined, 'maas')).toThrow(
				/ERR_BUCKET_STEP_TOO_NARROW/
			)
			expect(() => resolveBucketsForRange('>=', 0, ceilingCfg, undefined, 'maas')).toThrow(
				/ERR_BUCKET_STEP_TOO_NARROW/
			)
			// Negative: IN producing > 200 distinct buckets
			const manyValues = Array.from({ length: 205 }, (_, i) => i * 100)
			expect(() => resolveBucketsForRange('in', manyValues, openCfg, undefined, 'maas')).toThrow(
				/ERR_BUCKET_STEP_TOO_NARROW/
			)
			// Negative: knownBuckets with wide observed domain
			expect(() =>
				resolveBucketsForRange('>', 500, openCfg, ['0-99', '500000-500099'], 'maas')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Negative: rewriteEncryptedFilters enforces cap on both generated ranges and knownBuckets
			await expect(
				rewriteEncryptedFilters(
					{ field: { maas: [0, 500_000] }, operator: EDataFilterOperator.Between, active: true },
					{ rangeBuckets: { maas: openCfg } }
				)
			).rejects.toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			await expect(
				rewriteEncryptedFilters(
					{ field: { maas: 1000 }, operator: EDataFilterOperator.GreaterThan, active: true },
					{ rangeBuckets: { maas: openCfg }, knownBuckets: { maas: ['0-99', '500000-500099'] } }
				)
			).rejects.toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Positive: queries within the bucket cap succeed cleanly without warnings
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			expect(resolveBucketsForRange('between', [0, 10_000], openCfg, undefined, 'maas').size).toBe(101)
			expect(resolveBucketsForRange('<=', 10_000, floorCfg, undefined, 'maas').size).toBe(101)
			expect(resolveBucketsForRange('>', 1000, openCfg, ['0-99', '5000-5099'], 'maas').size).toBe(1)
			expect(warnSpy).not.toHaveBeenCalled()

			// Positive: allowNarrowStep: true permits > 200 buckets with a warning (still bounded by MAX_GENERATED_BUCKETS)
			const narrowOpenCfg = { type: 'stepped' as const, step: 100, sensitivity: 'standard' as const, allowNarrowStep: true }
			expect(resolveBucketsForRange('between', [0, 25_000], narrowOpenCfg, undefined, 'maas').size).toBe(251)
			expect(warnSpy).toHaveBeenCalledTimes(1)
			expect(() =>
				resolveBucketsForRange('between', [0, 20_000_000], narrowOpenCfg, undefined, 'maas')
			).toThrow(/ERR_BUCKET_RANGE_UNBOUNDED/)
			warnSpy.mockRestore()
		})

		it('validates observed stepped buckets via validateObservedSteppedBuckets directly', () => {
			const cfg = { type: 'stepped' as const, step: 100, maxBucketCount: 4, sensitivity: 'standard' as const }
			expect(() => validateObservedSteppedBuckets(cfg, ['0-99', '100-199', '200-299', '300-399'], 'score')).not.toThrow()
			expect(() => validateObservedSteppedBuckets(cfg, ['0-99', '400-499'], 'score')).toThrow(
				/ERR_BUCKET_STEP_TOO_NARROW/
			)
		})
	})

	describe('3. Non-finite tier threshold rejection (NaN, Infinity, -Infinity, non-numbers)', () => {
		it('throws ERR_BUCKET_INVALID_THRESHOLDS for NaN, Infinity, -Infinity, and non-numeric thresholds across all entry points', async () => {
			const invalidThresholdLists: number[][] = [
				[Number.NaN],
				[0, Number.NaN, 1000],
				[0, Number.NaN, 5],
				[Number.POSITIVE_INFINITY],
				[0, Number.POSITIVE_INFINITY],
				[Number.NEGATIVE_INFINITY, 1000],
				['100' as unknown as number, 500]
			]

			for (const thresholds of invalidThresholdLists) {
				expect(() =>
					validateRangeBucketConfig({ type: 'tier', thresholds, sensitivity: 'standard' }, 'score')
				).toThrow(/ERR_BUCKET_INVALID_THRESHOLDS/)

				expect(() =>
					validateRangeBucketConfig({ type: 'threshold', thresholds, sensitivity: 'standard' }, 'score')
				).toThrow(/ERR_BUCKET_INVALID_THRESHOLDS/)

				expect(() =>
					computeTierBucket(250, thresholds, { fieldName: 'score', sensitivity: 'standard' })
				).toThrow(/ERR_BUCKET_INVALID_THRESHOLDS/)

				expect(() =>
					computeRangeBucket(250, { type: 'tier', thresholds, sensitivity: 'standard' }, 'score')
				).toThrow(/ERR_BUCKET_INVALID_THRESHOLDS/)

				expect(() =>
					resolveBucketsForRange('>', 100, { type: 'tier', thresholds, sensitivity: 'standard' }, undefined, 'score')
				).toThrow(/ERR_BUCKET_INVALID_THRESHOLDS/)
			}

			expect(
				() =>
					new CSearchIndex('tier-test-hmac-key', [], {
						rangeBuckets: {
							score: { type: 'tier', thresholds: [0, Number.NaN, 1000], sensitivity: 'standard' }
						}
					})
			).toThrow(/ERR_BUCKET_INVALID_THRESHOLDS/)

			await expect(
				rewriteEncryptedFilters(
					{ field: { score: 250 }, operator: EDataFilterOperator.GreaterThan, active: true },
					{
						rangeBuckets: {
							score: { type: 'tier', thresholds: [0, Number.POSITIVE_INFINITY], sensitivity: 'standard' }
						}
					}
				)
			).rejects.toThrow(/ERR_BUCKET_INVALID_THRESHOLDS/)
		})

		it('accepts finite positive/negative/unsorted tier thresholds cleanly and keeps unchecked helpers resilient', () => {
			// Positive: valid finite thresholds (including negative and unsorted)
			expect(() =>
				validateRangeBucketConfig({ type: 'tier', thresholds: [1000, -1000, 0], sensitivity: 'standard' }, 'delta')
			).not.toThrow()
			expect(computeTierBucket(-1500, [1000, -1000, 0], { sensitivity: 'standard' })).toBe('<-1000')
			expect(computeTierBucket(-500, [1000, -1000, 0], { sensitivity: 'standard' })).toBe('-1000--1')
			expect(computeTierBucket(500, [1000, -1000, 0], { sensitivity: 'standard' })).toBe('0-999')
			expect(computeTierBucket(1500, [1000, -1000, 0], { sensitivity: 'standard' })).toBe('>=1000')

			// Unchecked core helpers filter non-finite thresholds safely before sorting
			expect(computeRangeBucketUnchecked(500, { type: 'tier', thresholds: [1000, Number.NaN, 0] })).toBe('0-999')
			expect(computeRangeBucketUnchecked(500, { type: 'tier', thresholds: [Number.NaN, Infinity] })).toBeUndefined()
			expect(getTierBucketRange('0-999', [1000, Number.NaN, 0])).toEqual({ min: 0, max: 1000 })
			expect(getTierBucketRange('0-999', [Number.NaN])).toBeNull()
			expect(
				Array.from(resolveBucketsForRangeUnchecked('>', 500, { type: 'tier', thresholds: [1000, Number.NaN, 0] }))
			).toEqual(['0-999', '>=1000'])
		})
	})

	describe('4. Unified stepped width floor check (without redundant rawStep <= 1 branch)', () => {
		it('preserves 1:1 single-value and floor error details for step <= 1 and narrow steps', () => {
			// Negative: step <= 1 reports both floor and 1:1 single-value detail
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 1, sensitivity: 'standard' }, 'score')).toThrow(
				/ERR_BUCKET_STEP_TOO_NARROW[\s\S]*minimum width 100[\s\S]*1:1 single-value/
			)
			expect(() => validateRangeBucketConfig({ type: 'stepped', step: 0.5, sensitivity: 'standard' }, 'score')).toThrow(
				/ERR_BUCKET_STEP_TOO_NARROW[\s\S]*minimum width 100[\s\S]*1:1 single-value/
			)
			expect(() =>
				validateRangeBucketConfig(
					{ type: 'stepped', step: 1, sensitivity: 'financial', allowSensitiveBucket: true },
					'salary'
				)
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW[\s\S]*per-class minimum floor 10000 \(financial\)[\s\S]*1:1 single-value/)

			// Negative: step > 1 but < floor reports minimum width without 1:1 single-value
			let errMsg = ''
			try {
				validateRangeBucketConfig({ type: 'stepped', step: 50, sensitivity: 'standard' }, 'score')
			} catch (e) {
				errMsg = (e as Error).message
			}
			expect(errMsg).toMatch(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(errMsg).toMatch(/minimum width 100/)
			expect(errMsg).not.toMatch(/1:1 single-value/)

			// Positive: allowNarrowStep permits step: 1 with a warning; step: 100 passes cleanly
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			expect(
				computeRangeBucket(500, { type: 'stepped', step: 1, sensitivity: 'standard', allowNarrowStep: true }, 'score')
			).toBe('500-500')
			expect(warnSpy).toHaveBeenCalledTimes(1)
			warnSpy.mockClear()

			expect(computeRangeBucket(550, { type: 'stepped', step: 100, sensitivity: 'standard' }, 'score')).toBe('500-599')
			expect(warnSpy).not.toHaveBeenCalled()
			warnSpy.mockRestore()
		})
	})
})
