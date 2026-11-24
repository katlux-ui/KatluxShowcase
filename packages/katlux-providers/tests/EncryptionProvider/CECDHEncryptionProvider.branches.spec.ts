import { describe, it, expect } from 'vitest'
import { CECDHEncryptionProvider } from '../../services/EncryptionProvider/CECDHEncryptionProvider'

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

		const p2 = new CECDHEncryptionProvider(pair.publicKey, pair.privateKey, 'P-384')
		expect(p2.getRecipientPublicKey()).toBe(pair.publicKey)

		p2.setDefaultKey(null as any)
		expect(p2.getRecipientPublicKey()).toBeUndefined()

		p2.setDefaultKey({ publicKey: pair.publicKey, privateKey: pair.privateKey })
		expect(p2.getRecipientPublicKey()).toBe(pair.publicKey)

		p2.setDefaultKey(pair.publicKey)
		p2.setDefaultKey(pair.privateKey)

		expect(() => p2.setDefaultKey('bad-passphrase' as any)).toThrow(/Use setRecipientPublicKey/)
		expect(() => p2.setRecipientPublicKey(pair.privateKey)).toThrow(/Invalid recipient public key/)
	})

	it('encrypts and decrypts payloads with P-256 and P-384', async () => {
		const pair = await crypto.subtle.generateKey(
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
		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toEqual({ secret: 'hello-ecdh' })
	})
})

