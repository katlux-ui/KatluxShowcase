import { describe, it, expect, vi } from 'vitest'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { isEncrypted } from '#providers/EncryptionProvider/index'
import { isDataEncrypted } from '#providers/DataProvider/AAPIDataProvider'
import type { IEncryptedPayload, TKdfStrategy, TKdfHash, TEncryptionAlgorithm } from '#providers/EncryptionProvider/types'

describe('CWebCryptoEncryptionProvider — Lifecycle, Isolation & Hardening', () => {
	const testSecret = 'super-secret-master-key-32-chars!'

	it('Pass 9 #8: HKDF key derivation respects info option and differentiates derived keys', async () => {
		;(globalThis as any).allowExpectedWarnings()
		const providerA = new CWebCryptoEncryptionProvider('shared-passphrase', { kdf: 'hkdf', info: 'tenant-1' })
		const providerB = new CWebCryptoEncryptionProvider('shared-passphrase', { kdf: 'hkdf', info: 'tenant-2' })

		const encA = await providerA.encrypt({ secret: 'info-test' })
		const decA = await providerA.decrypt(encA)
		expect(decA).toEqual({ secret: 'info-test' })

		await expect(providerB.decrypt(encA)).rejects.toThrow(/Decryption failed/)
	})

	it('Pass 9 #9: encryptFields returns input copy unchanged without deriving keys when no fields need encryption', async () => {
		const provider = new CWebCryptoEncryptionProvider('test-passphrase')
		const original = { id: 1, name: 'public' }
		const res = await provider.encrypt(original, { fields: ['ssn'] })
		expect(res).toEqual(original)
	})

	it('Pass 10 #10: rejects non-32-byte binary keys with informative error', async () => {
		const provider16 = new CWebCryptoEncryptionProvider(new Uint8Array(16))
		await expect(provider16.encrypt('test')).rejects.toThrow(
			/Binary key for AES-GCM-256 must be exactly 32 bytes/
		)

		const provider64 = new CWebCryptoEncryptionProvider(new Uint8Array(64))
		await expect(provider64.encrypt('test')).rejects.toThrow(
			/Binary key for AES-GCM-256 must be exactly 32 bytes/
		)
	})

	it('Pass 10 #2: accepts binary Uint8Array as info in HKDF', async () => {
		;(globalThis as any).allowExpectedWarnings()
		const infoA = new Uint8Array([1, 2, 3, 4])
		const infoB = new Uint8Array([5, 6, 7, 8])
		const providerA = new CWebCryptoEncryptionProvider('shared-key', { kdf: 'hkdf', info: infoA })
		const providerB = new CWebCryptoEncryptionProvider('shared-key', { kdf: 'hkdf', info: infoB })

		const encA = await providerA.encrypt({ msg: 'binary-info' })
		expect(await providerA.decrypt(encA)).toEqual({ msg: 'binary-info' })
		await expect(providerB.decrypt(encA)).rejects.toThrow(/Decryption failed/)
	})

	it('Pass 10 #7: resolveRawKey rejects whitespace-only string keys', async () => {
		const whitespaceProvider = new CWebCryptoEncryptionProvider('   \t\n  ')
		await expect(whitespaceProvider.encrypt('test')).rejects.toThrow(/Key provider resolved to empty or undefined key/)
	})

	it('Pass 10 #8: isEncrypted verifies that iv is present as a string', () => {
		const withoutIv = { __encrypted: true, ciphertext: 'abc1234' }
		expect(CWebCryptoEncryptionProvider.isEncrypted(withoutIv)).toBe(false)

		const withIv = { __encrypted: true, ciphertext: 'abc1234', iv: 'iv1234' }
		expect(CWebCryptoEncryptionProvider.isEncrypted(withIv)).toBe(true)
	})

	it('Pass 12 #4: supports ECMAScript explicit resource management via Symbol.dispose', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		await provider.warmupKey()
		expect(provider.getDefaultKey()).toBe(testSecret)

		provider[Symbol.dispose]()
		expect(provider.getDefaultKey()).toBeUndefined()
		await expect(provider.encrypt({ a: 1 })).rejects.toThrow(/No encryption key or keyProvider was supplied/)
	})

	it('Pass 12 #5: setDefaultKey(null) normalizes defaultKey to undefined', () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		expect(provider.getDefaultKey()).toBe(testSecret)

		provider.setDefaultKey(null as any)
		expect(provider.getDefaultKey()).toBeUndefined()
	})

	it('Pass 13 #4: supports ECMAScript explicit resource management via Symbol.asyncDispose', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		await provider.warmupKey()
		expect(provider.getDefaultKey()).toBe(testSecret)

		await provider[Symbol.asyncDispose]()
		expect(provider.getDefaultKey()).toBeUndefined()
		await expect(provider.encrypt({ a: 1 })).rejects.toThrow(/No encryption key or keyProvider was supplied/)
	})

	it('Pass 13 #6: top-level isEncrypted from EncryptionProvider index validates payloads', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const enc = await provider.encrypt({ hello: 'world' })
		expect(isEncrypted(enc)).toBe(true)
		expect(isEncrypted({ not: 'encrypted' })).toBe(false)
		expect(isEncrypted(null)).toBe(false)
	})

	it('Pass 13 #5: isDataEncrypted handles undefined provider safely without throwing', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const enc = await provider.encrypt({ test: 123 })
		expect(isDataEncrypted(undefined, enc)).toBe(true)
		expect(isDataEncrypted(undefined, { test: 123 })).toBe(false)
	})

	it('caps _decryptSaltCache to maximum 100 entries under diverse salts', async () => {
		;(globalThis as any).allowExpectedWarnings()
		const provider = new CWebCryptoEncryptionProvider(testSecret, { kdf: 'hkdf' })
		for (let i = 0; i < 105; i++) {
			const salt = `salt-${i}`
			const enc = await provider.encrypt({ id: i }, { kdfSalt: salt })
			await provider.decrypt(enc)
		}
		const cache = (provider as any)._decryptSaltCache as Map<string, any>
		expect(cache.size).toBe(100)
	})

	it('isolates dynamic function keyProviders in _decryptSaltCache without cross-tenant collisions', async () => {
		const provider = new CWebCryptoEncryptionProvider()
		const keyFnA = async () => 'tenant-secret-AAA-very-long-and-secure-32chars'
		const keyFnB = async () => 'tenant-secret-BBB-very-long-and-secure-32chars'

		const encA = await provider.encrypt('secret-for-tenant-a', { key: keyFnA })
		const encB = await provider.encrypt('secret-for-tenant-b', { key: keyFnB })

		const decA = await provider.decrypt(encA, { key: keyFnA })
		expect(decA).toBe('secret-for-tenant-a')

		const decB = await provider.decrypt(encB, { key: keyFnB })
		expect(decB).toBe('secret-for-tenant-b')

		// Decrypting again hits the cache without adding new entries
		const decA2 = await provider.decrypt(encA, { key: keyFnA })
		expect(decA2).toBe('secret-for-tenant-a')

		const cache = (provider as any)._decryptSaltCache as Map<string, any>
		expect(cache.size).toBe(2)

		await expect(provider.decrypt(encA, { key: keyFnB })).rejects.toThrow()
	})

	it('BUG-069: sanitizes SyntaxError when decrypting invalid JSON plaintext without leaking plaintext snippet', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const subtle = (globalThis as any).crypto.subtle
		const rawKeyBytes = new Uint8Array(32).fill(42)
		const cryptoKey = await subtle.importKey('raw', rawKeyBytes, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])

		// Manually encrypt invalid JSON plaintext that contains sensitive data
		const sensitivePlaintext = 'TOP_SECRET_PASSWORD_DO_NOT_LEAK: { invalid json '
		const iv = (globalThis as any).crypto.getRandomValues(new Uint8Array(12))
		const ctBuf = await subtle.encrypt(
			{ name: 'AES-GCM', iv },
			cryptoKey,
			new TextEncoder().encode(sensitivePlaintext)
		)

		const envelope: IEncryptedPayload = {
			__encrypted: true,
			ciphertext: Buffer.from(ctBuf).toString('base64'),
			iv: Buffer.from(iv).toString('base64'),
			alg: 'AES-GCM'
		}

		try {
			await provider.decryptValue(envelope, { key: cryptoKey })
			expect.unreachable('Should have thrown')
		} catch (err: any) {
			expect(err.message).toBe('[CWebCryptoEncryptionProvider] Decryption failed: Malformed JSON payload.')
			expect(err.message).not.toContain('TOP_SECRET_PASSWORD')
			expect(err.stack || '').not.toContain('TOP_SECRET_PASSWORD')
			if (err.cause) {
				expect(String(err.cause)).not.toContain('TOP_SECRET_PASSWORD')
			}
		}
	})

	describe('Typesafety: kdf, kdfHash, and supported algorithms', () => {
		it('enforces and accepts typed kdf, kdfHash, and allowedAlgorithms configurations', async () => {
			const kdf: TKdfStrategy = 'pbkdf2'
			const kdfHash: TKdfHash = 'SHA-256'
			const allowedAlgorithms: TEncryptionAlgorithm[] = [
				'AES-GCM',
				'AES-CBC-256+HMAC-SHA-256',
				'RSA-OAEP-4096+AES-GCM-256',
				'ECDH-P-256+AES-GCM-256'
			]

			const provider = new CWebCryptoEncryptionProvider(testSecret, {
				kdf,
				kdfHash,
				allowedAlgorithms
			})

			const encrypted = await provider.encrypt('typed-crypto-payload', {
				kdf,
				kdfHash,
				allowedAlgorithms
			})

			expect(encrypted.__encrypted).toBe(true)
			expect(encrypted.alg).toBe('AES-GCM')
			expect(encrypted.kdf?.toLowerCase()).toBe('pbkdf2')

			const decrypted = await provider.decrypt(encrypted, {
				allowedAlgorithms
			})
			expect(decrypted).toBe('typed-crypto-payload')
		})
	})

	describe('BUG-081: kdf: "none" locked to decryption-only with explicit opt-in', () => {
		async function makeLegacyEnvelope(secret: string, data: any, includeKdfField = false): Promise<IEncryptedPayload> {
			const subtle = (globalThis as any).crypto.subtle
			const enc = new TextEncoder()
			const keyHash = await subtle.digest('SHA-256', enc.encode(secret))
			const key = await subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, ['encrypt'])
			const iv = (globalThis as any).crypto.getRandomValues(new Uint8Array(12))
			const ct = await subtle.encrypt({ name: 'AES-GCM', iv }, key, enc.encode(JSON.stringify(data)))
			return {
				__encrypted: true,
				ciphertext: CKeyManager.toBase64(ct),
				iv: CKeyManager.toBase64(iv),
				alg: 'AES-GCM',
				...(includeKdfField ? { kdf: 'none' } : {})
			}
		}

		it('unconditionally rejects encrypt() with kdf: "none" even when allowInsecureKdf: true is passed', async () => {
			;(globalThis as any).allowExpectedWarnings()
			const ctorNone = new CWebCryptoEncryptionProvider(testSecret, { kdf: 'none', allowInsecureKdf: true })
			await expect(ctorNone.encrypt({ a: 1 })).rejects.toThrow(/ERR_INSECURE_KDF/)

			const defaultProvider = new CWebCryptoEncryptionProvider(testSecret)
			await expect(defaultProvider.encrypt({ a: 1 }, { kdf: 'none' as any })).rejects.toThrow(/ERR_INSECURE_KDF/)
			await expect(defaultProvider.encrypt({ a: 1 }, { kdf: 'none' as any, allowInsecureKdf: true })).rejects.toThrow(/ERR_INSECURE_KDF/)

			// Even after warmupKey with allowInsecureKdf: true, encrypt() must remain blocked
			await ctorNone.warmupKey({ allowInsecureKdf: true })
			await expect(ctorNone.encrypt({ a: 1 })).rejects.toThrow(/ERR_INSECURE_KDF/)
		})

		it('rejects decrypt() of unsalted legacy passphrase envelopes unless allowInsecureKdf: true is opted in', async () => {
			const legacyMissingKdf = await makeLegacyEnvelope(testSecret, { mode: 'missing' }, false)
			const legacyExplicitNone = await makeLegacyEnvelope(testSecret, { mode: 'explicit' }, true)

			const defaultProvider = new CWebCryptoEncryptionProvider(testSecret)
			await expect(defaultProvider.decrypt(legacyMissingKdf)).rejects.toThrow(/ERR_INSECURE_KDF/)
			await expect(defaultProvider.decrypt(legacyExplicitNone)).rejects.toThrow(/ERR_INSECURE_KDF/)
			await expect(defaultProvider.decrypt(legacyExplicitNone, { strict: true })).rejects.toThrow(/ERR_INSECURE_KDF/)

			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			try {
				// Per-call opt-in emits warning even on unsalted envelopes (saltOverride undefined)
				expect(await defaultProvider.decrypt(legacyMissingKdf, { allowInsecureKdf: true })).toEqual({ mode: 'missing' })
				expect(warnSpy).toHaveBeenCalledWith(
					expect.stringContaining('[CWebCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF')
				)

				// Calling again WITHOUT allowInsecureKdf must still reject despite cached key
				await expect(defaultProvider.decrypt(legacyExplicitNone)).rejects.toThrow(/ERR_INSECURE_KDF/)

				// Constructor opt-in permits decryption
				const optInProvider = new CWebCryptoEncryptionProvider(testSecret, { allowInsecureKdf: true })
				expect(await optInProvider.decrypt(legacyExplicitNone)).toEqual({ mode: 'explicit' })
			} finally {
				warnSpy.mockRestore()
			}
		})

		it('rejects unrecognized KDF strategies instead of falling back to raw SHA-256', async () => {
			const provider = new CWebCryptoEncryptionProvider(testSecret)
			await expect(provider.encrypt({ x: 1 }, { kdf: 'unknown-kdf' as any })).rejects.toThrow(/Unsupported KDF strategy/)
		})

		it('continues to allow raw 32-byte keys and CryptoKey instances regardless of kdf: "none" or missing kdf', async () => {
			const rawBytes = new Uint8Array(32).fill(7)
			const rawProvider = new CWebCryptoEncryptionProvider(rawBytes, { kdf: 'none' })
			const enc = await rawProvider.encrypt({ direct: true })
			expect(enc.kdf).toBeUndefined()
			expect(await rawProvider.decrypt(enc)).toEqual({ direct: true })

			const cryptoKey = await CKeyManager.generateAESKey(256, 'AES-GCM')
			const ckProvider = new CWebCryptoEncryptionProvider(cryptoKey)
			const ckEnc = await ckProvider.encrypt({ ck: true }, { kdf: 'none' })
			expect(ckEnc.kdf).toBeUndefined()
			expect(await ckProvider.decrypt(ckEnc)).toEqual({ ck: true })
		})
	})
})

