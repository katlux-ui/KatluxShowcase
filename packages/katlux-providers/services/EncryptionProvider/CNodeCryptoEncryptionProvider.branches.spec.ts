import { describe, it, expect } from 'vitest'
import { CNodeCryptoEncryptionProvider } from './CNodeCryptoEncryptionProvider'

describe('CNodeCryptoEncryptionProvider branch coverage', () => {
	it('handles sync and async encrypt/decrypt with raw key, passphrase+pbkdf2, and kid', async () => {
		const rawKey = new Uint8Array(32).fill(42)
		const p1 = new CNodeCryptoEncryptionProvider(rawKey, { kid: 'node-k1', kdf: 'raw' as any, allowInsecureKdf: true })
		const encSync = p1.encryptSync({ msg: 'sync-secret' })
		expect(encSync.__encrypted).toBe(true)
		expect(p1.decryptSync(encSync)).toEqual({ msg: 'sync-secret' })

		const p2 = new CNodeCryptoEncryptionProvider('strong-passphrase-123456', {
			keyId: 'node-k2',
			kdf: 'pbkdf2',
			kdfIterations: 1000,
			allowInsecureKdf: true
		})
		const encAsync = await p2.encrypt({ msg: 'async-secret' })
		expect(await p2.decrypt(encAsync)).toEqual({ msg: 'async-secret' })
	})
})

