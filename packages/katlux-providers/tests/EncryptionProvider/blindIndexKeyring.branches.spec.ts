import { describe, it, expect } from 'vitest'
import { validateBlindIndexKeyring } from '../../services/EncryptionProvider/keyManager/blindIndexKeyring'

describe('blindIndexKeyring branch coverage', () => {
	it('validates keyring shape, activeKid, keys object, and HMAC CryptoKey', async () => {
		expect(() => validateBlindIndexKeyring(null as any)).toThrow(/ERR_BIDX_KEYRING_INVALID/)
		expect(() => validateBlindIndexKeyring({ activeKid: '', keys: {} } as any)).toThrow(/ERR_BIDX_KEYRING_INVALID/)
		expect(() => validateBlindIndexKeyring({ activeKid: 'k1', keys: null } as any)).toThrow(/ERR_BIDX_KEYRING_INVALID/)

		const aesKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, false, ['encrypt'])
		expect(() => validateBlindIndexKeyring({
			activeKid: 'k1',
			keys: { k1: { key: aesKey, status: 'active' } }
		} as any)).toThrow(/ERR_BIDX_KEYRING_INVALID/)

		const hmacKey = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
		expect(() => validateBlindIndexKeyring({
			activeKid: 'k1',
			keys: { k1: { key: hmacKey, status: 'active' } }
		})).not.toThrow()
	})
})

