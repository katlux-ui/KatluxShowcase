import { describe, it, expect } from 'vitest'
import { CECDHEncryptionProvider } from '#providers/EncryptionProvider/CECDHEncryptionProvider'

describe('CECDHEncryptionProvider branch coverage', () => {
	it('handles constructor variants, setDefaultKey, and key validation errors', async () => {
		const pair = await crypto.subtle.generateKey(
			{ name: 'ECDH', namedCurve: 'P-256' },
			true,
			['deriveKey', 'deriveBits']
		)

		const p1 = new CECDHEncryptionProvider({
			recipientPublicKey: pair.publicKey,
			recipientPrivateKey: pair.privateKey,
			kid: 'ecdh-1'
		})
		expect(p1.getRecipientPublicKey()).toBe(pair.publicKey)
		expect(p1.getRecipientPrivateKey()).toBe(pair.privateKey)
		expect(p1.getCurve()).toBe('P-256')
		const p1Enc = await p1.encrypt({ msg: 'p256' })
		expect(p1Enc.kid).toBe('ecdh-1')
		expect(p1Enc.alg).toBe('ECDH-P-256+AES-GCM-256')
		expect(await p1.decrypt(p1Enc)).toEqual({ msg: 'p256' })

		const p2 = new CECDHEncryptionProvider(pair.publicKey, pair.privateKey, 'P-384')
		expect(p2.getRecipientPublicKey()).toBe(pair.publicKey)
		expect(p2.getRecipientPrivateKey()).toBe(pair.privateKey)
		expect(p2.getCurve()).toBe('P-384')

		p2.setDefaultKey(null as any)
		expect(p2.getRecipientPublicKey()).toBeUndefined()
		expect(p2.getRecipientPrivateKey()).toBeUndefined()

		p2.setDefaultKey({ publicKey: pair.publicKey, privateKey: pair.privateKey })
		expect(p2.getRecipientPublicKey()).toBe(pair.publicKey)
		expect(p2.getRecipientPrivateKey()).toBe(pair.privateKey)

		p2.setDefaultKey(null as any)
		p2.setDefaultKey(pair.publicKey)
		expect(p2.getRecipientPublicKey()).toBe(pair.publicKey)
		expect(p2.getRecipientPrivateKey()).toBeUndefined()

		p2.setDefaultKey(pair.privateKey)
		expect(p2.getRecipientPrivateKey()).toBe(pair.privateKey)

		expect(() => p2.setDefaultKey('bad-passphrase' as any)).toThrow(/Use setRecipientPublicKey/)
		expect(() => p2.setRecipientPublicKey(pair.privateKey)).toThrow(/Invalid recipient public key/)
		expect(() => p2.setRecipientPrivateKey(pair.publicKey)).toThrow(/Invalid recipient private key/)
	})

	it('encrypts and decrypts payloads with P-384 and rejects wrong recipient private key', async () => {
		const pair = await crypto.subtle.generateKey(
			{ name: 'ECDH', namedCurve: 'P-384' },
			true,
			['deriveKey', 'deriveBits']
		)
		const wrongPair = await crypto.subtle.generateKey(
			{ name: 'ECDH', namedCurve: 'P-384' },
			true,
			['deriveKey', 'deriveBits']
		)
		const provider = new CECDHEncryptionProvider({
			publicKey: pair.publicKey,
			privateKey: pair.privateKey,
			curve: 'P-384',
			keyId: 'k-384'
		})

		const encrypted = await provider.encrypt({ secret: 'hello-ecdh' })
		expect(encrypted.__encrypted).toBe(true)
		expect(provider.isEncrypted(encrypted)).toBe(true)
		expect(encrypted.kid).toBe('k-384')
		expect(encrypted.alg).toBe('ECDH-P-384+AES-GCM-256')
		expect(encrypted.epk?.crv).toBe('P-384')
		expect(encrypted.ciphertext).not.toContain('hello-ecdh')

		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toEqual({ secret: 'hello-ecdh' })

		const wrongProvider = new CECDHEncryptionProvider({
			publicKey: wrongPair.publicKey,
			privateKey: wrongPair.privateKey,
			curve: 'P-384'
		})
		await expect(wrongProvider.decrypt(encrypted)).rejects.toThrow()
	})
})

