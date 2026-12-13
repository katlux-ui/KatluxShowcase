import { describe, it, expect } from 'vitest'
import {
	validateBlindIndexKeyring,
	computeMultiBlindIndex
} from '../../services/EncryptionProvider/keyManager/blindIndexKeyring'
import { computeBlindIndex } from '../../services/EncryptionProvider/keyManager/keySignatures'

describe('blindIndexKeyring branch coverage', () => {
	it('validates keyring shape, activeKid, statuses, forbidden kids, and HMAC CryptoKey', async () => {
		expect(() => validateBlindIndexKeyring(null as any)).toThrow(/ERR_BIDX_KEYRING_INVALID/)
		expect(() => validateBlindIndexKeyring({ activeKid: '', keys: {} } as any)).toThrow(/ERR_BIDX_KEYRING_INVALID/)
		expect(() => validateBlindIndexKeyring({ activeKid: '__proto__', keys: {} } as any)).toThrow(/ERR_BIDX_KEYRING_INVALID/)
		expect(() => validateBlindIndexKeyring({ activeKid: 'k1', keys: null } as any)).toThrow(/ERR_BIDX_KEYRING_INVALID/)
		expect(() => validateBlindIndexKeyring({ activeKid: 'missing', keys: {} } as any)).toThrow(/ERR_BIDX_KEYRING_INVALID/)

		const aesKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt'])
		expect(() => validateBlindIndexKeyring({
			activeKid: 'k1',
			keys: { k1: { key: aesKey, status: 'active' } }
		} as any)).toThrow(/ERR_BIDX_KEYRING_INVALID/)

		const hmacKey1 = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
		const hmacKey2 = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])

		// Multiple active keys or invalid status rejected
		expect(() => validateBlindIndexKeyring({
			activeKid: 'k1',
			keys: {
				k1: { key: hmacKey1, status: 'active' },
				k2: { key: hmacKey2, status: 'active' }
			}
		})).toThrow(/exactly one active key/)

		expect(() => validateBlindIndexKeyring({
			activeKid: 'k1',
			keys: {
				k1: { key: hmacKey1, status: 'search-only' },
				k2: { key: hmacKey2, status: 'active' }
			}
		})).toThrow(/does not match activeKid/)

		expect(() => validateBlindIndexKeyring({
			activeKid: 'k1',
			keys: {
				k1: { key: hmacKey1, status: 'active' },
				k2: { key: hmacKey2, status: 'unknown' as any }
			}
		})).toThrow(/invalid status/)

		expect(() => validateBlindIndexKeyring({
			activeKid: 'k1',
			keys: { k1: { key: hmacKey1, status: 'active' } }
		})).not.toThrow()
	})

	it('computeMultiBlindIndex returns active then search-only tokens, excludes retired keys, and handles empty inputs', async () => {
		const activeKey = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
		const searchOnlyKey = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
		const retiredKey = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])

		const keyring = {
			activeKid: 'k2',
			keys: {
				k2: { key: activeKey, status: 'active' as const },
				k1: { key: searchOnlyKey, status: 'search-only' as const },
				k0: { key: retiredKey, status: 'retired' as const }
			}
		}

		expect(await computeMultiBlindIndex(null, keyring)).toEqual([])
		expect(await computeMultiBlindIndex(undefined, keyring)).toEqual([])
		expect(await computeMultiBlindIndex('   ', keyring)).toEqual([])

		const opts = { field: 'email', type: 'eq' as const }
		const tokens = await computeMultiBlindIndex('  Alice@Example.com ', keyring, opts)
		const expectedActive = await computeBlindIndex('alice@example.com', activeKey, opts)
		const expectedSearch = await computeBlindIndex('alice@example.com', searchOnlyKey, opts)
		const expectedRetired = await computeBlindIndex('alice@example.com', retiredKey, opts)

		expect(tokens).toEqual([expectedActive, expectedSearch])
		expect(tokens).not.toContain(expectedRetired)
	})
})

