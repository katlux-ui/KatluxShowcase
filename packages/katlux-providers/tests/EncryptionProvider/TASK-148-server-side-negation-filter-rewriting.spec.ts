import { describe, it, expect, beforeEach, vi } from 'vitest'
import {
	rewriteEncryptedFilters,
	CKeyManager,
	CWebCryptoEncryptionProvider,
	extractTrigrams,
	type IBlindIndexKeyring
} from '#providers/EncryptionProvider'
import { computeRangeBucketUnchecked } from '#providers/EncryptionProvider/rangeBucketing'
import { CAPIFlatServerDataProvider } from '#providers/DataProvider/CAPIFlatServerDataProvider'
import {
	shouldPostVerifyServerFilter,
	verifyServerCandidateRows
} from '#providers/DataProvider/candidateVerification'
import { EDataFilterOperator, SEARCH_FILTER_NOT_OPERATOR, type IDataFilter } from '#providers/types'
import { evaluateFilter } from '#providers/utils/filterLogic'

async function createHmacKey(secret: string): Promise<CryptoKey> {
	return crypto.subtle.importKey(
		'raw',
		new TextEncoder().encode(secret),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign', 'verify']
	)
}

function createSeededRng(seed: number): () => number {
	let state = seed >>> 0
	return () => {
		state = (state + 0x6d2b79f5) >>> 0
		let t = Math.imul(state ^ (state >>> 15), 1 | state)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

/**
 * Evaluates a rewritten Stage-1 server filter against indexed server columns
 * (where `_trigrams` uses array-contains-all semantics matching SQL `@>`).
 */
function evaluateServerIndexedFilter(node: any, row: Record<string, any>): boolean {
	if (!node || typeof node !== 'object' || node.active === false) return true
	const op = node.operator
	if (op === EDataFilterOperator.And) {
		const children = Array.isArray(node.field) ? node.field : Object.values(node.field || {})
		return children.every((c: any) => evaluateServerIndexedFilter(c, row))
	}
	if (op === EDataFilterOperator.Or) {
		const children = Array.isArray(node.field) ? node.field : Object.values(node.field || {})
		return children.length === 0 ? true : children.some((c: any) => evaluateServerIndexedFilter(c, row))
	}
	if (op === EDataFilterOperator.Nand) {
		const children = Array.isArray(node.field) ? node.field : Object.values(node.field || {})
		return children.length === 0 ? false : !children.every((c: any) => evaluateServerIndexedFilter(c, row))
	}
	if (op === EDataFilterOperator.Nor) {
		const children = Array.isArray(node.field) ? node.field : Object.values(node.field || {})
		return children.length === 0 ? true : !children.some((c: any) => evaluateServerIndexedFilter(c, row))
	}
	if (op === SEARCH_FILTER_NOT_OPERATOR) {
		return !evaluateServerIndexedFilter(node.field, row)
	}

	if (typeof node.field === 'string') {
		const col = node.field
		const val = node.value
		if (op === EDataFilterOperator.Contains && Array.isArray(val) && Array.isArray(row[col])) {
			return val.every(tok => row[col].includes(tok))
		}
		return evaluateFilter({ operator: op, field: { [col]: val }, active: true }, row)
	}

	if (node.field && typeof node.field === 'object') {
		for (const [col, val] of Object.entries(node.field)) {
			if (op === EDataFilterOperator.Contains && Array.isArray(val) && Array.isArray(row[col])) {
				if (!val.every(tok => row[col].includes(tok))) return false
			} else if (!evaluateFilter({ operator: op, field: { [col]: val }, active: true }, row)) {
				return false
			}
		}
		return true
	}

	return true
}

describe('TASK-148: Server-Side Negation Over Candidate Supersets in rewriteEncryptedFilters', () => {
	let keyring: IBlindIndexKeyring

	beforeEach(async () => {
		const keyV1 = await createHmacKey('task148-hmac-v1-secret-material!')
		const keyV2 = await createHmacKey('task148-hmac-v2-secret-material!')
		keyring = {
			activeKid: 'v2',
			keys: {
				v1: { key: keyV1, status: 'search-only' },
				v2: { key: keyV2, status: 'active' }
			}
		}
	})

	describe('1. Negated Trigram Queries (nor[contains], not[contains], scalar nin)', () => {
		it('rewrites nor[contains] on a trigram field to match-all instead of unsafe NOR(trigrams)', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.Nor,
				field: [
					{
						operator: EDataFilterOperator.Contains,
						field: { bio: 'abcd' },
						active: true
					}
				],
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				trigramFields: { bio: keyring }
			})

			expect(rewritten.filters).toEqual({
				operator: EDataFilterOperator.And,
				field: [],
				active: true
			})
			expect(JSON.stringify(rewritten.filters)).not.toContain('abcd')
		})

		it('rewrites explicit not(contains) and shorthand { not: ... } without leaking plaintext or dropping rows', async () => {
			const explicitNot: any = {
				operator: SEARCH_FILTER_NOT_OPERATOR,
				field: {
					operator: EDataFilterOperator.Contains,
					field: { bio: 'abcd' },
					active: true
				},
				active: true
			}
			const shorthandNot: any = {
				not: {
					operator: EDataFilterOperator.Like,
					field: { bio: 'abcd' },
					active: true
				}
			}

			const res1 = await rewriteEncryptedFilters(explicitNot, { trigramFields: { bio: keyring } })
			const res2 = await rewriteEncryptedFilters(shorthandNot, { trigramFields: { bio: keyring } })

			expect(res1.filters).toEqual({ operator: EDataFilterOperator.And, field: [], active: true })
			expect(res2.filters).toEqual({ operator: EDataFilterOperator.And, field: [], active: true })
			expect(JSON.stringify(res1.filters)).not.toContain('abcd')
			expect(JSON.stringify(res2.filters)).not.toContain('abcd')

			// Post-verification must be triggered for `not` wrapping a trigram query
			expect(
				shouldPostVerifyServerFilter(explicitNot, { enabled: true, fields: ['bio'] })
			).toBe(true)
			expect(
				shouldPostVerifyServerFilter(shorthandNot, { enabled: true, fields: ['bio'] })
			).toBe(true)
		})

		it('rewrites scalar nin on a trigram field to match-all instead of unsafe NotIn on _trigrams', async () => {
			const stdNin: IDataFilter = {
				operator: EDataFilterOperator.NotIn,
				field: { bio: 'abcd' },
				active: true
			}
			const directNin: any = {
				field: 'bio',
				operator: 'nin',
				value: 'abcd',
				active: true
			}

			const res1 = await rewriteEncryptedFilters(stdNin, { trigramFields: { bio: keyring } })
			const res2 = await rewriteEncryptedFilters(directNin, { trigramFields: { bio: keyring } })

			expect(res1.filters).toEqual({ operator: EDataFilterOperator.And, field: [], active: true })
			expect(res2.filters).toEqual({ operator: EDataFilterOperator.And, field: [], active: true })
		})

		it('preserves safe server pushdown for exact sibling predicates inside nor[contains, exact]', async () => {
			const filter: IDataFilter = {
				operator: EDataFilterOperator.Nor,
				field: [
					{ operator: EDataFilterOperator.Contains, field: { bio: 'abcd' }, active: true },
					{ operator: EDataFilterOperator.Equal, field: { email: 'alice@example.com' }, active: true },
					{ operator: EDataFilterOperator.Equal, field: { dept: 'sales' }, active: true }
				],
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(filter, {
				blindIndexFields: { email: keyring },
				trigramFields: { bio: keyring }
			})

			expect(rewritten.filters).toMatchObject({
				operator: EDataFilterOperator.And,
				field: [
					{
						operator: EDataFilterOperator.NotIn,
						field: { email_bidx: expect.any(Array) },
						active: true
					},
					{
						operator: EDataFilterOperator.NotEqual,
						field: { dept: 'sales' },
						active: true
					}
				],
				active: true
			})
			expect(JSON.stringify(rewritten.filters)).not.toContain('abcd')
			expect(JSON.stringify(rewritten.filters)).not.toContain('alice@example.com')
		})

		it('restores positive trigram pushdown under double negation (not(not(contains)) and not(scalar nin))', async () => {
			const doubleNot: any = {
				operator: SEARCH_FILTER_NOT_OPERATOR,
				field: {
					operator: SEARCH_FILTER_NOT_OPERATOR,
					field: {
						operator: EDataFilterOperator.Contains,
						field: { bio: 'abcd' },
						active: true
					},
					active: true
				},
				active: true
			}
			const notScalarNin: any = {
				operator: SEARCH_FILTER_NOT_OPERATOR,
				field: {
					operator: EDataFilterOperator.NotIn,
					field: { bio: 'abcd' },
					active: true
				},
				active: true
			}

			const res1 = await rewriteEncryptedFilters(doubleNot, { trigramFields: { bio: keyring } })
			const res2 = await rewriteEncryptedFilters(notScalarNin, { trigramFields: { bio: keyring } })

			expect(res1.filters).toMatchObject({
				operator: EDataFilterOperator.Or,
				field: [
					{ operator: EDataFilterOperator.Contains, field: { bio_trigrams: expect.any(Array) }, active: true },
					{ operator: EDataFilterOperator.Contains, field: { bio_trigrams: expect.any(Array) }, active: true }
				],
				active: true
			})
			expect(res2.filters).toMatchObject({
				operator: EDataFilterOperator.Or,
				field: [
					{ operator: EDataFilterOperator.Contains, field: { bio_trigrams: expect.any(Array) }, active: true },
					{ operator: EDataFilterOperator.Contains, field: { bio_trigrams: expect.any(Array) }, active: true }
				],
				active: true
			})
		})
	})

	describe('2. End-to-End Server Path: nor[contains] Returns All 980 of 980 Expected Rows', { timeout: 15000 }, () => {
		it('does not drop trigram false-positive rows on nor[contains] through CAPIFlatServerDataProvider', async () => {
			const aesKey = 'task148-aes-encryption-key-material-32'
			const hmacKey = 'task148-hmac-blind-index-key-material!'
			const cipher = new CWebCryptoEncryptionProvider(aesKey)
			const derivedHmac = await CKeyManager.deriveBlindIndexHmacKey(hmacKey)

			// 1000 rows:
			// - 20 rows truly contain 'abcd' (should be EXCLUDED by nor[contains 'abcd'])
			// - 20 rows contain 'abcxyzbcd' (share trigrams 'abc' & 'bcd', do NOT contain 'abcd' -> MUST BE KEPT!)
			// - 960 rows contain 'hello world' (no matching trigrams -> MUST BE KEPT!)
			// Expected matching rows: 980 (NOT 960!)
			const serverRows: any[] = []
			const computeTrigrams = async (text: string) => {
				const tris = extractTrigrams(text)
				return Promise.all(
					tris.map(t => CKeyManager.computeBlindIndex(t, derivedHmac, { field: 'bio', type: 'tri' }))
				)
			}

			const triTrueMatch = await computeTrigrams('prefix abcd suffix')
			const triFalsePos = await computeTrigrams('abcxyzbcd')
			const triPlain = await computeTrigrams('hello world')

			for (let i = 0; i < 1000; i++) {
				const id = i + 1
				if (i < 20) {
					serverRows.push({
						id,
						bio: await cipher.encryptField('prefix abcd suffix', { recordId: id, fieldName: 'bio' }),
						bio_trigrams: triTrueMatch
					})
				} else if (i < 40) {
					serverRows.push({
						id,
						bio: await cipher.encryptField('abcxyzbcd', { recordId: id, fieldName: 'bio' }),
						bio_trigrams: triFalsePos
					})
				} else {
					serverRows.push({
						id,
						bio: await cipher.encryptField('hello world', { recordId: id, fieldName: 'bio' }),
						bio_trigrams: triPlain
					})
				}
			}

			let capturedOutboundFilter: any = null
			const provider = new CAPIFlatServerDataProvider({
				idKey: 'id',
				pageSize: 1000,
				apiUrl: '/api/records',
				encryption: {
					enabled: true,
					key: aesKey,
					kid: 'task148-test-kid',
					hmacKey,
					searchIndex: true,
					fields: ['bio'],
					trigramFields: ['bio']
				}
			})
			await provider.setAPIUrl('/api/records')
			vi.spyOn((provider as any).requestProvider, 'registerRequest').mockImplementation(
				async (_url: any, opts: any) => {
					const { pageNumber = 1, pageSize = 1000, filter } = opts?.body ?? opts?.query ?? {}
					capturedOutboundFilter = filter
					const matched = serverRows.filter(r => evaluateServerIndexedFilter(filter, r))
					const start = (pageNumber - 1) * pageSize
					return {
						rows: matched.slice(start, start + pageSize),
						rowCount: matched.length
					}
				}
			)

			await provider.setFilter({
				operator: EDataFilterOperator.Nor,
				field: [
					{
						operator: EDataFilterOperator.Contains,
						field: { bio: 'abcd' },
						active: true
					}
				],
				active: true
			}, true)

			expect(capturedOutboundFilter).toEqual({
				operator: EDataFilterOperator.And,
				field: [],
				active: true
			})
			expect(JSON.stringify(capturedOutboundFilter)).not.toContain('abcd')
			expect(provider.pageData.length).toBe(980)
			// All 20 false-positive rows (ids 21..40) must be present
			const returnedIds = new Set(provider.pageData.map((r: any) => r.id))
			for (let id = 1; id <= 20; id++) {
				expect(returnedIds.has(id)).toBe(false)
			}
			for (let id = 21; id <= 40; id++) {
				expect(returnedIds.has(id)).toBe(true)
			}
		})
	})

	describe('3. Negated Range-Bucket Queries & Randomized Server-Path Equivalence', () => {
		it('does not drop boundary-bucket or null rows under nor/not/nand on range-bucket fields', async () => {
			const bucketConfig = { type: 'stepped' as const, step: 25000, min: 0, max: 150000, sensitivity: 'financial' as const, allowSensitiveBucket: true }
			const norRange: IDataFilter = {
				operator: EDataFilterOperator.Nor,
				field: [
					{ operator: EDataFilterOperator.GreaterThanOrEqual, field: { salary: 82000 }, active: true }
				],
				active: true
			}

			const rewritten = await rewriteEncryptedFilters(norRange, {
				rangeBuckets: { salary: bucketConfig }
			})

			expect(rewritten.filters).toEqual({
				operator: EDataFilterOperator.And,
				field: [],
				active: true
			})

			const plainRows = [
				{ id: 1, salary: 76000 }, // boundary bucket 75000-99999 -> MUST match NOR(>= 82000)
				{ id: 2, salary: 85000 }, // boundary bucket 75000-99999 -> excluded by Stage-2
				{ id: 3, salary: 110000 }, // interior bucket 100000-124999 -> excluded by Stage-2
				{ id: 4, salary: null } // null -> MUST match NOR(>= 82000)
			]
			const indexedRows = plainRows.map(r => ({
				id: r.id,
				salary_bucket: r.salary !== null ? computeRangeBucketUnchecked(r.salary, bucketConfig) : undefined
			}))

			const stage1Ids = indexedRows
				.filter(r => evaluateServerIndexedFilter(rewritten.filters, r))
				.map(r => r.id)
			const stage2 = verifyServerCandidateRows(
				plainRows.filter(r => stage1Ids.includes(r.id)),
				norRange,
				{ enabled: true, fields: ['salary'], rangeBuckets: { salary: bucketConfig } }
			)

			expect(stage2.verifiedRows.map(r => r.id)).toEqual([1, 4])
		})

		it('proves Stage-1 (rewriteEncryptedFilters) + Stage-2 (verifyServerCandidateRows) === plaintext evaluateFilter across 150 random trees', async () => {
			const bucketConfig = { type: 'stepped' as const, step: 25000, min: 0, max: 150000, sensitivity: 'financial' as const, allowSensitiveBucket: true }
			const plainRows = [
				{ id: 1, name: 'Alice', dept: 'eng', salary: 24000, age: 25, active: true },
				{ id: 2, name: 'Eliza', dept: 'sales', salary: 50000, age: 30, active: false },
				{ id: 3, name: 'abcxyzbcd', dept: 'eng', salary: 76000, age: 40, active: true },
				{ id: 4, name: '123abcd456', dept: 'ops', salary: 85000, age: 35, active: false },
				{ id: 5, name: 'eli_xx_lix', dept: 'eng', salary: 99999, age: 28, active: true },
				{ id: 6, name: 'superstar', dept: 'sales', salary: 110000, age: 50, active: false },
				{ id: 7, name: 'nobody', dept: 'ops', salary: 74999, age: 22, active: true }
			]

			const indexedRows = await Promise.all(
				plainRows.map(async r => {
					const deptTok = await CKeyManager.computeWriteBlindIndex(r.dept, keyring, { field: 'dept', type: 'eq' })
					const nameTris = await Promise.all(
						extractTrigrams(r.name).map(tri =>
							CKeyManager.computeBlindIndex(tri, keyring.keys.v2.key, { field: 'name', type: 'tri' })
						)
					)
					return {
						id: r.id,
						dept_bidx: deptTok,
						name_trigrams: nameTris,
						salary_bucket: r.salary !== null ? computeRangeBucketUnchecked(r.salary, bucketConfig) : undefined,
						age: r.age,
						active: r.active
					}
				})
			)

			const rewriteOpts = {
				blindIndexFields: { dept: keyring },
				trigramFields: { name: keyring },
				rangeBuckets: { salary: bucketConfig }
			}
			const encOpts = {
				enabled: true,
				fields: ['dept', 'name', 'salary'],
				rangeBuckets: { salary: bucketConfig }
			}

			const rng = createSeededRng(0x1482026)
			const pick = <T>(arr: T[]): T => arr[Math.floor(rng() * arr.length)]

			const leafGenerators: Array<() => IDataFilter> = [
				() => ({ operator: EDataFilterOperator.Equal, field: { dept: pick(['eng', 'sales', 'ops']) }, active: true }),
				() => ({ operator: EDataFilterOperator.NotEqual, field: { dept: pick(['eng', 'sales', 'ops']) }, active: true }),
				() => ({ operator: EDataFilterOperator.In, field: { dept: pick([['eng', 'ops'], ['sales']]) }, active: true }),
				() => ({ operator: EDataFilterOperator.NotIn, field: { dept: pick([['eng'], ['sales', 'ops']]) }, active: true }),
				() => ({ operator: EDataFilterOperator.Contains, field: { name: pick(['abcd', 'elix', 'eli', 'xyz']) }, active: true }),
				() => ({ operator: EDataFilterOperator.Like, field: { name: pick(['abcd', 'elix', 'eli']) }, active: true }),
				() => ({ operator: EDataFilterOperator.NotIn, field: { name: pick(['abcd', 'elix', 'eli']) }, active: true }),
				() => ({ operator: pick([EDataFilterOperator.GreaterThan, EDataFilterOperator.GreaterThanOrEqual, EDataFilterOperator.LessThan, EDataFilterOperator.LessThanOrEqual]), field: { salary: pick([25000, 74999, 82000, 100000]) }, active: true }),
				() => ({ operator: EDataFilterOperator.Between, field: { salary: pick([[25000, 82000], [50000, 99999]]) }, active: true }),
				() => ({ operator: pick([EDataFilterOperator.GreaterThanOrEqual, EDataFilterOperator.LessThan]), field: { age: pick([28, 35, 50]) }, active: true }),
				() => ({ operator: EDataFilterOperator.Equal, field: { active: pick([true, false]) }, active: true })
			]

			const compoundOps = [
				EDataFilterOperator.And,
				EDataFilterOperator.Or,
				EDataFilterOperator.Nand,
				EDataFilterOperator.Nor,
				SEARCH_FILTER_NOT_OPERATOR
			] as const

			const generateRandomTree = (depth: number): any => {
				if (depth >= 3 || (depth > 0 && rng() < 0.45)) {
					return pick(leafGenerators)()
				}
				const op = pick([...compoundOps])
				if (op === SEARCH_FILTER_NOT_OPERATOR) {
					return { operator: SEARCH_FILTER_NOT_OPERATOR, field: generateRandomTree(depth + 1), active: true }
				}
				const childCount = 1 + Math.floor(rng() * 3)
				const children = Array.from({ length: childCount }, () => generateRandomTree(depth + 1))
				return { operator: op, field: children, active: true }
			}

			const plainById = new Map(plainRows.map(r => [r.id, r]))

			for (let trial = 0; trial < 150; trial++) {
				const tree = generateRandomTree(0)
				const expectedIds = plainRows.filter(r => evaluateFilter(tree, r)).map(r => r.id)

				const rewritten = await rewriteEncryptedFilters(tree, rewriteOpts)
				const stage1Ids = indexedRows
					.filter(r => evaluateServerIndexedFilter(rewritten.filters, r))
					.map(r => r.id)

				// Zero false negatives invariant: Stage-1 MUST be a superset of expectedIds
				for (const id of expectedIds) {
					expect(
						stage1Ids,
						`trial=${trial} dropped id=${id} tree=${JSON.stringify(tree)} rewritten=${JSON.stringify(rewritten.filters)}`
					).toContain(id)
				}

				// If Stage-1 has false positives, shouldPostVerifyServerFilter MUST return true
				if (stage1Ids.length !== expectedIds.length) {
					expect(
						shouldPostVerifyServerFilter(tree, encOpts),
						`trial=${trial} missed post-verification for tree=${JSON.stringify(tree)}`
					).toBe(true)
				}

				const { verifiedRows } = verifyServerCandidateRows(
					stage1Ids.map(id => plainById.get(id)!),
					tree,
					encOpts
				)
				expect(verifiedRows.map(r => r.id)).toEqual(expectedIds)
			}
		})
	})
})
