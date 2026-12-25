import { describe, it, expect, vi } from 'vitest'
import {
	DEFAULT_MIN_BUCKET_STEP,
	SENSITIVE_RANGE_BUCKET_FIELDS,
	validateRangeBucketConfig,
	computeDateBucket,
	getDateBucketRange,
	computeSteppedBucket,
	getSteppedBucketRange,
	computeTierBucket,
	getTierBucketRange,
	computeRangeBucket,
	resolveBucketsForRange
} from '#providers/EncryptionProvider/rangeBucketing'
import { CSearchIndex } from '#providers/EncryptionProvider/CSearchIndex'
import { rewriteEncryptedFilters } from '#providers/EncryptionProvider/rewriteEncryptedFilters'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'
import { EDataFilterOperator } from '#providers/types'

describe('Encrypted Range Queries & Filtering via Plaintext Shadow Bucketing', () => {
	describe('1. Date / Timestamp Bucketing', () => {
		const sampleIso = '2026-03-15T14:30:00.000Z'
		const sampleTimestampMs = Date.parse(sampleIso)
		const sampleTimestampSec = Math.floor(sampleTimestampMs / 1000)

		it('computes year granularity bucket keys from ISO strings and timestamps', () => {
			expect(computeDateBucket(sampleIso, 'year', { sensitivity: 'standard' })).toBe('2026')
			expect(computeDateBucket(sampleTimestampMs, 'year', { sensitivity: 'standard' })).toBe('2026')
			expect(computeDateBucket(sampleTimestampSec, 'year', { sensitivity: 'standard' })).toBe('2026')

			const range = getDateBucketRange('2026', 'year')
			expect(range).not.toBeNull()
			expect(range!.min).toBe(Date.UTC(2026, 0, 1, 0, 0, 0, 0))
			expect(range!.max).toBe(Date.UTC(2026, 11, 31, 23, 59, 59, 999))
		})

		it('computes quarter granularity bucket keys (Q1..Q4)', () => {
			expect(computeDateBucket('2026-01-10', 'quarter', { sensitivity: 'standard' })).toBe('2026-Q1')
			expect(computeDateBucket('2026-03-31', 'quarter', { sensitivity: 'standard' })).toBe('2026-Q1')
			expect(computeDateBucket('2026-04-01', 'quarter', { sensitivity: 'standard' })).toBe('2026-Q2')
			expect(computeDateBucket('2026-07-15', 'quarter', { sensitivity: 'standard' })).toBe('2026-Q3')
			expect(computeDateBucket('2026-12-25', 'quarter', { sensitivity: 'standard' })).toBe('2026-Q4')

			const q1Range = getDateBucketRange('2026-Q1', 'quarter')
			expect(q1Range!.min).toBe(Date.UTC(2026, 0, 1, 0, 0, 0, 0))
			expect(q1Range!.max).toBe(Date.UTC(2026, 3, 1, 0, 0, 0, 0) - 1)
		})

		it('computes month granularity bucket keys', () => {
			expect(computeDateBucket(sampleIso, 'month', { sensitivity: 'standard' })).toBe('2026-03')
			const monthRange = getDateBucketRange('2026-03', 'month')
			expect(monthRange!.min).toBe(Date.UTC(2026, 2, 1, 0, 0, 0, 0))
			expect(monthRange!.max).toBe(Date.UTC(2026, 3, 1, 0, 0, 0, 0) - 1)
		})

		it('computes ISO week granularity bucket keys when explicitly opted in', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const weekKey = computeDateBucket(sampleIso, 'week', { sensitivity: 'standard', allowNarrowGranularity: true })
			expect(weekKey).toMatch(/^2026-W\d{2}$/)
			const weekRange = getDateBucketRange(weekKey!, 'week')
			expect(weekRange).not.toBeNull()
			expect(weekRange!.max - weekRange!.min).toBe(7 * 86400000 - 1)
			warnSpy.mockRestore()
		})

		it('computes day granularity bucket keys when explicitly opted in', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			expect(computeDateBucket(sampleIso, 'day', { sensitivity: 'standard', allowNarrowGranularity: true })).toBe('2026-03-15')
			const dayRange = getDateBucketRange('2026-03-15', 'day')
			expect(dayRange!.min).toBe(Date.UTC(2026, 2, 15, 0, 0, 0, 0))
			expect(dayRange!.max).toBe(Date.UTC(2026, 2, 15, 23, 59, 59, 999))
			warnSpy.mockRestore()
		})

		it('resolves date bucket candidates across operators', () => {
			const config = { type: 'date' as const, granularity: 'quarter' as const, sensitivity: 'standard' as const }
			const known = ['2026-Q1', '2026-Q2', '2026-Q3', '2026-Q4', '2027-Q1']

			const greaterThanMarch = resolveBucketsForRange('>', '2026-03-15', config, known)
			// Q1 ends on March 31, which is > March 15, so Q1 and subsequent quarters are candidates
			expect(greaterThanMarch.has('2026-Q1')).toBe(true)
			expect(greaterThanMarch.has('2026-Q2')).toBe(true)
			expect(greaterThanMarch.has('2026-Q3')).toBe(true)

			const lessThanMarch = resolveBucketsForRange('<', '2026-03-15', config, known)
			expect(lessThanMarch.has('2026-Q1')).toBe(true)
			expect(lessThanMarch.has('2026-Q2')).toBe(false)
			expect(lessThanMarch.has('2027-Q1')).toBe(false)

			const between = resolveBucketsForRange('between', ['2026-04-01', '2026-09-30'], config, known)
			expect(between.has('2026-Q1')).toBe(false)
			expect(between.has('2026-Q2')).toBe(true)
			expect(between.has('2026-Q3')).toBe(true)
			expect(between.has('2026-Q4')).toBe(false)
		})
	})

	describe('2. Numeric Stepped Bucketing', () => {
		it('computes deterministic stepped bucket keys with fixed intervals', () => {
			expect(computeSteppedBucket(82500, 25000, 0, { sensitivity: 'standard' })).toBe('75000-99999')
			expect(computeSteppedBucket(0, 10000, 0, { sensitivity: 'standard' })).toBe('0-9999')
			expect(computeSteppedBucket(9999, 10000, 0, { sensitivity: 'standard' })).toBe('0-9999')
			expect(computeSteppedBucket(10000, 10000, 0, { sensitivity: 'standard' })).toBe('10000-19999')
			expect(computeSteppedBucket(24500, 10000, 0, { sensitivity: 'standard' })).toBe('20000-29999')
		})

		it('supports custom base minimum threshold', () => {
			expect(computeSteppedBucket(55000, 25000, 50000, { sensitivity: 'standard' })).toBe('50000-74999')
			expect(computeSteppedBucket(78000, 25000, 50000, { sensitivity: 'standard' })).toBe('75000-99999')
		})

		it('resolves interval ranges correctly', () => {
			const range = getSteppedBucketRange('75000-99999', 25000)
			expect(range).toEqual({ min: 75000, max: 100000 })
		})

		it('resolves eligible buckets for range queries on stepped bucketing', () => {
			const config = { type: 'stepped' as const, step: 25000, sensitivity: 'standard' as const }
			const known = ['0-24999', '25000-49999', '50000-74999', '75000-99999', '100000-124999']

			const gt82k = resolveBucketsForRange('>', 82000, config, known)
			expect(gt82k.has('0-24999')).toBe(false)
			expect(gt82k.has('50000-74999')).toBe(false)
			expect(gt82k.has('75000-99999')).toBe(true)
			expect(gt82k.has('100000-124999')).toBe(true)

			const lte50k = resolveBucketsForRange('<=', 50000, config, known)
			expect(lte50k.has('0-24999')).toBe(true)
			expect(lte50k.has('25000-49999')).toBe(true)
			expect(lte50k.has('50000-74999')).toBe(true) // 50000 is min of this bucket
			expect(lte50k.has('75000-99999')).toBe(false)

			const between = resolveBucketsForRange('between', [60000, 80000], config, known)
			expect(between.has('50000-74999')).toBe(true)
			expect(between.has('75000-99999')).toBe(true)
			expect(between.has('0-24999')).toBe(false)
			expect(between.has('100000-124999')).toBe(false)
		})
	})

	describe('3. Numeric Tier / Threshold Bucketing', () => {
		const thresholds = [0, 25000, 50000, 100000, 250000, 500000]

		it('maps values into discrete threshold ranges', () => {
			expect(computeTierBucket(-100, thresholds, { sensitivity: 'standard' })).toBe('<0')
			expect(computeTierBucket(0, thresholds, { sensitivity: 'standard' })).toBe('0-24999')
			expect(computeTierBucket(15000, thresholds, { sensitivity: 'standard' })).toBe('0-24999')
			expect(computeTierBucket(35000, thresholds, { sensitivity: 'standard' })).toBe('25000-49999')
			expect(computeTierBucket(75000, thresholds, { sensitivity: 'standard' })).toBe('50000-99999')
			expect(computeTierBucket(120000, thresholds, { sensitivity: 'standard' })).toBe('100000-249999')
			expect(computeTierBucket(300000, thresholds, { sensitivity: 'standard' })).toBe('250000-499999')
			expect(computeTierBucket(600000, thresholds, { sensitivity: 'standard' })).toBe('>=500000')
		})

		it('resolves tier ranges correctly', () => {
			expect(getTierBucketRange('<0', thresholds)).toEqual({ min: -Infinity, max: 0 })
			expect(getTierBucketRange('0-24999', thresholds)).toEqual({ min: 0, max: 25000 })
			expect(getTierBucketRange('>=500000', thresholds)).toEqual({ min: 500000, max: Infinity })
		})

		it('resolves eligible tier buckets for range queries without knownBuckets parameter', () => {
			const config = { type: 'tier' as const, thresholds, sensitivity: 'standard' as const }
			const gt80k = resolveBucketsForRange('>', 80000, config)
			expect(gt80k.has('0-24999')).toBe(false)
			expect(gt80k.has('25000-49999')).toBe(false)
			expect(gt80k.has('50000-99999')).toBe(true)
			expect(gt80k.has('100000-249999')).toBe(true)
			expect(gt80k.has('>=500000')).toBe(true)
		})
	})

	describe('4. CSearchIndex Integration & Candidate Intersect', () => {
		it('indexes rows into shadow buckets and intersects candidate record IDs', async () => {
			const index = new CSearchIndex('test-hmac-key', ['salary', 'birthDate'], {
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000, sensitivity: 'financial', allowSensitiveBucket: true },
					birthDate: { type: 'date', granularity: 'year', sensitivity: 'sensitiveDate', allowSensitiveBucket: true }
				}
			})

			const rows = [
				{ id: 1, name: 'Alice', salary: 45000, birthDate: '1990-05-12' },
				{ id: 2, name: 'Bob', salary: 85000, birthDate: '1995-08-20' },
				{ id: 3, name: 'Charlie', salary: 92000, birthDate: '1990-11-03' },
				{ id: 4, name: 'Diana', salary: 130000, birthDate: '2000-01-15' }
			]

			for (const r of rows) {
				await index.indexRow(r)
			}

			const salaryBuckets = index.getBucketsForField('salary')
			expect(salaryBuckets.has('25000-49999')).toBe(true)
			expect(salaryBuckets.has('75000-99999')).toBe(true)
			expect(salaryBuckets.has('125000-149999')).toBe(true)

			const birthBuckets = index.getBucketsForField('birthDate')
			expect(birthBuckets.has('1990')).toBe(true)
			expect(birthBuckets.has('1995')).toBe(true)
			expect(birthBuckets.has('2000')).toBe(true)

			// Candidate IDs for salary > 80000: Bob (2), Charlie (3), Diana (4)
			const salaryCandidateIds = index.getCandidateRecordIdsForRange('>', 80000, 'salary')
			expect(salaryCandidateIds.has(1)).toBe(false)
			expect(salaryCandidateIds.has(2)).toBe(true)
			expect(salaryCandidateIds.has(3)).toBe(true)
			expect(salaryCandidateIds.has(4)).toBe(true)

			// Candidate IDs for birthDate == 1990: Alice (1), Charlie (3)
			const birthCandidateIds = index.getCandidateRecordIdsForRange('==', '1990-01-01', 'birthDate')
			expect(birthCandidateIds.has(1)).toBe(true)
			expect(birthCandidateIds.has(3)).toBe(true)
			expect(birthCandidateIds.has(2)).toBe(false)
		})

		it('supports pre-computed bucket columns on encrypted envelope rows', async () => {
			const index = new CSearchIndex('test-hmac-key', ['salary'], {
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000, sensitivity: 'financial', allowSensitiveBucket: true }
				}
			})

			const precomputedRow = {
				id: 10,
				salary: { __encrypted: true, ciphertext: 'mock', iv: 'mock', tag: 'mock' },
				salary_bucket: '75000-99999'
			}

			await index.indexRow(precomputedRow)
			const entry = index.getEntry(precomputedRow, 'salary')
			expect(entry?.bucket).toBe('75000-99999')

			const candidateIds = index.getCandidateRecordIdsForRange('>', 80000, 'salary')
			expect(candidateIds.has(10)).toBe(true)
		})
	})

	describe('5. Two-Stage Provider Filtering Integration with CFlatClientDataProvider', () => {
		const passphrase = 'enterprise-range-secret-passphrase'
		const hmacKey = 'enterprise-range-hmac-key'

		it('performs Stage 1 coarse filtering on bucket indices followed by Stage 2 lazy page decryption verification', async () => {
			// Plaintext records with salaries across buckets
			const rawRecords = [
				{ id: 1, name: 'Alice', salary: 30000, department: 'Finance' },
				{ id: 2, name: 'Bob', salary: 76000, department: 'Engineering' },   // Bucket: 75000-99999
				{ id: 3, name: 'Charlie', salary: 88000, department: 'Engineering' }, // Bucket: 75000-99999
				{ id: 4, name: 'Diana', salary: 95000, department: 'Engineering' },   // Bucket: 75000-99999
				{ id: 5, name: 'Evan', salary: 140000, department: 'Executive' }
			]

			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: passphrase,
					hmacKey,
					fields: ['name', 'salary'],
					rangeBuckets: {
						salary: { type: 'stepped', step: 25000, sensitivity: 'financial', allowSensitiveBucket: true }
					}
				}
			})

			await provider.setData(rawRecords as any)

			// Verify that records in provider.allData are encrypted AES envelopes
			const firstRow = provider.allData[0] as any
			expect(firstRow.salary.__encrypted).toBe(true)
			expect(typeof firstRow.salary.ciphertext).toBe('string')

			// Query: salary >= 82000
			// Bucket 75000-99999 is matched in Stage 1 (candidate rows: Bob 76k, Charlie 88k, Diana 95k + Evan 140k).
			// In Stage 2, row decryption verifies exact comparison: Bob (76k) must be eliminated!
			provider.setFilter({
				operator: EDataFilterOperator.GreaterThanOrEqual,
				field: { salary: 82000 },
				active: true
			})

			await provider.loadPageData()

			// Verified page data must only contain Charlie, Diana, and Evan!
			const pageIds = provider.pageData.map((r: any) => r.id)
			expect(pageIds).not.toContain(1) // 30k
			expect(pageIds).not.toContain(2) // 76k eliminated by fine-grained Stage 2 check!
			expect(pageIds).toContain(3)     // 88k
			expect(pageIds).toContain(4)     // 95k
			expect(pageIds).toContain(5)     // 140k

			// Display rows must be fully decrypted
			const charlie = provider.pageData.find((r: any) => r.id === 3) as any
			expect(charlie.salary).toBe(88000)
			expect(charlie.name).toBe('Charlie')
		})

		it('seamlessly evaluates compound conjunctions combining unencrypted and encrypted bucket fields', async () => {
			const rawRecords = [
				{ id: 1, name: 'Alice', salary: 90000, department: 'Finance' },
				{ id: 2, name: 'Bob', salary: 92000, department: 'Engineering' },
				{ id: 3, name: 'Charlie', salary: 60000, department: 'Engineering' }
			]

			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: passphrase,
					hmacKey,
					fields: ['salary'],
					rangeBuckets: {
						salary: { type: 'stepped', step: 25000, sensitivity: 'financial', allowSensitiveBucket: true }
					}
				}
			})

			await provider.setData(rawRecords as any)

			// Filter: salary > 75000 AND department == 'Engineering'
			provider.setFilter({
				operator: EDataFilterOperator.And,
				field: [
					{ operator: EDataFilterOperator.GreaterThan, field: { salary: 75000 }, active: true },
					{ operator: EDataFilterOperator.Equal, field: { department: 'Engineering' }, active: true }
				],
				active: true
			})

			await provider.loadPageData()

			const pageIds = provider.pageData.map((r: any) => r.id)
			expect(pageIds).toEqual([2]) // Only Bob
		})

		it('supports sorting on encrypted fields with shadow buckets without warning', async () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				encryption: {
					enabled: true,
					key: passphrase,
					fields: ['salary'],
					rangeBuckets: {
						salary: { type: 'stepped', step: 25000, sensitivity: 'financial', allowSensitiveBucket: true }
					}
				}
			})

			provider.setSortList([{ field: 'salary', direction: 'desc' }])
			expect(warnSpy).not.toHaveBeenCalled()
			warnSpy.mockRestore()
		})
	})

	describe('7. Minimum Bucket Width Guards & Sensitive Field Warnings (DEBT-042)', () => {
		it('exposes DEFAULT_MIN_BUCKET_STEP and SENSITIVE_RANGE_BUCKET_FIELDS', () => {
			expect(DEFAULT_MIN_BUCKET_STEP).toBe(100)
			expect(SENSITIVE_RANGE_BUCKET_FIELDS).toEqual(
				expect.arrayContaining(['salary', 'age', 'birthDate', 'creditScore'])
			)
		})

		it('rejects narrow stepped bucket widths (<= 1, < DEFAULT_MIN_BUCKET_STEP, invalid <= 0 / NaN)', () => {
			expect(() => computeSteppedBucket(50000, 1, 0, { sensitivity: 'standard' })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => computeSteppedBucket(50000, 10, 0, { sensitivity: 'standard' })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => computeSteppedBucket(50000, 0, 0, { sensitivity: 'standard' })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => computeSteppedBucket(50000, -50, 0, { sensitivity: 'standard' })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => computeSteppedBucket(50000, Number.NaN, 0, { sensitivity: 'standard' })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() => computeRangeBucket(50000, { type: 'stepped', step: 5, sensitivity: 'standard' }, 'score')).toThrow(
				/ERR_BUCKET_STEP_TOO_NARROW/
			)
			expect(() =>
				resolveBucketsForRange(EDataFilterOperator.GreaterThan, 100, { type: 'stepped', step: 10, sensitivity: 'standard' }, undefined, 'score')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		})

		it('rejects stepped widths below custom minStep or minBucketWidth', () => {
			expect(() =>
				computeRangeBucket(1000, { type: 'stepped', step: 200, minBucketWidth: 500, sensitivity: 'standard' }, 'amount')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			expect(() =>
				validateRangeBucketConfig({ type: 'stepped', step: 50, minStep: 100, sensitivity: 'standard' }, 'amount')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		})

		it('rejects narrow tier threshold gaps unless allowNarrowStep or custom minStep is provided', () => {
			expect(() => computeTierBucket(15, [0, 10, 20], { sensitivity: 'standard' })).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
			expect(() =>
				computeRangeBucket(15, { type: 'tier', thresholds: [0, 10, 20], sensitivity: 'standard' }, 'rank')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Positive: broad tier bands succeed cleanly
			expect(computeTierBucket(35000, [0, 25000, 50000], { sensitivity: 'standard' })).toBe('25000-49999')
		})

		it('rejects narrow range bucket configs in CSearchIndex, rewriteEncryptedFilters, and CFlatClientDataProvider', async () => {
			expect(
				() =>
					new CSearchIndex('debt042-hmac-key', ['salary'], {
						rangeBuckets: {
							salary: { type: 'stepped', step: 1 }
						}
					})
			).toThrow(/ERR_RANGE_BUCKET_SENSITIVE_FIELD/)

			expect(
				() =>
					new CSearchIndex('debt042-hmac-key', ['salary'], {
						rangeBuckets: {
							salary: { type: 'stepped', step: 1, sensitivity: 'financial', allowSensitiveBucket: true }
						}
					})
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			const idx = new CSearchIndex('debt042-hmac-key', [])
			expect(() =>
				idx.setRangeBuckets({
					amount: { type: 'stepped', step: 10, sensitivity: 'standard' }
				})
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			await expect(
				rewriteEncryptedFilters(
					{ field: { amount: 50000 }, operator: EDataFilterOperator.GreaterThan, active: true },
					{
						rangeBuckets: {
							amount: { type: 'stepped', step: 10, sensitivity: 'standard' }
						}
					}
				)
			).rejects.toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			expect(
				() =>
					new CFlatClientDataProvider({
						idKey: 'id',
						encryption: {
							enabled: true,
							key: 'debt042-test-key-32bytes-padding!',
							hmacKey: 'debt042-hmac-key',
							fields: ['amount'],
							rangeBuckets: {
								amount: { type: 'stepped', step: 1, sensitivity: 'standard' }
							}
						}
					})
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)
		})

		it('allows valid widths >= DEFAULT_MIN_BUCKET_STEP and sensitive opt-in within policy floors cleanly without warning', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			expect(computeSteppedBucket(250, 100, 0, { sensitivity: 'standard' })).toBe('200-299')
			expect(computeRangeBucket(27, { type: 'stepped', step: 10, minStep: 10, sensitivity: 'age', allowSensitiveBucket: true }, 'age')).toBe('20-29')
			expect(
				computeRangeBucket(75000, { type: 'tier', thresholds: [0, 25000, 50000, 100000], sensitivity: 'financial', allowSensitiveBucket: true }, 'salary')
			).toBe('50000-99999')
			expect(
				computeRangeBucket('1990-05-12', { type: 'date', granularity: 'year', sensitivity: 'sensitiveDate', allowSensitiveBucket: true }, 'birthDate')
			).toBe('1990')

			expect(warnSpy).not.toHaveBeenCalled()
			warnSpy.mockRestore()
		})

		it('enforces per-class floors and allows explicit allowNarrowStep/allowNarrowGranularity opt-in with warnings', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			// Narrow financial bucket (500 < 10000 class floor) throws without allowNarrowStep
			expect(() =>
				computeRangeBucket(50500, { type: 'stepped', step: 500, sensitivity: 'financial', allowSensitiveBucket: true }, 'salary')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Narrow date granularity ('month' / 'day') on sensitive date throws without allowNarrowGranularity
			expect(() =>
				computeRangeBucket('1990-05-12', { type: 'date', granularity: 'month', sensitivity: 'sensitiveDate', allowSensitiveBucket: true }, 'dob')
			).toThrow(/ERR_BUCKET_STEP_TOO_NARROW/)

			// Explicit opt-in with allowNarrowStep warns and computes
			expect(
				computeRangeBucket(50500, { type: 'stepped', step: 10, sensitivity: 'financial', allowNarrowStep: true, allowSensitiveBucket: true }, 'salary')
			).toBe('50500-50509')
			expect(warnSpy).toHaveBeenCalledTimes(1)
			expect(warnSpy.mock.calls[0][0]).toMatch(/Narrow shadow bucket width/)

			warnSpy.mockClear()
			// Explicit opt-in with allowNarrowGranularity warns and computes
			expect(
				computeRangeBucket(
					'1990-05-12',
					{ type: 'date', granularity: 'day', sensitivity: 'sensitiveDate', allowNarrowGranularity: true, allowSensitiveBucket: true },
					'birthDate'
				)
			).toBe('1990-05-12')
			expect(warnSpy).toHaveBeenCalledTimes(1)
			expect(warnSpy.mock.calls[0][0]).toMatch(/High-sensitivity date field "birthDate"/)

			warnSpy.mockRestore()
		})
	})
})

