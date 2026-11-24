import { describe, it, expect } from 'vitest'
import { rewriteEncryptedFilters } from '../../services/EncryptionProvider/rewriteEncryptedFilters'
import { EDataFilterOperator } from '../../services/types'

describe('rewriteEncryptedFilters branch coverage', () => {
	it('throws when options is missing or not an object', async () => {
		await expect(rewriteEncryptedFilters([], null as any)).rejects.toThrow('options must be provided')
	})

	it('normalizes options.fields shorthand for blindIndex, trigrams, and rangeBuckets', async () => {
		const hmacKey = await crypto.subtle.importKey(
			'raw',
			new Uint8Array(32).fill(1),
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['sign']
		)
		const res = await rewriteEncryptedFilters(
			{
				active: true,
				operator: EDataFilterOperator.Equal,
				field: { email: 'a@b.com' }
			},
			{
				fields: {
					email: {
						blindIndex: {
							activeKid: 'k1',
							keys: { k1: { key: hmacKey, status: 'active' } }
						},
						trigrams: {
							activeKid: 'k1',
							keys: { k1: { key: hmacKey, status: 'active' } }
						},
						rangeBucket: { type: 'stepped', step: 100 }
					}
				}
			} as any
		)
		expect(res).toBeDefined()
		expect(res.filters).toBeDefined()
	})
})
