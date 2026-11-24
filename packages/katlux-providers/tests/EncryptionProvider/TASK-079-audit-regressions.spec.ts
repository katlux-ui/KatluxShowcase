import { describe, expect, it, vi } from 'vitest'
import { CNodeCryptoEncryptionProvider } from '../../services/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '../../services/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'

describe('TASK-079: Encryption Architecture Audit Regressions', () => {
	it('CWebCryptoAESCBCProvider deduplicates concurrent initial encrypt() PBKDF2 derivations', async () => {
		const provider = new CWebCryptoAESCBCProvider('concurrent-cbc-passphrase', {
			kdf: 'pbkdf2',
			kdfIterations: 100_000
		})
		const deriveBitsSpy = vi.spyOn(globalThis.crypto.subtle, 'deriveBits')

		const payloads = Array.from({ length: 8 }, (_, i) => `secret-payload-${i}`)
		const envelopes = await Promise.all(payloads.map(p => provider.encrypt(p)))

		expect(deriveBitsSpy).toHaveBeenCalledTimes(1)
		const salts = new Set(envelopes.map(e => e.salt))
		expect(salts.size).toBe(1)

		const decrypted = await Promise.all(envelopes.map(e => provider.decrypt(e)))
		expect(decrypted).toEqual(payloads)
		deriveBitsSpy.mockRestore()
	})

	it('CWebCryptoEncryptionProvider.setKeyring() invalidates _keyringCache on key rotation under same kid', async () => {
		const provider = new CWebCryptoEncryptionProvider({
			keys: { k1: 'old-passphrase-1' },
			activeKid: 'k1',
			kdf: 'pbkdf2',
			kdfIterations: 10_000
		} as any)
		const envOld = await provider.encrypt('hello-old')
		expect(await provider.decrypt(envOld)).toBe('hello-old')

		provider.setKeyring({ k1: 'new-passphrase-2' }, 'k1')
		const envNew = await provider.encrypt('hello-new')
		expect(await provider.decrypt(envNew)).toBe('hello-new')
		await expect(provider.decrypt(envOld)).rejects.toThrow()
	})

	it('CNodeCryptoEncryptionProvider.setKeyring() zeros old _keyringCache buffers and uses rotated key', async () => {
		const provider = new CNodeCryptoEncryptionProvider({
			keys: { k1: 'old-node-passphrase-1' },
			activeKid: 'k1',
			kdf: 'pbkdf2',
			kdfIterations: 10_000
		} as any)
		await provider.warmupKey()
		const oldEntry = (provider as any)._keyringCache.get('kid:k1')
		expect(oldEntry?.key).toBeInstanceOf(Buffer)
		const oldBuf = oldEntry.key as Buffer

		provider.setKeyring({ k1: 'new-node-passphrase-2' }, 'k1')
		expect(oldBuf.every(b => b === 0)).toBe(true)

		const envNew = await provider.encrypt('node-new')
		expect(await provider.decrypt(envNew)).toBe('node-new')
	})
})

