// @vitest-environment node
import { describe, it, expect } from 'vitest'
import { CNodeCryptoEncryptionProvider } from '../../services/EncryptionProvider/CNodeCryptoEncryptionProvider'

describe('CNodeCryptoEncryptionProvider — branch coverage', () => {
	const rawKey = 'test-passphrase-123'

	it('encrypts and decrypts primitives, objects, and records with raw key and AAD', async () => {
		const provider = new CNodeCryptoEncryptionProvider(() => rawKey, {
			kid: 'node-k1',
		})

		const enc = await provider.encrypt('hello world', { aad: 'ctx-1' })
		expect(enc.__encrypted).toBe(true)
		expect(await provider.decrypt(enc, { aad: 'ctx-1' })).toBe('hello world')

		const rec = { id: 1, secret: 'top', plain: 'ok' }
		const encRec = await provider.encrypt(rec as any, { fields: ['secret'], recordId: 1 } as any)
		expect((encRec.secret as any).__encrypted).toBe(true)
		expect(encRec.plain).toBe('ok')

		const decRec = await provider.decrypt(encRec as any, { fields: ['secret'], recordId: 1 } as any)
		expect(decRec.secret).toBe('top')
	})

	it('handles encrypt and decrypt with null/missing fields', async () => {
		const provider = new CNodeCryptoEncryptionProvider(() => rawKey)
		const rec = { id: 1, secret: 'a', empty: null }
		const encRec = await provider.encrypt(rec, { fields: ['secret', 'empty'] })
		expect((encRec.secret as any).__encrypted).toBe(true)
		const decRec = await provider.decrypt(encRec, { fields: ['secret', 'empty'] })
		expect(decRec.secret).toBe('a')
	})
})
