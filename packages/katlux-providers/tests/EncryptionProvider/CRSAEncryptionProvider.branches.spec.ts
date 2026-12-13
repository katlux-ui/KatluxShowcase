import { describe, it, expect } from 'vitest'
import { CRSAEncryptionProvider } from '#providers/EncryptionProvider/CRSAEncryptionProvider'

describe('CRSAEncryptionProvider branch coverage', () => {
	it('handles constructor variants, setDefaultKey, key validation errors, and decryption isolation', async () => {
		const pair = await crypto.subtle.generateKey(
			{
				name: 'RSA-OAEP',
				modulusLength: 2048,
				publicExponent: new Uint8Array([1, 0, 1]),
				hash: 'SHA-256'
			},
			true,
			['encrypt', 'decrypt']
		)
		const otherPair = await crypto.subtle.generateKey(
			{
				name: 'RSA-OAEP',
				modulusLength: 2048,
				publicExponent: new Uint8Array([1, 0, 1]),
				hash: 'SHA-256'
			},
			true,
			['encrypt', 'decrypt']
		)

		const p1 = new CRSAEncryptionProvider({
			publicKey: pair.publicKey,
			privateKey: pair.privateKey,
			kid: 'rsa-1'
		})
		expect(p1.getPublicKey()).toBe(pair.publicKey)
		expect(p1.getPrivateKey()).toBe(pair.privateKey)

		const enc = await p1.encrypt({ hello: 'rsa' })
		expect(p1.isEncrypted(enc)).toBe(true)
		expect(enc.__encrypted).toBe(true)
		expect(enc.kid).toBe('rsa-1')
		expect(typeof enc.wrappedKey).toBe('string')
		expect(enc.ciphertext).not.toContain('rsa')
		expect(await p1.decrypt(enc)).toEqual({ hello: 'rsa' })

		// Wrong RSA private key cannot unwrap data key
		const wrongProvider = new CRSAEncryptionProvider(otherPair.publicKey, otherPair.privateKey)
		await expect(wrongProvider.decrypt(enc)).rejects.toThrow()

		const p2 = new CRSAEncryptionProvider(pair.publicKey, pair.privateKey)
		expect(p2.getPublicKey()).toBe(pair.publicKey)
		expect(p2.getPrivateKey()).toBe(pair.privateKey)

		p2.setDefaultKey(null as any)
		expect(p2.getPublicKey()).toBeUndefined()
		expect(p2.getPrivateKey()).toBeUndefined()

		p2.setDefaultKey({ recipientPublicKey: pair.publicKey, recipientPrivateKey: pair.privateKey })
		expect(p2.getPublicKey()).toBe(pair.publicKey)
		expect(p2.getPrivateKey()).toBe(pair.privateKey)

		p2.setDefaultKey(null as any)
		p2.setDefaultKey(pair.publicKey)
		expect(p2.getPublicKey()).toBe(pair.publicKey)
		expect(p2.getPrivateKey()).toBeUndefined()

		p2.setDefaultKey(pair.privateKey)
		expect(p2.getPrivateKey()).toBe(pair.privateKey)
		const p2Enc = await p2.encrypt({ restored: true })
		expect(await p2.decrypt(p2Enc)).toEqual({ restored: true })

		expect(() => p2.setDefaultKey('bad-passphrase' as any)).toThrow(/Use setPublicKey/)
		expect(() => p2.setPublicKey(pair.privateKey)).toThrow(/Invalid public key/)
		expect(() => p2.setPrivateKey(pair.publicKey)).toThrow(/Invalid private key/)
	})
})

