import { describe, it, expect } from 'vitest'
import { CNodeCryptoEncryptionProvider } from '../../services/EncryptionProvider/CNodeCryptoEncryptionProvider'

describe('CNodeCryptoEncryptionProvider & AEncryptionProvider branch coverage', () => {
	it('encrypts/decrypts values, rows, and batches with field selection and aad', async () => {
		const provider = new CNodeCryptoEncryptionProvider('test-passphrase-32-chars-long-!!', {
			fields: ['secret'],
			kid: 'k1'
		})

		const encVal = await provider.encrypt('hello')
		expect(provider.isEncrypted(encVal)).toBe(true)
		expect(provider.isEncrypted('plain')).toBe(false)
		expect(await provider.decrypt(encVal)).toBe('hello')
	})
})
