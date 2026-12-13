import { describe, it, expect } from 'vitest'
import { compileTriStateFilterEvaluator } from '../../services/EncryptionProvider/searchIndex/searchIndexEvaluator'

describe('searchIndexEvaluator branch coverage', () => {
	it('normalizes string operator aliases and evaluates compound tri-state logic on plaintext and encrypted rows', async () => {
		const ctx: any = {
			indexedFields: new Set(['name', 'age']),
			isFieldIndexed: () => true,
			getEntry: (row: any, field: string) => row.__idx?.[field],
			getRowFieldValue: (row: any, field: string) => row?.[field],
			getBucketsForField: () => new Set(['0-99', '200-299']),
			resolveBucketsForRange: () => new Set(['200-299']),
			options: { rangeBuckets: { age: { type: 'stepped', step: 100 } } },
			computeToken: async (v: any, f?: string) => (f ? `${f}:${v}` : String(v)),
			computeTrigramTokens: async (v: any) => new Set([String(v)]),
			minSearchLength: 3
		}

		const evalAnd = await compileTriStateFilterEvaluator(ctx, {
			operator: 'and',
			field: [
				{ operator: '===', field: { name: 'alice' } },
				{ operator: '!==', field: { name: 'bob' } },
				{ operator: 'in', field: { name: ['alice', 'charlie'] } },
				{ operator: 'nin', field: { name: ['dave'] } },
				{ operator: 'contains', field: { name: 'lic' } },
				{ operator: 'like', field: { name: 'ali' } },
				{ operator: 'between', field: { age: [100, 500] } }
			]
		} as any)
		expect(typeof evalAnd).toBe('function')
		// Plaintext matching and non-matching rows
		expect(evalAnd!({ name: 'alice', age: 250 })).toBe(true)
		expect(evalAnd!({ name: 'bob', age: 250 })).toBe(false)
		expect(evalAnd!({ name: 'alice', age: 50 })).toBe(false)

		// Encrypted candidate row with matching blind index, trigrams, and bucket -> 'maybe' (needs post-verification for trigrams/range)
		expect(
			evalAnd!({
				name: { __encrypted: true },
				age: { __encrypted: true },
				__idx: {
					name: { token: 'name:alice', trigrams: new Set(['lic', 'ali']) },
					age: { bucket: '200-299' }
				}
			})
		).toBe('maybe')

		// Encrypted row with wrong token is definitely pruned (false)
		expect(
			evalAnd!({
				name: { __encrypted: true },
				age: { __encrypted: true },
				__idx: {
					name: { token: 'name:bob', trigrams: new Set(['lic', 'ali']) },
					age: { bucket: '200-299' }
				}
			})
		).toBe(false)

		const evalNand = await compileTriStateFilterEvaluator(ctx, {
			operator: 'nand',
			field: []
		} as any)
		expect(evalNand!({})).toBe(false)

		const evalNor = await compileTriStateFilterEvaluator(ctx, {
			operator: 'nor',
			field: [{ operator: 'eq', field: { name: 'bob' } }]
		} as any)
		expect(evalNor!({ name: 'alice' })).toBe(true)
		expect(evalNor!({ name: 'bob' })).toBe(false)
	})
})
