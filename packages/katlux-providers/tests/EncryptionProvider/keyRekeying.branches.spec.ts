import { describe, it, expect } from 'vitest'
import {
	encryptPayload,
	decryptPayload,
	rekeyEncryptedPayload
} from '../../services/EncryptionProvider/keyManager/keyRekeying'

async function genAesGcmKey() {
	return crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
}

describe('keyRekeying branch coverage', () => {
	it('encryptPayload validates inputs and supports AAD (string, Uint8Array, ArrayBuffer) and kid', async () => {
		const key = await genAesGcmKey()
		const hmacKey = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])

		await expect(encryptPayload(new Uint8Array(0), key)).rejects.toThrow(/non-empty data buffer/)
		await expect(encryptPayload(new Uint8Array([1, 2]), hmacKey)).rejects.toThrow(/AES-GCM CryptoKey/)

		const enc1 = await encryptPayload(new Uint8Array([1, 2, 3]), key, { aad: 'my-aad', kid: 'k1' })
		expect(enc1.kid).toBe('k1')
		expect(enc1.aad).toBe(true)

		const dec1 = await decryptPayload(enc1, key, { aad: 'my-aad' })
		expect(new Uint8Array(dec1)).toEqual(new Uint8Array([1, 2, 3]))

		// Wrong AAD throws ERR_REKEY_DECRYPT_FAILED
		await expect(decryptPayload(enc1, key, { aad: 'wrong' })).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED/)

		// ArrayBuffer data & Uint8Array AAD
		const ab = new Uint8Array([4, 5, 6]).buffer
		const enc2 = await encryptPayload(ab, key, { aad: new Uint8Array([9, 9]) })
		const dec2 = await decryptPayload(enc2, key, { aad: new Uint8Array([9, 9]).buffer })
		expect(new Uint8Array(dec2)).toEqual(new Uint8Array([4, 5, 6]))
	})

	it('decryptPayload validates payload shape, algorithm, and key', async () => {
		const key = await genAesGcmKey()
		const hmacKey = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])

		await expect(decryptPayload(null as any, key)).rejects.toThrow(/Invalid payload shape/)
		await expect(decryptPayload({ __encrypted: true, ciphertext: 'a', iv: 'b', alg: 'AES-CBC' } as any, key)).rejects.toThrow(/Unsupported algorithm/)
		await expect(decryptPayload({ __encrypted: true, ciphertext: 'a', iv: 'b' } as any, hmacKey)).rejects.toThrow(/AES-GCM CryptoKey/)
	})

	it('rekeyEncryptedPayload validates payload and re-encrypts with newKey', async () => {
		const oldKey = await genAesGcmKey()
		const newKey = await genAesGcmKey()

		await expect(rekeyEncryptedPayload(null as any, oldKey, newKey)).rejects.toThrow()

		const enc = await encryptPayload(new Uint8Array([10, 20, 30]), oldKey, { aad: 'old-aad', kid: 'k1' })
		const rekeyed = await rekeyEncryptedPayload(enc, oldKey, newKey, { aad: 'old-aad', newAad: 'new-aad', newKid: 'k2' })
		expect(rekeyed.kid).toBe('k2')

		const dec = await decryptPayload(rekeyed, newKey, { aad: 'new-aad' })
		expect(new Uint8Array(dec)).toEqual(new Uint8Array([10, 20, 30]))
	})
})

