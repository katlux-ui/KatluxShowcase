import { describe, it, expect } from 'vitest'
import { isFieldBlindIndexStale } from '../../../services/EncryptionProvider/reencrypt/reencryptField'

describe('reencryptField branch coverage', () => {
	const makeKeyring = () => ({ activeKid: 'k1', keys: { k1: { key: {} as any, status: 'active' as const } } })

	it('isFieldBlindIndexStale handles reindexStaleTokens=false, missing keyring/fields, and staleTokenVersions', () => {
		expect(isFieldBlindIndexStale({ email: 'a' }, 'email', { reindexStaleTokens: false } as any)).toBe(false)
		expect(isFieldBlindIndexStale({ email: 'a' }, 'email', {} as any)).toBe(false)

		const opts: any = {
			blindIndex: { keyring: makeKeyring(), fields: ['email'], trigramFields: ['email'] },
			staleTokenVersions: ['unversioned', 1]
		}
		expect(isFieldBlindIndexStale({ email: 'a' }, 'email', opts)).toBe(true)
		expect(isFieldBlindIndexStale({ email_bidx_version: 1, email_trigrams_version: 2 }, 'email', opts)).toBe(true)
		expect(isFieldBlindIndexStale({ email_bidx_version: 2, email_trigrams_version: 1 }, 'email', opts)).toBe(true)
		expect(isFieldBlindIndexStale({ email_bidx_version: 2, email_trigrams_version: 2 }, 'email', opts)).toBe(false)
	})

	it('isFieldBlindIndexStale handles tokenVersion, versionTag, persistScheme, and reindexStaleTokens=true', () => {
		const opts: any = {
			blindIndex: {
				keyring: makeKeyring(),
				fields: ['email'],
				trigramFields: ['email'],
				version: 2,
				versionTag: 'v2',
				persistScheme: true
			},
			reindexStaleTokens: true
		}

		expect(isFieldBlindIndexStale({}, 'email', opts)).toBe(true)
		expect(isFieldBlindIndexStale({
			email_bidx_version: 2,
			email_bidx: 'v1:abc',
			email_trigrams_version: 2,
			email_trigrams: ['v2:abc']
		}, 'email', opts)).toBe(true)

		expect(isFieldBlindIndexStale({
			email_bidx_version: 2,
			email_bidx: 'v2:abc',
			email_bidx_scheme: 'wrong',
			email_trigrams_version: 2,
			email_trigrams: ['v2:abc']
		}, 'email', opts)).toBe(true)
	})
})

