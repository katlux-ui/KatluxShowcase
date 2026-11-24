import { describe, it, expect } from 'vitest'
import { encryptPayload } from '../../../services/EncryptionProvider/keyManager/keyRekeying'

describe('keyRekeying branch coverage', () => {
	it('encryptPayload validates inputs and handles AAD/kid options', async () => {
		const key = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])

		await expect(encryptPayload(new Uint8Array(0), key)).rejects.toThrow(/non-empty data buffer/)
		await expect(encryptPayload(new ArrayBuffer(0), key)).rejects.toThrow(/non-empty data buffer/)
		await expect(encryptPayload(new Uint8Array([1, 2]), {} as any)).rejects.toThrow(/AES-GCM CryptoKey/)

		const res1 = await encryptPayload(new Uint8Array([1, 2, 3]), key, { aad: 'ctx', kid: 'k1' })
		expect(res1.__encrypted).toBe(true)
		expect(res1.kid).toBe('k1')
		expect(res1.aad).toBe(true)

		const res2 = await encryptPayload(new Uint8Array([1, 2, 3]).buffer, key, { aad: new Uint8Array([4, 5]) })
		expect(res2.aad).toBe(true)

		const res3 = await encryptPayload(new Uint8Array([1, 2, 3]), key, { aad: new ArrayBuffer(2) })
		expect(res3.aad).toBe(true)
	})

	it('encryptPayload validates inputs and supports string/Uint8Array/ArrayBuffer AAD and kid', async () => {
		const { encryptPayload } = await import('../../../services/EncryptionProvider/keyManager/keyRekeying')
		const aesKey = await crypto.subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
		const hmacKey = await crypto.subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, true, ['sign'])

		await expect(encryptPayload(new Uint8Array(0), aesKey)).rejects.toThrow()
		await expect(encryptPayload(new Uint8Array([1, 2]), hmacKey)).rejects.toThrow()

		const p1 = await encryptPayload(new Uint8Array([1, 2, 3]), aesKey, { aad: 'ctx-1', kid: 'k1' })
		expect(p1.aad).toBe(true)
		expect(p1.kid).toBe('k1')

		const p2 = await encryptPayload(new ArrayBuffer(4), aesKey, { aad: new Uint8Array([9]) })
		expect(p2.aad).toBe(true)

		const p3 = await encryptPayload(new Uint8Array([4, 5]), aesKey, { aad: new ArrayBuffer(2) })
		expect(p3.aad).toBe(true)
	})
})
