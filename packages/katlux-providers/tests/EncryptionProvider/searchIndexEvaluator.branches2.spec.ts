import { describe, it, expect } from 'vitest'
import { compileTriStateFilterEvaluator } from '../../services/EncryptionProvider/searchIndex/searchIndexEvaluator'

describe('searchIndexEvaluator branch coverage', () => {
	it('normalizes string operator aliases and evaluates compound tri-state logic', async () => {
		const ctx: any = {
			indexedFields: new Set(['name', 'age']),
			isFieldIndexed: () => true,
			getEntry: (row: any, field: string) => row.__idx?.[field],
			getRowFieldValue: (row: any, field: string) => row?.[field],
			getBucketsForField: () => new Set(['200-299']),
			resolveBucketsForRange: () => new Set(['200-299']),
			options: { rangeBuckets: { age: { type: 'stepped', step: 100 } } },
			computeToken: async (_f: string, v: any) => String(v),
			computeTrigramTokens: async () => new Set(['lic']),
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
		expect(evalAnd!({ name: 'alice', age: 250 })).toBeDefined()

		const evalNand = await compileTriStateFilterEvaluator(ctx, {
			operator: 'nand',
			field: []
		} as any)
		expect(evalNand!({})).toBe(false)

		const evalNor = await compileTriStateFilterEvaluator(ctx, {
			operator: 'nor',
			field: [{ operator: 'eq', field: { name: 'bob' } }]
		} as any)
		expect(evalNor!({ name: 'alice' })).toBeDefined()
	})
})
