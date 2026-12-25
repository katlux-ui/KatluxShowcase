import { describe, it, expect, vi } from 'vitest'
import {
	normalizeServerFilter,
	shouldPostVerifyServerFilter,
	verifyServerCandidateRows
} from '#providers/DataProvider/candidateVerification'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'
import { CAPITreeServerDataProvider } from '#providers/DataProvider/CAPITreeServerDataProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider'
import { computeRangeBucketUnchecked } from '#providers/EncryptionProvider/rangeBucketing'
import { EDataFilterOperator, SEARCH_FILTER_NOT_OPERATOR, type IProviderEncryptionOptions } from '#providers/types'
import { evaluateFilter } from '#providers/utils/filterLogic'

describe('TASK-149: Candidate Verification for != and nin on Bucket-Only Encrypted Fields', () => {
	const steppedSalaryConfig = {
		type: 'stepped' as const,
		step: 25000,
		min: 0,
		max: 150000,
		sensitivity: 'financial' as const,
		allowSensitiveBucket: true
	}

	const bucketOnlyEncryption: IProviderEncryptionOptions = {
		enabled: true,
		key: 'task149-aes-encryption-key-material-32',
		kid: 'test-kid',
		fields: ['salary'],
		rangeBuckets: {
			salary: steppedSalaryConfig
		}
	}

	describe('1. shouldPostVerifyServerFilter & normalizeServerFilter', () => {
		it('activates post-verification for !=, nin, and operator aliases on bucket-only encrypted fields', () => {
			const filters: any[] = [
				{ operator: EDataFilterOperator.NotEqual, field: { salary: 82000 }, active: true },
				{ operator: '!==', field: { salary: 82000 }, active: true },
				{ operator: 'ne', field: { salary: 82000 }, active: true },
				{ operator: EDataFilterOperator.NotIn, field: { salary: [82000, 95000] }, active: true },
				{ operator: EDataFilterOperator.NotIn, field: { salary: new Set([82000, 95000]) }, active: true },
				{ operator: 'notIn', field: { salary: [82000] }, active: true },
				{ operator: 'notin', field: { salary: [82000] }, active: true },
				{ field: 'salary', operator: '!=', value: 82000, active: true },
				{ field: 'salary', operator: 'ne', value: 82000, active: true },
				{ field: 'salary', operator: 'notIn', value: [82000, 95000], active: true },
				{
					operator: EDataFilterOperator.And,
					field: [
						{ operator: EDataFilterOperator.Equal, field: { dept: 'eng' }, active: true },
						{ operator: EDataFilterOperator.NotEqual, field: { salary: 82000 }, active: true }
					],
					active: true
				},
				{
					operator: SEARCH_FILTER_NOT_OPERATOR,
					field: { operator: EDataFilterOperator.NotIn, field: { salary: [82000] }, active: true },
					active: true
				}
			]

			for (const filter of filters) {
				expect(
					shouldPostVerifyServerFilter(filter, bucketOnlyEncryption),
					`Expected post-verification for ${JSON.stringify(filter)}`
				).toBe(true)
			}
		})

		it('supports shadowBuckets alias and positive operators (==, in) on bucket-only fields', () => {
			const shadowEnc: any = {
				enabled: true,
				key: 'task149-aes-encryption-key-material-32',
				shadowBuckets: {
					salary: steppedSalaryConfig
				}
			}

			expect(
				shouldPostVerifyServerFilter(
					{ operator: EDataFilterOperator.NotEqual, field: { salary: 82000 }, active: true },
					shadowEnc
				)
			).toBe(true)
			expect(
				shouldPostVerifyServerFilter(
					{ operator: EDataFilterOperator.NotIn, field: { salary: [82000] }, active: true },
					shadowEnc
				)
			).toBe(true)
			expect(
				shouldPostVerifyServerFilter(
					{ operator: EDataFilterOperator.Equal, field: { salary: 82000 }, active: true },
					shadowEnc
				)
			).toBe(true)
			expect(
				shouldPostVerifyServerFilter(
					{ operator: EDataFilterOperator.In, field: { salary: [82000, 95000] }, active: true },
					shadowEnc
				)
			).toBe(true)
		})

		it('does NOT force unnecessary post-verification for exact blind-index-only != / nin queries (complementary negative case)', () => {
			const exactBlindIndexOnly: IProviderEncryptionOptions = {
				enabled: true,
				key: 'task149-aes-encryption-key-material-32',
				hmacKey: 'task149-hmac-blind-index-key-material!',
				searchIndex: true,
				fields: ['email']
			}

			expect(
				shouldPostVerifyServerFilter(
					{ operator: EDataFilterOperator.NotEqual, field: { email: 'alice@example.com' }, active: true },
					exactBlindIndexOnly
				)
			).toBe(false)
			expect(
				shouldPostVerifyServerFilter(
					{ operator: EDataFilterOperator.NotIn, field: { email: ['alice@example.com', 'bob@example.com'] }, active: true },
					exactBlindIndexOnly
				)
			).toBe(false)
		})

		it('canonicalizes operator aliases (ne, !==, notIn, notin) in normalizeServerFilter so verifyServerCandidateRows evaluates them accurately', () => {
			const rows = [
				{ id: 1, salary: 76000 },
				{ id: 2, salary: 82000 },
				{ id: 3, salary: 88000 },
				{ id: 4, salary: 95000 }
			]

			expect(normalizeServerFilter({ field: 'salary', operator: 'ne', value: 82000 })?.operator).toBe(
				EDataFilterOperator.NotEqual
			)
			expect(normalizeServerFilter({ field: 'salary', operator: 'notIn', value: [82000, 95000] })?.operator).toBe(
				EDataFilterOperator.NotIn
			)

			const neRes = verifyServerCandidateRows(
				rows,
				{ field: 'salary', operator: 'ne', value: 82000, active: true } as any,
				bucketOnlyEncryption
			)
			expect(neRes.verifiedRows.map(r => r.id)).toEqual([1, 3, 4])
			expect(neRes.discardedCount).toBe(1)

			const notInRes = verifyServerCandidateRows(
				rows,
				{ field: 'salary', operator: 'notIn', value: [82000, 95000], active: true } as any,
				bucketOnlyEncryption
			)
			expect(notInRes.verifiedRows.map(r => r.id)).toEqual([1, 3])
			expect(notInRes.discardedCount).toBe(2)
		})
	})

	describe('2. End-to-End CAPIFlatServerDataProvider on Bucket-Only Encrypted Fields', { timeout: 15000 }, () => {
		it('excludes matching rows for != and nin even when multiple distinct values share the same bucket', async () => {
			const aesKey = 'task149-aes-encryption-key-material-32'
			const cipher = new CWebCryptoEncryptionProvider(aesKey)

			// 4 rows share bucket '75000-99999' (76000, 82000, 88000, 95000), plus 2 rows in other buckets
			const plainRows = [
				{ id: 1, salary: 40000, dept: 'ops' },     // bucket: 25000-49999
				{ id: 2, salary: 76000, dept: 'eng' },     // bucket: 75000-99999
				{ id: 3, salary: 82000, dept: 'eng' },     // bucket: 75000-99999
				{ id: 4, salary: 88000, dept: 'sales' },   // bucket: 75000-99999
				{ id: 5, salary: 95000, dept: 'eng' },     // bucket: 75000-99999
				{ id: 6, salary: 120000, dept: 'exec' }    // bucket: 100000-124999
			]

			const serverRows = await Promise.all(
				plainRows.map(async r => ({
					id: r.id,
					dept: r.dept,
					salary: await cipher.encryptField(r.salary, { recordId: r.id, fieldName: 'salary' }),
					salary_bucket: computeRangeBucketUnchecked(r.salary, steppedSalaryConfig)
				}))
			)

			const createProvider = async (encryption: IProviderEncryptionOptions) => {
				const provider = new CAPIFlatServerDataProvider({
					idKey: 'id',
					pageSize: 10,
					apiUrl: '/api/salaries',
					encryption
				})
				await provider.setAPIUrl('/api/salaries')
				vi.spyOn((provider as any).requestProvider, 'registerRequest').mockImplementation(
					async (_url: any, opts: any) => {
						const { pageNumber = 1, pageSize = 10, filter } = opts?.body ?? opts?.query ?? {}
						const matched = serverRows.filter(r => evaluateFilter(filter, r))
						const start = (pageNumber - 1) * pageSize
						return {
							rows: matched.slice(start, start + pageSize),
							rowCount: matched.length
						}
					}
				)
				return provider
			}

			// 1. != on bounded bucket-only field: excludes ONLY id=3 (82000), keeps sibling bucket rows (76000, 88000, 95000)
			const pNeq = await createProvider(bucketOnlyEncryption)
			await pNeq.setFilter(
				{ operator: EDataFilterOperator.NotEqual, field: { salary: 82000 }, active: true },
				true
			)
			expect(pNeq.pageData.map((r: any) => r.id)).toEqual([1, 2, 4, 5, 6])

			// 2. nin (Array) on bounded bucket-only field: excludes id=3 (82000) and id=5 (95000), keeps id=2 (76000) and id=4 (88000)
			const pNin = await createProvider(bucketOnlyEncryption)
			await pNin.setFilter(
				{ operator: EDataFilterOperator.NotIn, field: { salary: [82000, 95000] }, active: true },
				true
			)
			expect(pNin.pageData.map((r: any) => r.id)).toEqual([1, 2, 4, 6])

			// 3. nin (Set) on unbounded bucket-only field (no min/max/knownBuckets -> Stage-1 match-all, Stage-2 excludes)
			const unboundedEnc: IProviderEncryptionOptions = {
				enabled: true,
				key: aesKey,
				kid: 'test-kid',
				fields: ['salary'],
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000, sensitivity: 'financial', allowSensitiveBucket: true }
				}
			}
			const pUnboundedNin = await createProvider(unboundedEnc)
			await pUnboundedNin.setFilter(
				{ operator: EDataFilterOperator.NotIn, field: { salary: new Set([76000, 82000]) }, active: true },
				true
			)
			expect(pUnboundedNin.pageData.map((r: any) => r.id)).toEqual([1, 4, 5, 6])

			// 4. Positive pair: == on bucket-only field keeps ONLY id=3 (82000), excluding sibling bucket rows
			const pEq = await createProvider(bucketOnlyEncryption)
			await pEq.setFilter(
				{ operator: EDataFilterOperator.Equal, field: { salary: 82000 }, active: true },
				true
			)
			expect(pEq.pageData.map((r: any) => r.id)).toEqual([3])
		})
	})

	describe('3. End-to-End CAPITreeServerDataProvider on Bucket-Only Encrypted Fields', () => {
		it('excludes matching tree nodes for != and nin when sibling values share a bucket', async () => {
			const aesKey = 'task149-aes-encryption-key-material-32'
			const cipher = new CWebCryptoEncryptionProvider(aesKey)

			const plainNodes = [
				{ id: 1, parentId: null, salary: 76000 }, // bucket: 75000-99999
				{ id: 2, parentId: null, salary: 82000 }, // bucket: 75000-99999 -> excluded by != 82000 & nin [82000, 95000]
				{ id: 3, parentId: null, salary: 95000 }  // bucket: 75000-99999 -> excluded by nin [82000, 95000]
			]

			const serverNodes = await Promise.all(
				plainNodes.map(async r => ({
					id: r.id,
					parentId: r.parentId,
					salary: await cipher.encryptField(r.salary, { recordId: r.id, fieldName: 'salary' }),
					salary_bucket: computeRangeBucketUnchecked(r.salary, steppedSalaryConfig)
				}))
			)

			const provider = new CAPITreeServerDataProvider({
				idKey: 'id',
				parentKey: 'parentId',
				pageSize: 10,
				apiUrl: '/api/tree-salaries',
				encryption: bucketOnlyEncryption
			})
			await provider.setAPIUrl('/api/tree-salaries')
			vi.spyOn((provider as any).requestProvider, 'registerRequest').mockImplementation(
				async (_url: any, opts: any) => {
					const { filter } = opts?.body ?? opts?.query ?? {}
					const matched = serverNodes.filter(r => evaluateFilter(filter, r))
					return { rows: matched, rowCount: matched.length }
				}
			)

			await provider.setFilter(
				{ operator: EDataFilterOperator.NotEqual, field: { salary: 82000 }, active: true },
				true
			)
			expect(provider.pageData.map((r: any) => r.id)).toEqual([1, 3])

			await provider.setFilter(
				{ operator: EDataFilterOperator.NotIn, field: { salary: [82000, 95000] }, active: true },
				true
			)
			expect(provider.pageData.map((r: any) => r.id)).toEqual([1])
		})
	})
})

