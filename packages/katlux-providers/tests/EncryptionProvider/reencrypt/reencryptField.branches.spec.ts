import { describe, it, expect } from 'vitest'
import {
	isFieldBlindIndexStale,
	validateReindexTokenVersioning
} from '#providers/EncryptionProvider/reencrypt/reencryptField'
import { computeBlindIndexSchemeId } from '#providers/EncryptionProvider/keyManager/keySignatures'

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

	it('isFieldBlindIndexStale detects stale vs up-to-date tokenVersion, versionTag, and persistScheme', () => {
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
		const expectedScheme = computeBlindIndexSchemeId({ legacyUnscopedTokens: false })

		// Missing metadata -> stale
		expect(isFieldBlindIndexStale({}, 'email', opts)).toBe(true)

		// Mismatched versionTag prefix on bidx -> stale
		expect(isFieldBlindIndexStale({
			email_bidx_version: 2,
			email_bidx: 'v1:abc',
			email_bidx_scheme: expectedScheme,
			email_trigrams_version: 2,
			email_trigrams: ['v2:abc'],
			email_trigrams_scheme: expectedScheme
		}, 'email', opts)).toBe(true)

		// Mismatched scheme on bidx -> stale
		expect(isFieldBlindIndexStale({
			email_bidx_version: 2,
			email_bidx: 'v2:abc',
			email_bidx_scheme: 'wrong',
			email_trigrams_version: 2,
			email_trigrams: ['v2:abc'],
			email_trigrams_scheme: expectedScheme
		}, 'email', opts)).toBe(true)

		// Mismatched versionTag on trigrams -> stale
		expect(isFieldBlindIndexStale({
			email_bidx_version: 2,
			email_bidx: 'v2:abc',
			email_bidx_scheme: expectedScheme,
			email_trigrams_version: 2,
			email_trigrams: ['v1:abc'],
			email_trigrams_scheme: expectedScheme
		}, 'email', opts)).toBe(true)

		// Up-to-date row matching version, tag prefix, and persisted schemes -> not stale
		expect(isFieldBlindIndexStale({
			email_bidx_version: 2,
			email_bidx: 'v2:abc',
			email_bidx_scheme: expectedScheme,
			email_trigrams_version: 2,
			email_trigrams: ['v2:abc'],
			email_trigrams_scheme: expectedScheme
		}, 'email', opts)).toBe(false)
	})

	it('validateReindexTokenVersioning enforces explicit non-conflicting tokenVersion when re-indexing', () => {
		// No blind-index re-indexing configured -> no-op
		expect(() => validateReindexTokenVersioning({} as any)).not.toThrow()

		// Missing tokenVersion -> throws ERR_REINDEX_TOKEN_VERSION_REQUIRED
		expect(() =>
			validateReindexTokenVersioning({
				blindIndex: { keyring: makeKeyring(), fields: ['email'] }
			} as any)
		).toThrow(/ERR_REINDEX_TOKEN_VERSION_REQUIRED/)

		// Conflicting blindIndex.version vs top-level tokenVersion -> throws ERR_REINDEX_VERSION_CONFLICT
		expect(() =>
			validateReindexTokenVersioning({
				tokenVersion: 2,
				blindIndex: { keyring: makeKeyring(), fields: ['email'], version: 3 }
			} as any)
		).toThrow(/ERR_REINDEX_VERSION_CONFLICT/)

		// Valid explicit version passes
		expect(() =>
			validateReindexTokenVersioning({
				tokenVersion: 2,
				blindIndex: { keyring: makeKeyring(), fields: ['email'], version: 2 }
			} as any)
		).not.toThrow()
	})
})

