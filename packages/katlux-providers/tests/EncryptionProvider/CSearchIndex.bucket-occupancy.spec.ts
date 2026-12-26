import { describe, it, expect, vi, afterEach } from 'vitest'
import {
	CSearchIndex,
	CFlatClientDataProvider,
	validateRangeBucketPolicy,
	validateRangeBucketConfig,
	evaluateBucketOccupancy
} from '../../services'
import type { IRangeBucketPolicyOverride, TBucketOccupancyAction } from '../../services/types'

const TEST_HMAC_KEY = 'test-bucket-occupancy-hmac-key-material-32bytes!'

describe('CSearchIndex', () => {
	afterEach(() => {
		vi.restoreAllMocks()
	})

	describe('index-time k-anonymity (minBucketOccupancy)', () => {
		describe('policy option validation', () => {
			it.each([0, -1, -10, 1.5, NaN, Infinity, -Infinity, '5' as unknown as number])(
				'rejects invalid top-level minBucketOccupancy (%s) at construction and config validation time',
				(invalidValue) => {
					const policy: IRangeBucketPolicyOverride = {
						minBucketOccupancy: invalidValue
					}
					expect(() => validateRangeBucketPolicy(policy)).toThrow('ERR_BUCKET_OCCUPANCY_INVALID_CONFIG')
					expect(() =>
						new CSearchIndex(TEST_HMAC_KEY, [], {
							rangeBuckets: {
								score: { type: 'stepped', step: 100, sensitivity: 'standard' }
							},
							rangeBucketPolicy: policy
						})
					).toThrow('ERR_BUCKET_OCCUPANCY_INVALID_CONFIG')
					expect(() =>
						validateRangeBucketConfig(
							{ type: 'stepped', step: 100, sensitivity: 'standard' },
							'score',
							{ policy }
						)
					).toThrow('ERR_BUCKET_OCCUPANCY_INVALID_CONFIG')
				}
			)

			it('rejects invalid minBucketOccupancyAction at top-level and per-field policy', () => {
				expect(() =>
					new CSearchIndex(TEST_HMAC_KEY, [], {
						rangeBuckets: {
							score: { type: 'stepped', step: 100, sensitivity: 'standard' }
						},
						rangeBucketPolicy: {
							minBucketOccupancy: 3,
							minBucketOccupancyAction: 'ignore' as unknown as TBucketOccupancyAction
						}
					})
				).toThrow('ERR_BUCKET_OCCUPANCY_INVALID_CONFIG')

				expect(() =>
					validateRangeBucketPolicy({
						fieldPolicies: {
							score: {
								classification: 'standard',
								minBucketOccupancy: 0
							}
						}
					})
				).toThrow('ERR_BUCKET_OCCUPANCY_INVALID_CONFIG')

				expect(() =>
					validateRangeBucketPolicy({
						fieldPolicies: {
							score: {
								classification: 'standard',
								minBucketOccupancy: 2,
								minBucketOccupancyAction: 'silent' as unknown as TBucketOccupancyAction
							}
						}
					})
				).toThrow('ERR_BUCKET_OCCUPANCY_INVALID_CONFIG')
			})
		})

		describe('sparse datasets', () => {
			it('warns by default when any shadow bucket holds fewer than minBucketOccupancy rows', async () => {
				const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
				const index = new CSearchIndex(TEST_HMAC_KEY, [], {
					rangeBuckets: {
						score: { type: 'stepped', step: 100, sensitivity: 'standard' }
					},
					rangeBucketPolicy: {
						minBucketOccupancy: 3
					}
				})

				const rows = [
					{ id: 1, score: 110 },
					{ id: 2, score: 120 },
					{ id: 3, score: 130 }, // bucket 100..200 -> 3 rows (meets k=3)
					{ id: 4, score: 510 } // bucket 500..600 -> 1 row (below k=3)
				]

				await index.indexRows(rows)

				expect(warnSpy).toHaveBeenCalledTimes(1)
				const msg = String(warnSpy.mock.calls[0][0])
				expect(msg).toContain('k-anonymity')
				expect(msg).toContain('score')
				expect(msg).toContain('(1/3)')

				warnSpy.mockClear()
				const check = index.validateBucketOccupancy()
				expect(check.valid).toBe(false)
				expect(check.action).toBe('warn')
				expect(check.totalBucketsChecked).toBe(2)
				expect(check.violations).toHaveLength(1)
				expect(check.violations[0]).toMatchObject({
					field: 'score',
					occupancy: 1,
					minBucketOccupancy: 3
				})
			})

			it('throws ERR_BUCKET_OCCUPANCY_TOO_LOW when minBucketOccupancyAction is "throw"', async () => {
				const index = new CSearchIndex(TEST_HMAC_KEY, [], {
					rangeBuckets: {
						score: { type: 'stepped', step: 100, sensitivity: 'standard' }
					},
					rangeBucketPolicy: {
						minBucketOccupancy: 4,
						minBucketOccupancyAction: 'throw'
					}
				})

				const rows = [
					{ id: 1, score: 105 },
					{ id: 2, score: 150 },
					{ id: 3, score: 320 }
				]

				await expect(index.indexRows(rows)).rejects.toThrow('ERR_BUCKET_OCCUPANCY_TOO_LOW')
			})

			it('produces deterministic violation ordering and messages regardless of row insertion order', async () => {
				const rowsForward = [
					{ id: 1, score: 100, createdAt: '2025-01-10' },
					{ id: 2, score: 400, createdAt: '2025-05-12' },
					{ id: 3, score: 900, createdAt: '2025-09-20' }
				]
				const rowsReversed = [...rowsForward].reverse()

				const makeIndex = () => new CSearchIndex(TEST_HMAC_KEY, [], {
					rangeBuckets: {
						score: { type: 'stepped', step: 100, sensitivity: 'standard' },
						createdAt: { type: 'date', granularity: 'month', sensitivity: 'standard' }
					},
					rangeBucketPolicy: {
						minBucketOccupancy: 2,
						minBucketOccupancyAction: 'throw'
					}
				})

				let errForward = ''
				let errReversed = ''
				try {
					await makeIndex().indexRows(rowsForward)
				} catch (err) {
					errForward = err instanceof Error ? err.message : String(err)
				}
				try {
					await makeIndex().indexRows(rowsReversed)
				} catch (err) {
					errReversed = err instanceof Error ? err.message : String(err)
				}

				expect(errForward).toContain('ERR_BUCKET_OCCUPANCY_TOO_LOW')
				expect(errForward).toBe(errReversed)
			})

			it('supports per-field minBucketOccupancy and minBucketOccupancyAction via fieldPolicies', async () => {
				const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
				const index = new CSearchIndex(TEST_HMAC_KEY, [], {
					rangeBuckets: {
						score: { type: 'stepped', step: 100 },
						tierScore: { type: 'tier', thresholds: [100, 300, 500] }
					},
					rangeBucketPolicy: {
						fieldPolicies: {
							score: {
								classification: 'standard',
								minBucketOccupancy: 3,
								minBucketOccupancyAction: 'warn'
							},
							tierScore: {
								classification: 'standard',
								minBucketOccupancy: 2,
								minBucketOccupancyAction: 'throw'
							}
						}
					}
				})

				const rows = [
					{ id: 1, score: 100, tierScore: 50 },
					{ id: 2, score: 110, tierScore: 400 }
				]

				await expect(index.indexRows(rows)).rejects.toThrow('ERR_BUCKET_OCCUPANCY_TOO_LOW')
				expect(warnSpy).toHaveBeenCalledTimes(1)
				expect(String(warnSpy.mock.calls[0][0])).toContain('score')
			})

			it('enforces minBucketOccupancy through CFlatClientDataProvider encrypted setData', async () => {
				const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
				const provider = new CFlatClientDataProvider({
					idKey: 'id',
					encryption: {
						enabled: true,
						key: 'client-provider-occupancy-secret-key32!',
						fields: ['score'],
						hmacKey: TEST_HMAC_KEY,
						rangeBuckets: {
							score: { type: 'stepped', step: 100, sensitivity: 'standard' }
						},
						rangeBucketPolicy: {
							minBucketOccupancy: 3,
							minBucketOccupancyAction: 'throw'
						}
					}
				})

				await provider.setData([
					{ id: 1, score: 100 },
					{ id: 2, score: 500 }
				])

				expect(provider.error).toBeInstanceOf(Error)
				expect((provider.error as Error).message).toContain('ERR_BUCKET_OCCUPANCY_TOO_LOW')
				expect(warnSpy).toHaveBeenCalled()
			})
		})

		describe('dense datasets', () => {
			it('passes cleanly without warnings or errors when every bucket meets k', async () => {
				const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
				const index = new CSearchIndex(TEST_HMAC_KEY, [], {
					rangeBuckets: {
						score: { type: 'stepped', step: 100, sensitivity: 'standard' }
					},
					rangeBucketPolicy: {
						minBucketOccupancy: 5,
						minBucketOccupancyAction: 'throw'
					}
				})

				const rows = Array.from({ length: 25 }, (_, i) => ({
					id: i + 1,
					score: (i % 5) * 100 + (i % 50)
				}))

				await expect(index.indexRows(rows)).resolves.toBeUndefined()
				expect(warnSpy).not.toHaveBeenCalled()

				const result = index.validateBucketOccupancy()
				expect(result.valid).toBe(true)
				expect(result.violations).toEqual([])
				expect(result.totalBucketsChecked).toBe(5)
			})

			it('evaluates large bucket maps cheaply in O(F + B) time', () => {
				const bucketMap = new Map<string, { readonly size: number }>()
				for (let b = 0; b < 200; b++) {
					bucketMap.set(`b_${b}`, { size: 500 })
				}
				const allBuckets = new Map([['score', bucketMap]])

				const result = evaluateBucketOccupancy(allBuckets, {
					minBucketOccupancy: 10,
					minBucketOccupancyAction: 'throw'
				})
				expect(result.valid).toBe(true)
				expect(result.totalBucketsChecked).toBe(200)
				expect(result.violations).toHaveLength(0)
			})
		})

		describe('empty datasets', () => {
			it('does not warn or throw on an empty dataset even with action "throw"', async () => {
				const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
				const index = new CSearchIndex(TEST_HMAC_KEY, [], {
					rangeBuckets: {
						score: { type: 'stepped', step: 100, sensitivity: 'standard' }
					},
					rangeBucketPolicy: {
						minBucketOccupancy: 5,
						minBucketOccupancyAction: 'throw'
					}
				})

				await expect(index.indexRows([])).resolves.toBeUndefined()
				expect(warnSpy).not.toHaveBeenCalled()

				const result = index.validateBucketOccupancy()
				expect(result.valid).toBe(true)
				expect(result.totalBucketsChecked).toBe(0)
				expect(result.violations).toEqual([])
			})

			it('does not warn or throw when indexed rows have no populated bucket values', async () => {
				const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
				const index = new CSearchIndex(TEST_HMAC_KEY, [], {
					rangeBuckets: {
						score: { type: 'stepped', step: 100, sensitivity: 'standard' }
					},
					rangeBucketPolicy: {
						minBucketOccupancy: 5,
						minBucketOccupancyAction: 'throw'
					}
				})

				await expect(index.indexRows([{ id: 1, score: null }, { id: 2, score: undefined }])).resolves.toBeUndefined()
				expect(warnSpy).not.toHaveBeenCalled()
			})
		})

		describe('opt-out cases', () => {
			it('skips occupancy checks when minBucketOccupancy is omitted (undefined)', async () => {
				const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
				const index = new CSearchIndex(TEST_HMAC_KEY, [], {
					rangeBuckets: {
						score: { type: 'stepped', step: 100, sensitivity: 'standard' }
					},
					rangeBucketPolicy: {
						minBucketOccupancyAction: 'throw'
					}
				})

				await expect(index.indexRows([{ id: 1, score: 100 }])).resolves.toBeUndefined()
				expect(warnSpy).not.toHaveBeenCalled()

				const result = index.validateBucketOccupancy()
				expect(result.valid).toBe(true)
				expect(result.totalBucketsChecked).toBe(0)
				expect(result.violations).toEqual([])
			})

			it('allows single-row buckets when minBucketOccupancy is explicitly set to 1', async () => {
				const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
				const index = new CSearchIndex(TEST_HMAC_KEY, [], {
					rangeBuckets: {
						score: { type: 'stepped', step: 100, sensitivity: 'standard' }
					},
					rangeBucketPolicy: {
						minBucketOccupancy: 1,
						minBucketOccupancyAction: 'throw'
					}
				})

				await expect(index.indexRows([{ id: 1, score: 100 }, { id: 2, score: 900 }])).resolves.toBeUndefined()
				expect(warnSpy).not.toHaveBeenCalled()

				const result = index.validateBucketOccupancy()
				expect(result.valid).toBe(true)
				expect(result.totalBucketsChecked).toBe(2)
				expect(result.violations).toEqual([])
			})
		})
	})
})
