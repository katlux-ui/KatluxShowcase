import { describe, it, expect } from 'vitest'
import {
	CSearchIndex,
	SEARCH_FILTER_NOT_OPERATOR,
	invertFilterOperator,
	negateFilterNode
} from '#providers/EncryptionProvider/CSearchIndex'
import { compileTriStateFilterEvaluator } from '#providers/EncryptionProvider/searchIndex/searchIndexEvaluator'
import { EDataFilterOperator, type IDataFilter } from '#providers/types'
import { evaluateFilter } from '#providers/utils/filterLogic'
import { CFlatClientDataProvider } from '#providers/DataProvider/CFlatClientDataProvider'

function createSeededRng(seed: number): () => number {
	let state = seed >>> 0
	return () => {
		state = (state + 0x6d2b79f5) >>> 0
		let t = Math.imul(state ^ (state >>> 15), 1 | state)
		t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t
		return ((t ^ (t >>> 14)) >>> 0) / 4294967296
	}
}

describe('BUG-095: Negation Over Candidate Supersets & Tri-State Stage-1 Evaluation', () => {
	const hmacSecret = 'blind-index-hmac-secret-32b-bug095'
	const encKey = 'aes-master-key-32b-length-bug095!'

	describe('1. Dedicated Unit Tests for invertFilterOperator & negateFilterNode', () => {
		it('invertFilterOperator inverts exact relational, set, and compound operators (including aliases)', () => {
			expect(invertFilterOperator(EDataFilterOperator.Equal)).toBe(EDataFilterOperator.NotEqual)
			expect(invertFilterOperator('===')).toBe(EDataFilterOperator.NotEqual)
			expect(invertFilterOperator('eq')).toBe(EDataFilterOperator.NotEqual)

			expect(invertFilterOperator(EDataFilterOperator.NotEqual)).toBe(EDataFilterOperator.Equal)
			expect(invertFilterOperator('!==')).toBe(EDataFilterOperator.Equal)
			expect(invertFilterOperator('ne')).toBe(EDataFilterOperator.Equal)

			expect(invertFilterOperator(EDataFilterOperator.GreaterThan)).toBe(EDataFilterOperator.LessThanOrEqual)
			expect(invertFilterOperator('gt')).toBe(EDataFilterOperator.LessThanOrEqual)
			expect(invertFilterOperator(EDataFilterOperator.LessThanOrEqual)).toBe(EDataFilterOperator.GreaterThan)
			expect(invertFilterOperator('lte')).toBe(EDataFilterOperator.GreaterThan)

			expect(invertFilterOperator(EDataFilterOperator.GreaterThanOrEqual)).toBe(EDataFilterOperator.LessThan)
			expect(invertFilterOperator('gte')).toBe(EDataFilterOperator.LessThan)
			expect(invertFilterOperator(EDataFilterOperator.LessThan)).toBe(EDataFilterOperator.GreaterThanOrEqual)
			expect(invertFilterOperator('lt')).toBe(EDataFilterOperator.GreaterThanOrEqual)

			expect(invertFilterOperator(EDataFilterOperator.In)).toBe(EDataFilterOperator.NotIn)
			expect(invertFilterOperator('in')).toBe(EDataFilterOperator.NotIn)
			expect(invertFilterOperator(EDataFilterOperator.NotIn)).toBe(EDataFilterOperator.In)
			expect(invertFilterOperator('nin')).toBe(EDataFilterOperator.In)
			expect(invertFilterOperator('notIn')).toBe(EDataFilterOperator.In)

			expect(invertFilterOperator(EDataFilterOperator.And)).toBe(EDataFilterOperator.Nand)
			expect(invertFilterOperator(EDataFilterOperator.Nand)).toBe(EDataFilterOperator.And)
			expect(invertFilterOperator(EDataFilterOperator.Or)).toBe(EDataFilterOperator.Nor)
			expect(invertFilterOperator(EDataFilterOperator.Nor)).toBe(EDataFilterOperator.Or)
		})

		it('invertFilterOperator returns null instead of silently echoing non-invertible operators', () => {
			expect(invertFilterOperator(EDataFilterOperator.Contains)).toBeNull()
			expect(invertFilterOperator('contains')).toBeNull()
			expect(invertFilterOperator(EDataFilterOperator.Like)).toBeNull()
			expect(invertFilterOperator('like')).toBeNull()
			expect(invertFilterOperator(EDataFilterOperator.Between)).toBeNull()
			expect(invertFilterOperator('between')).toBeNull()
			expect(invertFilterOperator(SEARCH_FILTER_NOT_OPERATOR)).toBeNull()
			expect(invertFilterOperator('custom_unknown_op')).toBeNull()
			expect(invertFilterOperator('')).toBeNull()
			expect(invertFilterOperator(null)).toBeNull()
			expect(invertFilterOperator(undefined)).toBeNull()
		})

		it('negateFilterNode wraps contains, like, between, and unknown operators in an explicit NOT node', () => {
			const containsLeaf: IDataFilter = {
				operator: EDataFilterOperator.Contains,
				field: { name: 'eli' },
				active: true
			}
			const negatedContains = negateFilterNode(containsLeaf)
			expect(negatedContains).toEqual({
				operator: SEARCH_FILTER_NOT_OPERATOR,
				field: containsLeaf,
				active: true
			})

			const likeLeaf: IDataFilter = {
				operator: EDataFilterOperator.Like,
				field: { name: 'ali' },
				active: true
			}
			expect(negateFilterNode(likeLeaf)).toEqual({
				operator: SEARCH_FILTER_NOT_OPERATOR,
				field: likeLeaf,
				active: true
			})

			const betweenLeaf: IDataFilter = {
				operator: EDataFilterOperator.Between,
				field: { salary: [50000, 90000] },
				active: true
			}
			expect(negateFilterNode(betweenLeaf)).toEqual({
				operator: SEARCH_FILTER_NOT_OPERATOR,
				field: betweenLeaf,
				active: true
			})

			// Double negation unwraps back to the original leaf
			expect(negateFilterNode(negatedContains)).toEqual(containsLeaf)
		})

		it('negateFilterNode applies De Morgan laws across And, Or, Nand, Nor, and multi-key leaves', () => {
			const andTree: IDataFilter = {
				operator: EDataFilterOperator.And,
				field: [
					{ operator: EDataFilterOperator.Equal, field: { dept: 'eng' }, active: true },
					{ operator: EDataFilterOperator.Contains, field: { name: 'eli' }, active: true }
				],
				active: true
			}
			expect(negateFilterNode(andTree)).toEqual({
				operator: EDataFilterOperator.Or,
				field: [
					{ operator: EDataFilterOperator.NotEqual, field: { dept: 'eng' }, active: true },
					{
						operator: SEARCH_FILTER_NOT_OPERATOR,
						field: { operator: EDataFilterOperator.Contains, field: { name: 'eli' }, active: true },
						active: true
					}
				],
				active: true
			})

			const orTree: IDataFilter = {
				operator: EDataFilterOperator.Or,
				field: [
					{ operator: EDataFilterOperator.GreaterThanOrEqual, field: { salary: 82000 }, active: true },
					{ operator: EDataFilterOperator.Between, field: { age: [20, 30] }, active: true }
				],
				active: true
			}
			expect(negateFilterNode(orTree)).toEqual({
				operator: EDataFilterOperator.And,
				field: [
					{ operator: EDataFilterOperator.LessThan, field: { salary: 82000 }, active: true },
					{
						operator: SEARCH_FILTER_NOT_OPERATOR,
						field: { operator: EDataFilterOperator.Between, field: { age: [20, 30] }, active: true },
						active: true
					}
				],
				active: true
			})

			expect(negateFilterNode({
				operator: EDataFilterOperator.Nor,
				field: [{ operator: EDataFilterOperator.Contains, field: { name: 'eli' }, active: true }],
				active: true
			}).operator).toBe(EDataFilterOperator.Or)

			expect(negateFilterNode({
				operator: EDataFilterOperator.Nand,
				field: [{ operator: EDataFilterOperator.Contains, field: { name: 'eli' }, active: true }],
				active: true
			}).operator).toBe(EDataFilterOperator.And)

			// Multi-key leaf !(a == 1 && b == 2) => (a != 1 || b != 2)
			expect(negateFilterNode({
				operator: EDataFilterOperator.Equal,
				field: { a: 1, b: 2 },
				active: true
			})).toEqual({
				operator: EDataFilterOperator.Or,
				field: [
					{ operator: EDataFilterOperator.NotEqual, field: { a: 1 }, active: true },
					{ operator: EDataFilterOperator.NotEqual, field: { b: 2 }, active: true }
				],
				active: true
			})

			// Empty compound And/Or wraps in NOT instead of inverting to empty Or/And (which evaluate to true)
			const emptyAnd: IDataFilter = { operator: EDataFilterOperator.And, field: [], active: true }
			expect(negateFilterNode(emptyAnd)).toEqual({
				operator: SEARCH_FILTER_NOT_OPERATOR,
				field: emptyAnd,
				active: true
			})

			// Shorthand { and: [...] }, { not: ... }, and object-map compound children
			const shorthandAnd = { and: [{ name: 'alice' }, { operator: EDataFilterOperator.Contains, field: { bio: 'eng' }, active: true }] }
			expect(negateFilterNode(shorthandAnd)).toEqual({
				operator: EDataFilterOperator.Or,
				field: [
					{ operator: EDataFilterOperator.NotEqual, field: { name: 'alice' }, active: true },
					{
						operator: SEARCH_FILTER_NOT_OPERATOR,
						field: { operator: EDataFilterOperator.Contains, field: { bio: 'eng' }, active: true },
						active: true
					}
				],
				active: true
			})

			expect(negateFilterNode({
				not: { operator: EDataFilterOperator.Between, field: { age: [18, 65] }, active: true }
			})).toEqual({
				operator: EDataFilterOperator.Between,
				field: { age: [18, 65] },
				active: true
			})

			expect(negateFilterNode({
				operator: EDataFilterOperator.Or,
				field: {
					first: { operator: EDataFilterOperator.Equal, field: { a: 1 }, active: true },
					second: { operator: EDataFilterOperator.Like, field: { b: 'xyz' }, active: true }
				} as any,
				active: true
			})).toEqual({
				operator: EDataFilterOperator.And,
				field: [
					{ operator: EDataFilterOperator.NotEqual, field: { a: 1 }, active: true },
					{
						operator: SEARCH_FILTER_NOT_OPERATOR,
						field: { operator: EDataFilterOperator.Like, field: { b: 'xyz' }, active: true },
						active: true
					}
				],
				active: true
			})
		})
	})

	describe('2. BUG-066-style Regressions: nor:[contains], nor:[like], nand:[between] & Trigram nin', () => {
		it('evaluates nor:[contains] and nor:[like] accurately on both decrypted and undecrypted rows', async () => {
			const index = new CSearchIndex(hmacSecret, ['name'])
			const plainRows = [
				{ id: 1, name: 'Eliza' },        // contains 'eli' -> false under NOR
				{ id: 2, name: 'Bob' },          // no 'eli' -> true under NOR
				{ id: 3, name: 'elxli_trap' },   // has trigram 'eli'? no, let's test 4-char 'elix' -> 'elilix' trap
				{ id: 4, name: 'elix_lixa' },    // trigrams of 'elix': eli, lix. Has 'eli' and 'lix', IS contiguous -> false
				{ id: 5, name: 'eli_xx_lix' }    // trigrams of 'elix': eli, lix. Non-contiguous trap! Does NOT contain 'elix' -> true under NOR
			]

			const encRows = plainRows.map(r => ({
				id: r.id,
				name: { __encrypted: true, ciphertext: `ct-${r.id}`, iv: `iv-${r.id}` }
			}))

			await index.indexRows(plainRows)
			for (let i = 0; i < encRows.length; i++) {
				await index.indexRowDecrypted(encRows[i], plainRows[i])
			}

			for (const op of [EDataFilterOperator.Contains, EDataFilterOperator.Like]) {
				const norFilter: IDataFilter = {
					operator: EDataFilterOperator.Nor,
					field: [{ operator: op, field: { name: 'elix' }, active: true }],
					active: true
				}

				expect(index.requiresPostVerification(norFilter)).toBe(true)

				const evaluator = await index.createFilterEvaluator(norFilter)
				expect(evaluator).not.toBeNull()

				// Plaintext / decrypted evaluation matches evaluateFilter ground truth directly
				const decMatches = plainRows.filter(r => evaluator!(r)).map(r => r.id)
				const expectedIds = plainRows.filter(r => evaluateFilter(norFilter, r)).map(r => r.id)
				expect(decMatches).toEqual([1, 2, 3, 5])
				expect(decMatches).toEqual(expectedIds)

				// Undecrypted stage-1 must keep all true matches (never drop id 5!) + stage-2 prunes extras
				const stage1Ids = encRows.filter(r => evaluator!(r)).map(r => r.id)
				for (const id of expectedIds) {
					expect(stage1Ids).toContain(id)
				}
				// id 2 ('Bob') has no matching trigrams, so stage-1 definitely keeps it;
				// id 4 ('elix_lixa') and id 5 ('eli_xx_lix') are 'maybe' in stage-1, and stage-2 removes id 4.
				const stage1Decrypted = stage1Ids.map(id => plainRows.find(r => r.id === id)!)
				const verifiedIds = index.verifyDecryptedRows(stage1Decrypted, norFilter).map(r => r.id)
				expect(verifiedIds).toEqual(expectedIds)
			}
		})

		it('evaluates nand:[between] accurately on decrypted and undecrypted bucketed rows', async () => {
			const index = new CSearchIndex(hmacSecret, ['salary', 'dept'], {
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000, min: 0, max: 150000, sensitivity: 'financial', allowSensitiveBucket: true }
				}
			})

			const plainRows = [
				{ id: 1, salary: 40000, dept: 'eng' },  // outside between [60000, 90000] -> NAND keeps
				{ id: 2, salary: 55000, dept: 'eng' },  // bucket 50000-74999 straddles 60000, outside -> NAND keeps
				{ id: 3, salary: 65000, dept: 'eng' },  // bucket 50000-74999 straddles 60000, inside & dept=eng -> NAND drops
				{ id: 4, salary: 80000, dept: 'eng' },  // bucket 75000-99999? wait [60000,90000] straddles 90000, inside & dept=eng -> NAND drops
				{ id: 5, salary: 80000, dept: 'ops' },  // dept!='eng' -> NAND keeps
				{ id: 6, salary: 110000, dept: 'eng' }  // outside between -> NAND keeps
			]

			const encRows = plainRows.map(r => ({
				id: r.id,
				salary: { __encrypted: true, ciphertext: `s-${r.id}`, iv: `iv-${r.id}` },
				dept: { __encrypted: true, ciphertext: `d-${r.id}`, iv: `iv-${r.id}` }
			}))

			await index.indexRows(plainRows)
			for (let i = 0; i < encRows.length; i++) {
				await index.indexRowDecrypted(encRows[i], plainRows[i])
			}

			const nandFilter: IDataFilter = {
				operator: EDataFilterOperator.Nand,
				field: [
					{ operator: EDataFilterOperator.Between, field: { salary: [60000, 90000] }, active: true },
					{ operator: EDataFilterOperator.Equal, field: { dept: 'eng' }, active: true }
				],
				active: true
			}

			expect(index.requiresPostVerification(nandFilter)).toBe(true)

			const evaluator = await index.createFilterEvaluator(nandFilter)
			expect(evaluator).not.toBeNull()

			const expectedIds = plainRows.filter(r => evaluateFilter(nandFilter, r)).map(r => r.id)
			expect(expectedIds).toEqual([1, 2, 5, 6])

			// Decrypted rows match ground truth directly
			expect(plainRows.filter(r => evaluator!(r)).map(r => r.id)).toEqual(expectedIds)

			// Undecrypted stage-1 keeps id 1, 2, 5, 6 (never drops id 2 which shares bucket 50000-74999 with id 3)
			const stage1Ids = encRows.filter(r => evaluator!(r)).map(r => r.id)
			for (const id of expectedIds) {
				expect(stage1Ids).toContain(id)
			}
			const verifiedIds = index.verifyDecryptedRows(
				stage1Ids.map(id => plainRows.find(r => r.id === id)!),
				nandFilter
			).map(r => r.id)
			expect(verifiedIds).toEqual(expectedIds)
		})

		it('does NOT drop non-contiguous trigram matches under scalar-substring nin (stage-1 evaluator & evaluateField)', async () => {
			const index = new CSearchIndex(hmacSecret, ['text'])
			const falsePositivePlain = { id: 1, text: 'abcxyzbcd' } // has trigrams 'abc' & 'bcd', does NOT contain 'abcd'
			const trueMatchPlain = { id: 2, text: '123abcd456' }    // contains 'abcd' -> should be excluded by nin
			const disjointPlain = { id: 3, text: 'zzzzzz' }         // no matching trigrams

			const falsePositiveEnc = { id: 1, text: { __encrypted: true, ciphertext: 'c1', iv: 'i1' } }
			const trueMatchEnc = { id: 2, text: { __encrypted: true, ciphertext: 'c2', iv: 'i2' } }
			const disjointEnc = { id: 3, text: { __encrypted: true, ciphertext: 'c3', iv: 'i3' } }

			await index.indexRowDecrypted(falsePositiveEnc, falsePositivePlain)
			await index.indexRowDecrypted(trueMatchEnc, trueMatchPlain)
			await index.indexRowDecrypted(disjointEnc, disjointPlain)

			const ninFilter: IDataFilter = {
				operator: EDataFilterOperator.NotIn,
				field: { text: 'abcd' },
				active: true
			}

			expect(index.requiresPostVerification(ninFilter)).toBe(true)

			const evaluator = await index.createFilterEvaluator(ninFilter)
			expect(evaluator).not.toBeNull()

			// Stage 1 MUST keep falsePositiveEnc (id 1) and disjointEnc (id 3)
			expect(evaluator!(falsePositiveEnc)).toBe(true)
			expect(evaluator!(disjointEnc)).toBe(true)
			// evaluateField MUST also keep falsePositiveEnc as a candidate for nin
			expect(await index.evaluateField(EDataFilterOperator.NotIn, falsePositiveEnc, 'text', 'abcd')).toBe(true)
			expect(await index.evaluateField(EDataFilterOperator.NotIn, disjointEnc, 'text', 'abcd')).toBe(true)

			// Stage 2 post-decryption verification retains id 1 and id 3 and prunes id 2
			const stage1Candidates = [falsePositiveEnc, trueMatchEnc, disjointEnc].filter(r => evaluator!(r))
			const decryptedCandidates = stage1Candidates.map(r =>
				r.id === 1 ? falsePositivePlain : r.id === 2 ? trueMatchPlain : disjointPlain
			)
			const verified = index.verifyDecryptedRows(decryptedCandidates, ninFilter)
			expect(verified.map(r => r.id)).toEqual([1, 3])
		})

		it('treats negated candidate-capable predicates as "maybe" in tri-state evaluation and true in requiresPostVerification', async () => {
			const index = new CSearchIndex(hmacSecret, ['name', 'salary', 'tag'], {
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000, min: 0, max: 150000, sensitivity: 'financial', allowSensitiveBucket: true }
				}
			})

			const rowEnc = {
				id: 1,
				name: { __encrypted: true, ciphertext: 'c1', iv: 'i1' },
				salary: { __encrypted: true, ciphertext: 'c2', iv: 'i2' },
				tag: { __encrypted: true, ciphertext: 'c3', iv: 'i3' }
			}
			const rowPlain = { id: 1, name: 'eli_xx_lix', salary: 76000, tag: 'alpha' }
			await index.indexRowDecrypted(rowEnc, rowPlain)

			const ctx = (index as any)._createEvalContext()

			// Negated trigram match ('elix' trigrams match 'eli_xx_lix') -> 'maybe'
			const triNorContains = await compileTriStateFilterEvaluator(ctx, {
				operator: EDataFilterOperator.Nor,
				field: [{ operator: EDataFilterOperator.Contains, field: { name: 'elix' }, active: true }],
				active: true
			})
			expect(triNorContains!(rowEnc)).toBe('maybe')

			// Negated straddling bucket (salary 76000 in 75000-99999 for between [80000, 110000]) -> 'maybe'
			const triNorBetween = await compileTriStateFilterEvaluator(ctx, {
				operator: EDataFilterOperator.Nor,
				field: [{ operator: EDataFilterOperator.Between, field: { salary: [80000, 110000] }, active: true }],
				active: true
			})
			expect(triNorBetween!(rowEnc)).toBe('maybe')

			// Negated completely disjoint bucket (salary 76000 in 75000-99999 vs between [0, 49999]) -> true
			const triNorBetweenDisjoint = await compileTriStateFilterEvaluator(ctx, {
				operator: EDataFilterOperator.Nor,
				field: [{ operator: EDataFilterOperator.Between, field: { salary: [0, 49999] }, active: true }],
				active: true
			})
			expect(triNorBetweenDisjoint!(rowEnc)).toBe(true)

			// Negated completely covered bucket (salary 76000 in 75000-99999 vs between [50000, 125000]) -> false
			const triNorBetweenCovered = await compileTriStateFilterEvaluator(ctx, {
				operator: EDataFilterOperator.Nor,
				field: [{ operator: EDataFilterOperator.Between, field: { salary: [50000, 125000] }, active: true }],
				active: true
			})
			expect(triNorBetweenCovered!(rowEnc)).toBe(false)

			// Negated exact blind-index equality (tag == 'alpha') -> exact false, requiresPostVerification false
			const exactNorFilter: IDataFilter = {
				operator: EDataFilterOperator.Nor,
				field: [{ operator: EDataFilterOperator.Equal, field: { tag: 'alpha' }, active: true }],
				active: true
			}
			expect(index.requiresPostVerification(exactNorFilter)).toBe(false)
			const triExactNor = await compileTriStateFilterEvaluator(ctx, exactNorFilter)
			expect(triExactNor!(rowEnc)).toBe(false)

			// Explicit NOT node and Nor/Nand over candidate-capable leaves return true for requiresPostVerification
			expect(index.requiresPostVerification({
				operator: SEARCH_FILTER_NOT_OPERATOR,
				field: { operator: EDataFilterOperator.Contains, field: { name: 'elix' }, active: true },
				active: true
			})).toBe(true)
			expect(index.requiresPostVerification({
				operator: EDataFilterOperator.Nand,
				field: [
					{ operator: EDataFilterOperator.Equal, field: { tag: 'alpha' }, active: true },
					{ operator: EDataFilterOperator.NotEqual, field: { salary: 76000 }, active: true }
				],
				active: true
			})).toBe(true)
		})

		it('end-to-end CFlatClientDataProvider handles nor:[contains] and nand:[between] accurately', async () => {
			const provider = new CFlatClientDataProvider({
				idKey: 'id',
				pageSize: 10,
				encryption: {
					enabled: true,
					key: encKey,
					hmacKey: hmacSecret,
					searchIndex: true,
					fields: ['name', 'salary'],
					trigramFields: ['name'],
					rangeBuckets: {
						salary: { type: 'stepped', step: 25000, min: 0, max: 150000, sensitivity: 'financial', allowSensitiveBucket: true }
					}
				}
			})

			const dataset = [
				{ id: 1, name: 'Alice', salary: 76000, active: true },
				{ id: 2, name: 'elix_lixa', salary: 85000, active: true },
				{ id: 3, name: 'eli_xx_lix', salary: 92000, active: false },
				{ id: 4, name: 'Bob', salary: 40000, active: true }
			]
			await provider.setData(dataset)

			const norContainsFilter: IDataFilter = {
				operator: EDataFilterOperator.Nor,
				field: [{ operator: EDataFilterOperator.Contains, field: { name: 'elix' }, active: true }],
				active: true
			}
			await provider.setFilter(norContainsFilter, true)
			expect(provider.pageData.map((r: any) => r.id)).toEqual([1, 3, 4])

			const nandBetweenFilter: IDataFilter = {
				operator: EDataFilterOperator.Nand,
				field: [
					{ operator: EDataFilterOperator.Between, field: { salary: [80000, 100000] }, active: true },
					{ operator: EDataFilterOperator.Equal, field: { active: true }, active: true }
				],
				active: true
			}
			await provider.setFilter(nandBetweenFilter, true)
			expect(provider.pageData.map((r: any) => r.id)).toEqual([1, 3, 4])
		})
	})

	describe('3. Randomized Equivalence Test: Stage-1 + Verify === Plaintext evaluateFilter', () => {
		it('proves equivalence across 200 random filter ASTs over indexed, bucketed, and plain fields', async () => {
			const plainRows = [
				{ id: 1, name: 'Alice', dept: 'eng', salary: 24000, score: 150, age: 25, active: true, secretNote: 'alpha' },
				{ id: 2, name: 'Eliza', dept: 'sales', salary: 50000, score: 350, age: 30, active: false, secretNote: 'beta' },
				{ id: 3, name: 'abcxyzbcd', dept: 'eng', salary: 76000, score: 600, age: 40, active: true, secretNote: 'gamma' },
				{ id: 4, name: '123abcd456', dept: 'ops', salary: 85000, score: 800, age: 35, active: false, secretNote: 'alpha' },
				{ id: 5, name: 'eli_xx_lix', dept: 'eng-ops', salary: 99999, score: 250, age: 28, active: true, secretNote: 'delta' },
				{ id: 6, name: 'al', dept: 'sales', salary: 110000, score: 750, age: 50, active: false, secretNote: 'beta' },
				{ id: 7, name: '', dept: 'ops', salary: 0, score: 500, age: 22, active: true, secretNote: '' },
				{ id: 8, name: null as any, dept: 'eng', salary: 74999, score: 950, age: 60, active: false, secretNote: 'gamma' }
			]

			const index = new CSearchIndex(hmacSecret, ['name', 'dept', 'salary', 'score'], {
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000, min: 0, max: 150000, sensitivity: 'financial', allowSensitiveBucket: true },
					score: { type: 'tier', thresholds: [250, 500, 750], sensitivity: 'standard' }
				}
			})

			// Plaintext index for decrypted equivalence check
			const plainIndex = new CSearchIndex(hmacSecret, ['name', 'dept', 'salary', 'score'], {
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000, min: 0, max: 150000, sensitivity: 'financial', allowSensitiveBucket: true },
					score: { type: 'tier', thresholds: [250, 500, 750], sensitivity: 'standard' }
				}
			})
			await plainIndex.indexRows(plainRows)

			// Encrypted envelopes (keeping plaintext age & active unencrypted, secretNote encrypted & unindexed)
			const encRows = plainRows.map(r => ({
				id: r.id,
				name: r.name === null ? null : { __encrypted: true, ciphertext: `n-${r.id}`, iv: 'iv' },
				dept: { __encrypted: true, ciphertext: `d-${r.id}`, iv: 'iv' },
				salary: { __encrypted: true, ciphertext: `s-${r.id}`, iv: 'iv' },
				score: { __encrypted: true, ciphertext: `sc-${r.id}`, iv: 'iv' },
				secretNote: { __encrypted: true, ciphertext: `sn-${r.id}`, iv: 'iv' },
				age: r.age,
				active: r.active
			}))
			for (let i = 0; i < encRows.length; i++) {
				await index.indexRowDecrypted(encRows[i], plainRows[i])
			}

			// Also verify resolver-backed decrypted mode
			const resolvedIndex = new CSearchIndex(hmacSecret, ['name', 'dept', 'salary', 'score'], {
				rangeBuckets: {
					salary: { type: 'stepped', step: 25000, min: 0, max: 150000, sensitivity: 'financial', allowSensitiveBucket: true },
					score: { type: 'tier', thresholds: [250, 500, 750], sensitivity: 'standard' }
				}
			})
			const plainById = new Map(plainRows.map(r => [r.id, r]))
			for (let i = 0; i < encRows.length; i++) {
				await resolvedIndex.indexRowDecrypted(encRows[i], plainRows[i])
			}
			resolvedIndex.setDecryptedRowResolver(row => plainById.get(row.id as number))

			const rng = createSeededRng(0xb0952026)
			const pick = <T>(arr: T[]): T => arr[Math.floor(rng() * arr.length)]

			const leafGenerators: Array<() => IDataFilter> = [
				() => ({ operator: EDataFilterOperator.Equal, field: { name: pick(['Alice', 'Eliza', 'al', '', null]) }, active: true }),
				() => ({ operator: EDataFilterOperator.NotEqual, field: { dept: pick(['eng', 'sales', 'ops', 'missing']) }, active: true }),
				() => ({ operator: EDataFilterOperator.In, field: { dept: pick([['eng', 'ops'], ['sales'], []]) }, active: true }),
				() => ({ operator: EDataFilterOperator.NotIn, field: { dept: pick([['eng'], ['sales', 'ops']]) }, active: true }),
				() => ({ operator: EDataFilterOperator.In, field: { name: pick(['abcd', 'elix', 'al', 'xyz', '']) }, active: true }),
				() => ({ operator: EDataFilterOperator.NotIn, field: { name: pick(['abcd', 'elix', 'al', 'xyz', '']) }, active: true }),
				() => ({ operator: EDataFilterOperator.Contains, field: { name: pick(['abcd', 'elix', 'eli', 'al', 'xyz', '']) }, active: true }),
				() => ({ operator: EDataFilterOperator.Like, field: { name: pick(['abcd', 'elix', 'eli', 'al', 'xyz']) }, active: true }),
				() => ({ operator: pick([EDataFilterOperator.GreaterThan, EDataFilterOperator.GreaterThanOrEqual, EDataFilterOperator.LessThan, EDataFilterOperator.LessThanOrEqual]), field: { salary: pick([25000, 74999, 82000, 100000]) }, active: true }),
				() => ({ operator: EDataFilterOperator.Between, field: { salary: pick([[25000, 82000], [50000, 99999], { min: 75000, max: 110000 }, [100000, 50000]]) }, active: true }),
				() => ({ operator: pick([EDataFilterOperator.GreaterThan, EDataFilterOperator.LessThanOrEqual]), field: { score: pick([250, 500, 750]) }, active: true }),
				() => ({ operator: EDataFilterOperator.Between, field: { score: pick([[250, 750], [300, 800]]) }, active: true }),
				() => ({ operator: pick([EDataFilterOperator.GreaterThanOrEqual, EDataFilterOperator.LessThan]), field: { age: pick([28, 35, 50]) }, active: true }),
				() => ({ operator: EDataFilterOperator.Between, field: { age: [25, 40] }, active: true }),
				() => ({ operator: EDataFilterOperator.Equal, field: { active: pick([true, false]) }, active: true }),
				() => ({ operator: EDataFilterOperator.Equal, field: { secretNote: pick(['alpha', 'beta', '']) }, active: true }),
				() => ({ operator: EDataFilterOperator.Equal, field: { dept: 'eng', active: true }, active: true })
			]

			const compoundOps = [
				EDataFilterOperator.And,
				EDataFilterOperator.Or,
				EDataFilterOperator.Nand,
				EDataFilterOperator.Nor
			]

			const generateRandomTree = (depth: number): IDataFilter => {
				if (depth >= 3 || (depth > 0 && rng() < 0.45)) {
					return pick(leafGenerators)()
				}
				const op = pick(compoundOps)
				const childCount = 1 + Math.floor(rng() * 3)
				const children: IDataFilter[] = []
				for (let i = 0; i < childCount; i++) {
					children.push(generateRandomTree(depth + 1))
				}
				return { operator: op, field: children, active: true }
			}

			for (let trial = 0; trial < 200; trial++) {
				const tree = generateRandomTree(0)
				const expectedIds = plainRows
					.filter(r => evaluateFilter(tree, r))
					.map(r => r.id)

				// 1. Undecrypted stage-1 + stage-2 verification equivalence
				const encEval = await index.createFilterEvaluator(tree)
				expect(encEval).not.toBeNull()
				const stage1Ids = encRows.filter(r => encEval!(r)).map(r => r.id)

				// Zero false negatives invariant
				for (const id of expectedIds) {
					expect(stage1Ids).toContain(id)
				}
				if (stage1Ids.length !== expectedIds.length) {
					expect(
						index.requiresPostVerification(tree),
						`trial=${trial} stage1=${JSON.stringify(stage1Ids)} expected=${JSON.stringify(expectedIds)} tree=${JSON.stringify(tree)}`
					).toBe(true)
				}

				const decryptedCandidates = stage1Ids.map(id => plainById.get(id)!)
				const verifiedIds = index.verifyDecryptedRows(decryptedCandidates, tree).map(r => r.id)
				expect(verifiedIds).toEqual(expectedIds)

				// 2. Plaintext evaluator equivalence
				const plainEval = await plainIndex.createFilterEvaluator(tree)
				expect(plainEval).not.toBeNull()
				expect(plainRows.filter(r => plainEval!(r)).map(r => r.id)).toEqual(expectedIds)

				// 3. Resolver-backed decrypted row evaluator equivalence
				const resolvedEval = await resolvedIndex.createFilterEvaluator(tree)
				expect(resolvedEval).not.toBeNull()
				expect(encRows.filter(r => resolvedEval!(r)).map(r => r.id)).toEqual(expectedIds)
			}
		})
	})
})
