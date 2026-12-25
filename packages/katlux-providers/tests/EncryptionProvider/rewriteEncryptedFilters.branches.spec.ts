import { describe, it, expect } from 'vitest'
import { rewriteEncryptedFilters } from '../../services/EncryptionProvider/rewriteEncryptedFilters'
import { EDataFilterOperator } from '../../services/types'

async function createTestKeyring() {
	const key = await crypto.subtle.importKey(
		'raw',
		new Uint8Array(32).fill(7),
		{ name: 'HMAC', hash: 'SHA-256' },
		false,
		['sign']
	)
	return {
		activeKid: 'k1',
		keys: { k1: { key, status: 'active' as const } }
	}
}

describe('rewriteEncryptedFilters branch coverage', () => {
	it('throws when options are missing or expectedTokenScheme mismatches', async () => {
		await expect(rewriteEncryptedFilters({ a: 1 } as any, null as any)).rejects.toThrow(/options must be provided/)
		await expect(rewriteEncryptedFilters({ a: 1 } as any, {
			expectedTokenScheme: 'wrong-scheme'
		} as any)).rejects.toThrow(/ERR_BIDX_SCHEME_MISMATCH/)
	})

	it('normalizes fields shorthand (blindIndex, trigrams, rangeBucket) and rewrites compound filters', async () => {
		const testKeyring = await createTestKeyring()
		const res = await rewriteEncryptedFilters({
			operator: EDataFilterOperator.And,
			field: [
				{ operator: EDataFilterOperator.Equal, field: { email: 'alice@example.com' } },
				{ operator: EDataFilterOperator.Contains, field: { bio: 'developer' } },
				{ operator: EDataFilterOperator.Between, field: { price: [100, 500] } },
				{ operator: EDataFilterOperator.In, field: { email: ['a@b.com', 'c@d.com'] } }
			]
		} as any, {
			fields: {
				email: { blindIndex: { keyring: testKeyring, column: 'email_bidx' } },
				bio: { trigrams: { keyring: testKeyring, column: 'bio_trigrams' } },
				price: { rangeBucket: { type: 'stepped', step: 100, min: 0, max: 1000, sensitivity: 'standard' } }
			}
		} as any)

		const root = res.filters as any
		expect(root.operator).toBe(EDataFilterOperator.And)
		expect(root.field).toHaveLength(4)
		expect(res.totalCandidateTokens).toBeGreaterThan(0)
		expect(res.tokenSchemeId).toBe('lp1|scope=field-type|locale=default|asciiFold=0|norm=none')

		// Exact email -> email_bidx In with single HMAC token and no plaintext
		const [emailEq, bioContains, priceBetween, emailIn] = root.field
		expect(emailEq.operator).toBe(EDataFilterOperator.In)
		expect(emailEq.field.email_bidx).toHaveLength(1)
		expect(emailEq.field.email_bidx[0]).toMatch(/^[a-f0-9]{64}$/)

		// Trigram contains -> bio_trigrams with hashed trigram tokens (no plaintext)
		const bioSerialized = JSON.stringify(bioContains)
		expect(bioSerialized).toContain('bio_trigrams')
		expect(bioSerialized).not.toContain('developer')
		expect(bioSerialized).not.toContain('dev')

		// Range bucket between [100, 500] -> exact stepped buckets
		expect(priceBetween.operator).toBe(EDataFilterOperator.In)
		expect(priceBetween.field.price_bucket).toEqual([
			'100-199',
			'200-299',
			'300-399',
			'400-499',
			'500-599'
		])

		// In ['a@b.com', 'c@d.com'] -> 2 distinct hashed tokens on email_bidx
		expect(emailIn.operator).toBe(EDataFilterOperator.In)
		expect(emailIn.field.email_bidx).toHaveLength(2)
		expect(new Set(emailIn.field.email_bidx).size).toBe(2)
		expect(emailIn.field.email_bidx.every((t: string) => /^[a-f0-9]{64}$/.test(t))).toBe(true)
	})

	it('handles null filter, Or compound, and comparison operators with exact bucket resolution', async () => {
		const testKeyring = await createTestKeyring()
		expect((await rewriteEncryptedFilters(null as any, { fields: {} } as any)).filters).toBeNull()

		const res = await rewriteEncryptedFilters({
			operator: EDataFilterOperator.Or,
			field: [
				{ operator: EDataFilterOperator.GreaterThan, field: { price: 100 } },
				{ operator: EDataFilterOperator.LessThan, field: { price: 500 } },
				{ operator: EDataFilterOperator.GreaterThanOrEqual, field: { price: 50 } },
				{ operator: EDataFilterOperator.LessThanOrEqual, field: { price: 600 } },
				{ operator: EDataFilterOperator.Equal, field: { other: 'plain' } }
			]
		} as any, {
			fields: {
				bio: { trigrams: { keyring: testKeyring, column: 'bio_trigrams' } },
				price: { rangeBucket: { type: 'stepped', step: 100, min: 0, max: 1000, sensitivity: 'standard' } }
			}
		} as any)

		const root = res.filters as any
		expect(root.operator).toBe(EDataFilterOperator.Or)
		expect(root.field).toHaveLength(5)
		expect(res.totalCandidateTokens).toBeGreaterThan(0)
		expect(res.tokenSchemeId).toBe('lp1|scope=field-type|locale=default|asciiFold=0|norm=none')

		const [gtNode, ltNode, gteNode, lteNode, plainNode] = root.field
		expect(gtNode.operator).toBe(EDataFilterOperator.In)
		expect(gtNode.field.price_bucket).not.toContain('0-99')
		expect(gtNode.field.price_bucket).toContain('100-199')
		expect(gtNode.field.price_bucket).toContain('1000-1099')

		expect(ltNode.operator).toBe(EDataFilterOperator.In)
		expect(ltNode.field.price_bucket).toEqual(['0-99', '100-199', '200-299', '300-399', '400-499', '500-599'])

		expect(gteNode.operator).toBe(EDataFilterOperator.In)
		expect(gteNode.field.price_bucket).toContain('0-99')
		expect(gteNode.field.price_bucket).toContain('1000-1099')

		expect(lteNode.operator).toBe(EDataFilterOperator.In)
		expect(lteNode.field.price_bucket).toEqual([
			'0-99',
			'100-199',
			'200-299',
			'300-399',
			'400-499',
			'500-599',
			'600-699'
		])

		expect(plainNode).toEqual({
			operator: EDataFilterOperator.Equal,
			field: { other: 'plain' }
		})
	})
})
