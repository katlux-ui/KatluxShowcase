import { describe, it, expect } from 'vitest'
import { encryptPayload, decryptPayload } from './keyRekeying'

describe('keyRekeying branch coverage', () => {
	const makeAesKey = async (alg = 'AES-GCM') => {
		return crypto.subtle.generateKey(
			{ name: alg, length: 256 },
			true,
			['encrypt', 'decrypt']
		)
	}

	it('encryptPayload validates inputs and supports string, Uint8Array, ArrayBuffer AAD and kid', async () => {
		const key = await makeAesKey()
		const hmacKey = await crypto.subtle.generateKey(
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['sign']
		)

		await expect(encryptPayload(new Uint8Array(0), key)).rejects.toThrow(/non-empty data buffer/)
		await expect(encryptPayload(new ArrayBuffer(0), key)).rejects.toThrow(/non-empty data buffer/)
		await expect(encryptPayload(new Uint8Array([1, 2]), hmacKey)).rejects.toThrow(/AES-GCM CryptoKey/)

		const enc1 = await encryptPayload(new Uint8Array([1, 2, 3]), key, { aad: 'ctx-1', kid: 'k1' })
		expect(enc1.kid).toBe('k1')
		expect(enc1.aad).toBe(true)

		const dec1 = await decryptPayload(enc1, key, { aad: 'ctx-1' })
		expect(new Uint8Array(dec1)).toEqual(new Uint8Array([1, 2, 3]))

		const enc2 = await encryptPayload(new Uint8Array([4, 5]).buffer, key, { aad: new Uint8Array([9, 8]).buffer })
		const dec2 = await decryptPayload(enc2, key, { aad: new Uint8Array([9, 8]).buffer })
		expect(new Uint8Array(dec2)).toEqual(new Uint8Array([4, 5]))
	})

	it('decryptPayload validates payload shape, algorithm, and key type', async () => {
		const key = await makeAesKey()
		const hmacKey = await crypto.subtle.generateKey(
			{ name: 'HMAC', hash: 'SHA-256' },
			false,
			['sign']
		)

		await expect(decryptPayload(null as any, key)).rejects.toThrow(/Invalid payload shape/)
		await expect(decryptPayload({ __encrypted: true, ciphertext: 'a', iv: 'b', alg: 'AES-CBC' } as any, key))
			.rejects.toThrow(/Unsupported algorithm/)
		await expect(decryptPayload({ __encrypted: true, ciphertext: 'a', iv: 'b', alg: 'AES-GCM' } as any, hmacKey))
			.rejects.toThrow(/AES-GCM CryptoKey/)
	})
})

