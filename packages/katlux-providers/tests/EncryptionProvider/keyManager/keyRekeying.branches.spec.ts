import { describe, it, expect } from 'vitest'
import {
	encryptPayload,
	decryptPayload,
	rekeyEncryptedPayload
} from '#providers/EncryptionProvider/keyManager/keyRekeying'

describe('keyRekeying branch coverage', () => {
	it('encryptPayload validates inputs, enforces AAD binding across buffer types, and round-trips through decryptPayload', async () => {
		const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
		const hmacKey = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, true, ['sign'])

		await expect(encryptPayload(new Uint8Array(0), key)).rejects.toThrow(/non-empty data buffer/)
		await expect(encryptPayload(new ArrayBuffer(0), key)).rejects.toThrow(/non-empty data buffer/)
		await expect(encryptPayload(new Uint8Array([1, 2]), {} as any)).rejects.toThrow(/AES-GCM CryptoKey/)
		await expect(encryptPayload(new Uint8Array([1, 2]), hmacKey)).rejects.toThrow(/AES-GCM CryptoKey/)

		// String AAD + kid
		const res1 = await encryptPayload(new Uint8Array([1, 2, 3]), key, { aad: 'ctx', kid: 'k1' })
		expect(res1.__encrypted).toBe(true)
		expect(res1.alg).toBe('AES-GCM')
		expect(res1.kid).toBe('k1')
		expect(res1.aad).toBe(true)
		expect(new Uint8Array(await decryptPayload(res1, key, { aad: 'ctx' }))).toEqual(new Uint8Array([1, 2, 3]))
		await expect(decryptPayload(res1, key, { aad: 'wrong-ctx' })).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED/)
		await expect(decryptPayload(res1, key)).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED/)

		// ArrayBuffer payload + Uint8Array AAD
		const res2 = await encryptPayload(new Uint8Array([1, 2, 3]).buffer, key, { aad: new Uint8Array([4, 5]) })
		expect(res2.aad).toBe(true)
		expect(res2.iv).not.toBe(res1.iv)
		expect(new Uint8Array(await decryptPayload(res2, key, { aad: new Uint8Array([4, 5]) }))).toEqual(new Uint8Array([1, 2, 3]))
		await expect(decryptPayload(res2, key, { aad: new Uint8Array([4, 6]) })).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED/)

		// Uint8Array payload + ArrayBuffer AAD
		const aadBuf = new Uint8Array([7, 8]).buffer
		const res3 = await encryptPayload(new Uint8Array([4, 5]), key, { aad: aadBuf })
		expect(res3.aad).toBe(true)
		expect(new Uint8Array(await decryptPayload(res3, key, { aad: aadBuf }))).toEqual(new Uint8Array([4, 5]))
	})

	it('rekeyEncryptedPayload rotates key, kid, and AAD while invalidating the previous key', async () => {
		const oldKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
		const newKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])

		const original = await encryptPayload(new Uint8Array([9, 8, 7, 6]), oldKey, { aad: 'ctx-1', kid: 'k1' })
		const rotated = await rekeyEncryptedPayload(original, oldKey, newKey, {
			aad: 'ctx-1',
			newAad: 'ctx-2',
			newKid: 'k2'
		})

		expect(rotated.__encrypted).toBe(true)
		expect(rotated.kid).toBe('k2')
		expect(rotated.aad).toBe(true)
		expect(rotated.iv).not.toBe(original.iv)
		expect(rotated.ciphertext).not.toBe(original.ciphertext)

		expect(new Uint8Array(await decryptPayload(rotated, newKey, { aad: 'ctx-2' }))).toEqual(new Uint8Array([9, 8, 7, 6]))
		await expect(decryptPayload(rotated, oldKey, { aad: 'ctx-2' })).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED/)
		await expect(decryptPayload(rotated, newKey, { aad: 'ctx-1' })).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED/)
	})
})
