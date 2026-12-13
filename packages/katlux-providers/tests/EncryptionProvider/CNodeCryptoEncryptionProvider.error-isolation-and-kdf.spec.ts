import { describe, it, expect, vi } from 'vitest'
import * as crypto from 'node:crypto'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import type { IEncryptedPayload } from '#providers/EncryptionProvider/types'

describe('CNodeCryptoEncryptionProvider — Error Isolation, Salt Cache & Hardening', () => {
	const testSecret = 'node-crypto-server-secret-key-123'

	describe('BUG-029: Node Decryption Cell Failure Error Isolation & LRU Salt Cache', () => {
		it('preserves surrounding row fields when an individual cell fails decryption (sync & async)', async () => {
			const provider = new CNodeCryptoEncryptionProvider(testSecret, {
				allowedKids: ['key-primary']
			})
			provider.setKeyring({ 'key-primary': testSecret }, 'key-primary')

			// Encrypt two valid fields
			const record = {
				id: 101,
				validField1: 'TopSecret1',
				validField2: 'TopSecret2',
				unencryptedField: 'PlainData'
			}
			const encrypted = provider.encryptSync(record, { fields: ['validField1', 'validField2'] })

			// Now contaminate validField2 with an unauthorized/invalid kid
			const badKidRecord = {
				...encrypted,
				validField2: {
					...encrypted.validField2,
					kid: 'unauthorized-or-unknown-kid'
				}
			}

			// 1. Synchronous decryptSync with onDecryptError: true
			const decryptedSync = provider.decryptSync(badKidRecord, {
				fields: ['validField1', 'validField2'],
				onDecryptError: true
			})

			expect(typeof decryptedSync).toBe('object')
			expect(decryptedSync.id).toBe(101)
			expect(decryptedSync.unencryptedField).toBe('PlainData')
			expect(decryptedSync.validField1).toBe('TopSecret1')
			expect(decryptedSync.validField2).toBe('[⚠ Decryption Error]')
			expect(decryptedSync.__decryptErrors?.validField2).toBeDefined()
			expect(decryptedSync.__decryptErrors?.validField1).toBeUndefined()

			// 2. Asynchronous decrypt with onDecryptError: true
			const decryptedAsync = await provider.decrypt(badKidRecord, {
				fields: ['validField1', 'validField2'],
				onDecryptError: true
			})

			expect(typeof decryptedAsync).toBe('object')
			expect(decryptedAsync.id).toBe(101)
			expect(decryptedAsync.unencryptedField).toBe('PlainData')
			expect(decryptedAsync.validField1).toBe('TopSecret1')
			expect(decryptedAsync.validField2).toBe('[⚠ Decryption Error]')
			expect(decryptedAsync.__decryptErrors?.validField2).toBeDefined()

			// 3. decryptFieldsSync and decryptFields
			const decFieldsSync = provider.decryptFieldsSync(badKidRecord, ['validField1', 'validField2'], {
				onDecryptError: true
			})
			expect(decFieldsSync.validField1).toBe('TopSecret1')
			expect(decFieldsSync.validField2).toBe('[⚠ Decryption Error]')

			const decFieldsAsync = await provider.decryptFields(badKidRecord, ['validField1', 'validField2'], {
				onDecryptError: true
			})
			expect(decFieldsAsync.validField1).toBe('TopSecret1')
			expect(decFieldsAsync.validField2).toBe('[⚠ Decryption Error]')
		})

		it('isolates corrupted ciphertext / auth tag failure to the individual cell in arrays of rows', async () => {
			const provider = new CNodeCryptoEncryptionProvider(testSecret)
			const rows = [
				{ id: 1, secret: 'SecretOne', tag: 'Alpha' },
				{ id: 2, secret: 'SecretTwo', tag: 'Beta' },
				{ id: 3, secret: 'SecretThree', tag: 'Gamma' }
			]
			const encryptedRows = await provider.encrypt(rows, { fields: ['secret'] })

			// Corrupt the ciphertext of row 1
			const badCiphertext = Buffer.from(encryptedRows[1].secret.ciphertext, 'base64')
			badCiphertext[0] ^= 0xff
			encryptedRows[1].secret.ciphertext = badCiphertext.toString('base64')

			const decryptedRows = await provider.decrypt(encryptedRows, {
				fields: ['secret'],
				onDecryptError: true
			})

			expect(Array.isArray(decryptedRows)).toBe(true)
			expect(decryptedRows.length).toBe(3)

			// Row 0 intact
			expect(decryptedRows[0].id).toBe(1)
			expect(decryptedRows[0].secret).toBe('SecretOne')
			expect(decryptedRows[0].tag).toBe('Alpha')

			// Row 1 isolated failure
			expect(typeof decryptedRows[1]).toBe('object')
			expect(decryptedRows[1].id).toBe(2)
			expect(decryptedRows[1].tag).toBe('Beta')
			expect(decryptedRows[1].secret).toBe('[⚠ Decryption Error]')
			expect(decryptedRows[1].__decryptErrors?.secret).toBeDefined()

			// Row 2 intact
			expect(decryptedRows[2].id).toBe(3)
			expect(decryptedRows[2].secret).toBe('SecretThree')
			expect(decryptedRows[2].tag).toBe('Gamma')
		})

		it('reuses derived key in _decryptSaltCache when decrypting records sharing identical salt', async () => {
			const provider = new CNodeCryptoEncryptionProvider(testSecret, {
				kdf: 'pbkdf2',
				kdfIterations: 10_000
			})

			const fixedSalt = Buffer.alloc(16, 42).toString('base64')
			// Create 20 envelopes sharing the exact same salt
			const envelopes = []
			for (let i = 0; i < 20; i++) {
				const enc = provider.encryptSync({ recordIndex: i }, { kdfSalt: fixedSalt })
				envelopes.push(enc)
			}

			// Clear provider cache first
			(provider as any)._decryptSaltCache.clear()

			const cacheGetSpy = vi.spyOn((provider as any)._decryptSaltCache, 'get')
			try {
				for (const env of envelopes) {
					const dec = provider.decryptSync(env)
					expect(dec.recordIndex).toBeDefined()
				}

				// The salt cache should contain 1 entry and get() was queried for cached keys
				expect((provider as any)._decryptSaltCache.size).toBe(1)
				expect(cacheGetSpy).toHaveBeenCalled()
				const cachedEntry = (provider as any)._decryptSaltCache.values().next().value
				expect(cachedEntry.key).toBeDefined()
			} finally {
				cacheGetSpy.mockRestore()
			}
		})

		it('caps _decryptSaltCache at 100 entries and applies LRU eviction', () => {
			const provider = new CNodeCryptoEncryptionProvider(testSecret, {
				kdf: 'pbkdf2',
				kdfIterations: 1_000
			})

			// Decrypt 105 envelopes each having a distinct salt
			for (let i = 0; i < 105; i++) {
				const uniqueSalt = Buffer.alloc(16, i + 1).toString('base64')
				const enc = provider.encryptSync({ data: `item-${i}` }, { kdfSalt: uniqueSalt })
				provider.decryptSync(enc)
			}

			const cache = (provider as any)._decryptSaltCache as Map<string, any>
			expect(cache.size).toBe(100)

			// Salt 1 (first inserted) should have been evicted by LRU
			const firstSalt = Buffer.alloc(16, 1).toString('base64')
			let hasFirstSalt = false
			for (const key of cache.keys()) {
				if (key.includes(firstSalt)) {
					hasFirstSalt = true
					break
				}
			}
			expect(hasFirstSalt).toBe(false)

			// Salt 105 (last inserted) should be present
			const lastSalt = Buffer.alloc(16, 105).toString('base64')
			let hasLastSalt = false
			for (const key of cache.keys()) {
				if (key.includes(lastSalt)) {
					hasLastSalt = true
					break
				}
			}
			expect(hasLastSalt).toBe(true)
		})
	})

	describe('BUG-081: kdf: "none" locked to decryption-only with explicit opt-in (sync & async)', () => {
		function makeLegacyEnvelopeSync(secret: string, data: any, includeKdfField = false): IEncryptedPayload {
			const iv = crypto.randomBytes(12)
			const key = crypto.createHash('sha256').update(secret, 'utf8').digest()
			const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
			const ct = Buffer.concat([cipher.update(JSON.stringify(data), 'utf8'), cipher.final()])
			const tag = cipher.getAuthTag()
			return {
				__encrypted: true,
				ciphertext: Buffer.concat([ct, tag]).toString('base64'),
				iv: iv.toString('base64'),
				alg: 'AES-GCM',
				...(includeKdfField ? { kdf: 'none' } : {})
			}
		}

		it('unconditionally rejects encryptSync() and encrypt() with kdf: "none" even with allowInsecureKdf: true', async () => {
			;(globalThis as any).allowExpectedWarnings()
			const ctorNone = new CNodeCryptoEncryptionProvider(testSecret, { kdf: 'none', allowInsecureKdf: true })
			expect(() => ctorNone.encryptSync({ a: 1 })).toThrow(/ERR_INSECURE_KDF/)
			await expect(ctorNone.encrypt({ a: 1 })).rejects.toThrow(/ERR_INSECURE_KDF/)

			const defaultProvider = new CNodeCryptoEncryptionProvider(testSecret)
			expect(() => defaultProvider.encryptSync({ a: 1 }, { kdf: 'none' as any })).toThrow(/ERR_INSECURE_KDF/)
			expect(() => defaultProvider.encryptSync({ a: 1 }, { kdf: 'none' as any, allowInsecureKdf: true })).toThrow(/ERR_INSECURE_KDF/)
			await expect(defaultProvider.encrypt({ a: 1 }, { kdf: 'none' as any, allowInsecureKdf: true })).rejects.toThrow(/ERR_INSECURE_KDF/)

			// Even after warmupKeySync with allowInsecureKdf: true, encryptSync/encrypt stay blocked
			ctorNone.warmupKeySync({ allowInsecureKdf: true })
			expect(() => ctorNone.encryptSync({ a: 1 })).toThrow(/ERR_INSECURE_KDF/)
			await expect(ctorNone.encrypt({ a: 1 })).rejects.toThrow(/ERR_INSECURE_KDF/)
		})

		it('rejects decryptSync() and decrypt() of legacy passphrase envelopes unless allowInsecureKdf: true is set', async () => {
			const legacyMissingKdf = makeLegacyEnvelopeSync(testSecret, { mode: 'missing' }, false)
			const legacyExplicitNone = makeLegacyEnvelopeSync(testSecret, { mode: 'explicit' }, true)

			const defaultProvider = new CNodeCryptoEncryptionProvider(testSecret)
			expect(() => defaultProvider.decryptSync(legacyMissingKdf)).toThrow(/ERR_INSECURE_KDF/)
			expect(() => defaultProvider.decryptSync(legacyExplicitNone)).toThrow(/ERR_INSECURE_KDF/)
			await expect(defaultProvider.decrypt(legacyMissingKdf)).rejects.toThrow(/ERR_INSECURE_KDF/)
			await expect(defaultProvider.decrypt(legacyExplicitNone)).rejects.toThrow(/ERR_INSECURE_KDF/)

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			try {
				expect(defaultProvider.decryptSync(legacyMissingKdf, { allowInsecureKdf: true })).toEqual({ mode: 'missing' })
				expect(await defaultProvider.decrypt(legacyExplicitNone, { allowInsecureKdf: true })).toEqual({ mode: 'explicit' })
				expect(warnSpy).toHaveBeenCalledWith(
					expect.stringContaining('[CNodeCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF')
				)

				// Subsequent decrypt without allowInsecureKdf must still fail
				expect(() => defaultProvider.decryptSync(legacyMissingKdf)).toThrow(/ERR_INSECURE_KDF/)
				await expect(defaultProvider.decrypt(legacyExplicitNone)).rejects.toThrow(/ERR_INSECURE_KDF/)
			} finally {
				warnSpy.mockRestore()
			}
		})

		it('rejects unrecognized KDF strategies in sync and async paths', async () => {
			const provider = new CNodeCryptoEncryptionProvider(testSecret)
			expect(() => provider.encryptSync({ x: 1 }, { kdf: 'unknown-kdf' as any })).toThrow(/Unsupported KDF strategy/)
			await expect(provider.encrypt({ x: 1 }, { kdf: 'unknown-kdf' as any })).rejects.toThrow(/Unsupported KDF strategy/)
		})

		it('continues to allow raw 32-byte Buffer keys in sync and async regardless of kdf: "none" or missing kdf', async () => {
			const rawKey = Buffer.alloc(32, 9)
			const provider = new CNodeCryptoEncryptionProvider(rawKey, { kdf: 'none' })
			const encSync = provider.encryptSync({ rawSync: true })
			expect(encSync.kdf).toBeUndefined()
			expect(provider.decryptSync(encSync)).toEqual({ rawSync: true })

			const encAsync = await provider.encrypt({ rawAsync: true })
			expect(encAsync.kdf).toBeUndefined()
			expect(await provider.decrypt(encAsync)).toEqual({ rawAsync: true })
		})
	})
})

