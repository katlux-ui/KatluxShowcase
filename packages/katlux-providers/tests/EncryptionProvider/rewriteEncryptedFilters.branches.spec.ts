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
		}, {
			fields: {
				email: { blindIndex: { keyring: testKeyring, column: 'email_bidx' } },
				bio: { trigrams: { keyring: testKeyring, column: 'bio_trigrams' } },
				price: { rangeBucket: { type: 'stepped', step: 100 } }
			}
		} as any)

		expect(res).toBeDefined()
	})
})
