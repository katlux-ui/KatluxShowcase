import { describe, it, expect, vi } from 'vitest'
import { evaluateSearchField } from './searchIndexEvaluator'
import { EDataFilterOperator } from '../../types'

describe('searchIndexEvaluator branch coverage', () => {
	const makeCtx = (overrides: any = {}) => ({
		options: {
			rangeBuckets: {
				score: { strategy: 'stepped', step: 100 }
			}
		},
		getEntry: vi.fn((row: any, field: string) => row[`__idx_${field}`] ?? null),
		getRowFieldValue: vi.fn((row: any, field: string) => row[field]),
		resolveBucketsForRange: vi.fn(() => new Set(['100-200'])),
		getBucketsForField: vi.fn(() => new Set(['0-100', '100-200'])),
		computeBlindIndex: vi.fn(async (val: any) => `bidx:${val}`),
		...overrides
	})

	it('returns null when entry is missing', async () => {
		const ctx = makeCtx()
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Equal, {}, 'email', 'a@b.com')).toBeNull()
	})

	it('evaluates rangeBuckets for plaintext and encrypted rows', async () => {
		const ctx = makeCtx()
		const plainRow = { score: 150, __idx_score: { bucket: '100-200' } }
		expect(await evaluateSearchField(ctx, 'gt', plainRow, 'score', 100)).toBe(true)

		const encRow = { score: { __encrypted: true }, __idx_score: { bucket: '100-200' } }
		expect(await evaluateSearchField(ctx, EDataFilterOperator.GreaterThan, encRow, 'score', 100)).toBe(true)

		const precomputedRow = { score: { __encrypted: true }, score_bucket: '100-200', __idx_score: {} }
		expect(await evaluateSearchField(ctx, EDataFilterOperator.LessThan, precomputedRow, 'score', 200)).toBe(true)

		const noBucketRow = { score: { __encrypted: true }, __idx_score: {} }
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Between, noBucketRow, 'score', [100, 200])).toBe(true)
	})
})

