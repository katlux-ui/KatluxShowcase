import { describe, it, expect, vi } from 'vitest'
import { evaluateSearchField } from '#providers/EncryptionProvider/searchIndex/searchIndexEvaluator'
import { EDataFilterOperator } from '#providers/types'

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
		computeToken: vi.fn(async (val: any, field?: string) => field ? `tok:${field}:${val}` : `tok:${val}`),
		...overrides
	})

	it('returns null when entry is missing', async () => {
		const ctx = makeCtx()
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Equal, {}, 'email', 'a@b.com')).toBeNull()
	})

	it('evaluates rangeBuckets for plaintext and encrypted rows (positive and negative matches)', async () => {
		const ctx = makeCtx()
		const plainRow = { score: 150, __idx_score: { bucket: '100-200' } }
		expect(await evaluateSearchField(ctx, 'gt', plainRow, 'score', 100)).toBe(true)
		expect(await evaluateSearchField(ctx, 'gt', plainRow, 'score', 200)).toBe(false)

		const encRow = { score: { __encrypted: true }, __idx_score: { bucket: '100-200' } }
		expect(await evaluateSearchField(ctx, EDataFilterOperator.GreaterThan, encRow, 'score', 100)).toBe(true)

		const nonMatchingEncRow = { score: { __encrypted: true }, __idx_score: { bucket: '0-100' } }
		expect(await evaluateSearchField(ctx, EDataFilterOperator.GreaterThan, nonMatchingEncRow, 'score', 100)).toBe(false)

		const precomputedRow = { score: { __encrypted: true }, score_bucket: '100-200', __idx_score: {} }
		expect(await evaluateSearchField(ctx, EDataFilterOperator.LessThan, precomputedRow, 'score', 200)).toBe(true)

		const precomputedMiss = { score: { __encrypted: true }, score_bucket: '0-100', __idx_score: {} }
		expect(await evaluateSearchField(ctx, EDataFilterOperator.LessThan, precomputedMiss, 'score', 200)).toBe(false)

		const noBucketRow = { score: { __encrypted: true }, __idx_score: {} }
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Between, noBucketRow, 'score', [100, 200])).toBe(true)
	})

	it('evaluates Equal, NotEqual, In, and NotIn for plaintext, encrypted, and legacy tokens', async () => {
		const ctx = makeCtx({ options: { allowLegacyUnscopedTokens: true } })

		// Plaintext
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Equal, { email: 'a@b.com', __idx_email: {} }, 'email', 'a@b.com')).toBe(true)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Equal, { email: 'a@b.com', __idx_email: {} }, 'email', 'z@b.com')).toBe(false)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.In, { email: 'a@b.com', __idx_email: {} }, 'email', ['a@b.com'])).toBe(true)

		// Encrypted Equal / NotEqual
		const encRow = { email: { __encrypted: true }, __idx_email: { token: 'tok:email:a@b.com' } }
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Equal, encRow, 'email', 'a@b.com')).toBe(true)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.NotEqual, encRow, 'email', 'a@b.com')).toBe(false)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Equal, encRow, 'email', 'other@b.com')).toBe(false)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.NotEqual, encRow, 'email', 'other@b.com')).toBe(true)

		// Missing token falls back to candidate match (true)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Equal, { email: { __encrypted: true }, __idx_email: {} }, 'email', 'a@b.com')).toBe(true)

		// Legacy unscoped token accepted only when allowLegacyUnscopedTokens is true
		const legacyRow = { email: { __encrypted: true }, __idx_email: { token: 'tok:a@b.com' } }
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Equal, legacyRow, 'email', 'a@b.com')).toBe(true)
		const strictCtx = makeCtx({ options: { allowLegacyUnscopedTokens: false } })
		expect(await evaluateSearchField(strictCtx, EDataFilterOperator.Equal, legacyRow, 'email', 'a@b.com')).toBe(false)

		// Encrypted In / NotIn with Array and Set (both matches and misses)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.In, encRow, 'email', ['x', 'a@b.com'])).toBe(true)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.In, encRow, 'email', ['x', 'y'])).toBe(false)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.NotIn, encRow, 'email', new Set(['x', 'y']))).toBe(true)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.NotIn, encRow, 'email', new Set(['x', 'a@b.com']))).toBe(false)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.In, legacyRow, 'email', ['a@b.com'])).toBe(true)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.In, { email: { __encrypted: true }, __idx_email: {} }, 'email', ['a@b.com'])).toBe(true)
	})

	it('covers Contains, NotEqual, and unindexed encrypted field fallbacks with real token/trigram pruning', async () => {
		const ctx: any = {
			minSearchLength: 3,
			fields: ['email'],
			options: {},
			hasSearchIndex: true,
			getEntry: (row: any, field: string) => row[`__idx_${field}`] ?? null,
			getRowFieldValue: (row: any, field: string) => row[field],
			computeToken: async (val: any, field?: string) => (field ? `tok:${field}:${val}` : `tok:${val}`),
			computeTrigramTokens: async (val: any, field?: string) => new Set([field ? `tri:${field}:${val}` : `tri:${val}`]),
			computeBlindIndex: async (val: string) => `bidx:${val}`
		}
		const encRow = {
			email: { __encrypted: true },
			__idx_email: { token: 'tok:email:a@b.com', trigrams: new Set(['tri:email:abc']) }
		}
		expect(await evaluateSearchField(ctx, EDataFilterOperator.NotEqual, encRow, 'email', 'other@b.com')).toBe(true)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.NotEqual, encRow, 'email', 'a@b.com')).toBe(false)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Contains, encRow, 'email', 'abc')).toBe(true)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Contains, encRow, 'email', 'zzz')).toBe(false)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Equal, { email: null }, 'email', 'a@b.com')).toBeNull()
	})

	it('covers legacy unscoped tokens, scalar In/NotIn trigram pruning, and short query fallback', async () => {
		const ctx: any = {
			minSearchLength: 3,
			options: { allowLegacyUnscopedTokens: true },
			getEntry: (row: any, key: string) => row[`__idx_${key}`],
			getRowFieldValue: (row: any, key: string) => row[key],
			computeToken: async (v: any, k?: string) => (k ? `bidx:${k}:${v}` : `bidx:${v}`),
			computeTrigramTokens: async (v: any, k?: string) => new Set([k ? `tri:${k}:${v}` : `tri:${v}`]),
		}
		const encRow = {
			email: { __encrypted: true },
			__idx_email: { token: 'bidx:a@b.com', trigrams: new Set(['tri:abc']), bucket: 'b1' },
		}
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Equal, encRow, 'email', 'a@b.com')).toBe(true)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Equal, encRow, 'email', 'nope@b.com')).toBe(false)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.In, encRow, 'email', ['a@b.com', 'x@y.com'])).toBe(true)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.In, encRow, 'email', ['x@y.com'])).toBe(false)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.NotIn, encRow, 'email', ['other@b.com'])).toBe(true)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.NotIn, encRow, 'email', ['a@b.com'])).toBe(false)
		// Scalar string In/NotIn via legacy trigrams
		expect(await evaluateSearchField(ctx, EDataFilterOperator.In, encRow, 'email', 'abc')).toBe(true)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.In, encRow, 'email', 'zzz')).toBe(false)
		expect(await evaluateSearchField(ctx, EDataFilterOperator.NotIn, encRow, 'email', 'zzz')).toBe(true)
		// Short query (< minSearchLength) preserves candidate as true
		expect(await evaluateSearchField(ctx, EDataFilterOperator.Contains, encRow, 'email', 'a')).toBe(true)
	})
})

