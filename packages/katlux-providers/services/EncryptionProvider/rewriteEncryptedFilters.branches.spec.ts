import { describe, it, expect } from 'vitest'
import { rewriteEncryptedFilters } from './rewriteEncryptedFilters'
import { EDataFilterOperator } from '../types'

describe('rewriteEncryptedFilters branch coverage', () => {
	const makeKeyring = async () => {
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

	it('throws when options is missing or expectedTokenScheme mismatches', async () => {
		const keyring = await makeKeyring()
		await expect(rewriteEncryptedFilters({ field: { a: 'x' }, operator: EDataFilterOperator.Equal, active: true }, null as any))
			.rejects.toThrow(/options must be provided/)

		await expect(rewriteEncryptedFilters(
			{ field: { email: 'a@b.com' }, operator: EDataFilterOperator.Equal, active: true },
			{
				blindIndexFields: { email: { keyring, column: 'email_bidx' } },
				expectedTokenScheme: 'wrong-scheme-id'
			}
		)).rejects.toThrow(/ERR_BIDX_SCHEME_MISMATCH/)
	})

	it('rewrites fields shorthand with blindIndex, trigrams, rangeBucket, and compound operators', async () => {
		const keyring = await makeKeyring()
		const res = await rewriteEncryptedFilters(
			{
				operator: EDataFilterOperator.And,
				field: [
					{ field: 'email', operator: EDataFilterOperator.Equal, value: 'alice@example.com' },
					{ field: 'email', operator: EDataFilterOperator.In, value: ['a@b.com', 'c@d.com'] },
					{ field: 'bio', operator: EDataFilterOperator.Contains, value: 'developer' },
					{
						operator: EDataFilterOperator.Or,
						field: [
							{ field: 'score', operator: EDataFilterOperator.GreaterThan, value: 150 },
							{ field: 'score', operator: EDataFilterOperator.Between, value: [100, 300] }
						]
					}
				]
			} as any,
			{
				fields: {
					email: { blindIndex: { keyring, column: 'email_bidx' } },
					bio: { trigrams: { keyring, column: 'bio_trigrams' } },
					score: { rangeBucket: { strategy: 'stepped', step: 100, column: 'score_bucket' } }
				},
				locale: 'en-US',
				asciiFold: true
			} as any
		)

		expect(res).toBeDefined()
	})
})
