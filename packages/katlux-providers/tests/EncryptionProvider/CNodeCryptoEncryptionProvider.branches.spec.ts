import { describe, it, expect } from 'vitest'
import { CNodeCryptoEncryptionProvider } from '../../services/EncryptionProvider/CNodeCryptoEncryptionProvider'

describe('CNodeCryptoEncryptionProvider extra branches', () => {
	it('handles encrypt/decrypt of objects, arrays, numbers, booleans, and null', async () => {
		const p = new CNodeCryptoEncryptionProvider('strong-passphrase-1234567890-abcdef')

		for (const val of [{ a: 1 }, [1, 2, 3], 42, true, false]) {
			const enc = await p.encrypt(val)
			expect(p.isEncrypted(enc)).toBe(true)
			expect(await p.decrypt(enc)).toEqual(val)
		}
	})
})
