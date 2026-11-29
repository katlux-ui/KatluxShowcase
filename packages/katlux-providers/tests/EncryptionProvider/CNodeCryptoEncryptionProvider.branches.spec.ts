import { describe, it, expect } from 'vitest'
import { CNodeCryptoEncryptionProvider } from '../../services/EncryptionProvider/CNodeCryptoEncryptionProvider'

describe('CNodeCryptoEncryptionProvider extra branches', () => {
	it('handles encrypt/decrypt of objects, arrays, numbers, booleans, nullish passthrough, and tamper rejection', async () => {
		const p = new CNodeCryptoEncryptionProvider('strong-passphrase-1234567890-abcdef')

		// Null and undefined pass through unchanged without producing an envelope
		expect(await p.encrypt(null)).toBeNull()
		expect(await p.encrypt(undefined)).toBeUndefined()

		for (const val of [{ a: 1 }, [1, 2, 3], 42, true, false, 'sensitive-text']) {
			const enc = await p.encrypt(val)
			expect(p.isEncrypted(enc)).toBe(true)
			expect(enc.__encrypted).toBe(true)
			expect(typeof enc.iv).toBe('string')
			expect(typeof enc.ciphertext).toBe('string')
			expect(enc.ciphertext).not.toContain('sensitive-text')
			expect(await p.decrypt(enc)).toEqual(val)
		}

		// Repeated encryptions use distinct IVs and ciphertexts
		const enc1 = await p.encrypt('repeat-value')
		const enc2 = await p.encrypt('repeat-value')
		expect(enc1.iv).not.toBe(enc2.iv)
		expect(enc1.ciphertext).not.toBe(enc2.ciphertext)

		// Wrong passphrase rejects decryption
		const wrongProvider = new CNodeCryptoEncryptionProvider('wrong-passphrase-1234567890-abcdef')
		await expect(wrongProvider.decrypt(enc1)).rejects.toThrow()

		// Tampered ciphertext fails GCM authentication
		const tampered = { ...enc1, ciphertext: enc1.ciphertext.slice(0, -2) + (enc1.ciphertext.endsWith('AA') ? 'BB' : 'AA') }
		await expect(p.decrypt(tampered)).rejects.toThrow()

		// AAD binding enforces exact match
		const aadEnc = await p.encrypt({ token: 'xyz' }, { aad: 'scope:1' })
		expect(await p.decrypt(aadEnc, { aad: 'scope:1' })).toEqual({ token: 'xyz' })
		await expect(p.decrypt(aadEnc, { aad: 'scope:2' })).rejects.toThrow()
	})
})
