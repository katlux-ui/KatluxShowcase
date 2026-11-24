import { describe, it, expect } from 'vitest'
import { CRSAEncryptionProvider } from '../../services/EncryptionProvider/CRSAEncryptionProvider'

describe('CRSAEncryptionProvider branch coverage', () => {
	it('handles constructor variants, setDefaultKey, and key validation errors', async () => {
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

		const p1 = new CRSAEncryptionProvider({
			publicKey: pair.publicKey,
			privateKey: pair.privateKey,
			kid: 'rsa-1'
		})
		const enc = await p1.encrypt({ hello: 'rsa' })
		expect(await p1.decrypt(enc)).toEqual({ hello: 'rsa' })

		const p2 = new CRSAEncryptionProvider(pair.publicKey, pair.privateKey)
		p2.setDefaultKey(null as any)
		p2.setDefaultKey({ recipientPublicKey: pair.publicKey, recipientPrivateKey: pair.privateKey })
		p2.setDefaultKey(pair.publicKey)
		p2.setDefaultKey(pair.privateKey)

		expect(() => p2.setDefaultKey('bad-passphrase' as any)).toThrow(/Use setPublicKey/)
		expect(() => p2.setPublicKey(pair.privateKey)).toThrow(/Invalid public key/)
	})
})

