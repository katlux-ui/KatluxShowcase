import { describe, it, expect, vi } from 'vitest'
import * as crypto from 'node:crypto'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import type { IEncryptedPayload } from '#providers/EncryptionProvider/types'

describe('CNodeCryptoEncryptionProvider — Key Formats, Caching, Lifecycle & Security', () => {
	const testSecret = 'node-crypto-server-secret-key-123'

	it('Pass 4 #1: does not double-encrypt an already encrypted field (sync and async field idempotency)', async () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const user = { id: 3, ssn: '999-00-1111' }

		// Sync
		const onceSync = provider.encryptFieldsSync(user, ['ssn'])
		expect(onceSync.ssn.__encrypted).toBe(true)
		const twiceSync = provider.encryptFieldsSync(onceSync, ['ssn'])
		expect(twiceSync.ssn.ciphertext).toBe(onceSync.ssn.ciphertext)
		expect(provider.decryptFieldsSync(twiceSync, ['ssn'])).toEqual(user)

		// Async
		const onceAsync = await provider.encrypt(user, { fields: ['ssn'] })
		expect(onceAsync.ssn.__encrypted).toBe(true)
		const twiceAsync = await provider.encrypt(onceAsync, { fields: ['ssn'] })
		expect(twiceAsync.ssn.ciphertext).toBe(onceAsync.ssn.ciphertext)
		expect(await provider.decrypt(twiceAsync, { fields: ['ssn'] })).toEqual(user)
	})

	it('Pass 4 #4: caches derived key and supports warmupKey() without re-deriving PBKDF2', async () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret, { kdf: 'pbkdf2' })
		expect((provider as any)._cachedKey).toBeUndefined()

		await provider.warmupKey()
		const cachedKey = (provider as any)._cachedKey
		expect(cachedKey).toBeDefined()
		expect(Buffer.isBuffer(cachedKey)).toBe(true)
		expect(cachedKey.length).toBe(32)

		// Subsequent operations reuse the cached key directly and execute instantly
		const start = performance.now()
		const syncEnc = provider.encryptSync({ cached: 1 })
		const elapsed = performance.now() - start
		expect(elapsed).toBeLessThan(20) // 310,000 PBKDF2 iterations take >50ms without cache
		expect((provider as any)._cachedKey).toBe(cachedKey)

		const dec = provider.decryptSync(syncEnc)
		expect(dec).toEqual({ cached: 1 })

		const asyncEnc = await provider.encrypt({ cached: 2 })
		const asyncDec = await provider.decrypt(asyncEnc)
		expect(asyncDec).toEqual({ cached: 2 })
	})

	it('Pass 4 #4: clearKeys() zeroes in-memory Buffer bytes and evicts key cache', async () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		await provider.warmupKey()
		const cachedKey = (provider as any)._cachedKey
		expect(cachedKey).toBeDefined()
		expect(cachedKey.length).toBe(32)

		provider.clearKeys()
		expect((provider as any)._cachedKey).toBeUndefined()
		// Buffer memory was zeroed
		expect(cachedKey.every((b: number) => b === 0)).toBe(true)
	})

	it('Pass 5 #1: decrypting a legacy envelope does not poison _cachedKey or degrade subsequent encrypt() calls', async () => {
		;(globalThis as any).allowExpectedWarnings()
		const iv = crypto.randomBytes(12)
		const key = crypto.createHash('sha256').update(testSecret, 'utf8').digest()
		const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
		const ct = Buffer.concat([cipher.update(JSON.stringify({ secret: 'legacy-node' }), 'utf8'), cipher.final()])
		const tag = cipher.getAuthTag()
		const legacyEnvelope: IEncryptedPayload = {
			__encrypted: true,
			ciphertext: Buffer.concat([ct, tag]).toString('base64'),
			iv: iv.toString('base64'),
			alg: 'AES-GCM'
		}

		const standardProvider = new CNodeCryptoEncryptionProvider(testSecret)
		const decryptedLegacy = standardProvider.decryptSync(legacyEnvelope, { allowInsecureKdf: true })
		expect(decryptedLegacy).toEqual({ secret: 'legacy-node' })

		// Subsequent encryptSync call must still use PBKDF2 with salt, not 'none'
		const newEnc = standardProvider.encryptSync({ secret: 'new-node' })
		expect(newEnc.kdf).toBe('PBKDF2')
		expect(newEnc.salt).toBeDefined()
		expect(newEnc.iter).toBe(600_000)
		expect(standardProvider.decryptSync(newEnc)).toEqual({ secret: 'new-node' })
	})

	it('Pass 5 #5: accepts a 32-byte Uint8Array raw key without stringifying it', async () => {
		const rawKeyBytes = new Uint8Array(32)
		rawKeyBytes.fill(42) // 32 bytes of 0x2A

		const provider = new CNodeCryptoEncryptionProvider(rawKeyBytes as any)
		const data = { rawKeySuccess: true }

		// Sync
		const encSync = provider.encryptSync(data)
		expect(encSync.kdf).toBeUndefined() // Raw 32-byte key skips KDF
		const decSync = provider.decryptSync(encSync)
		expect(decSync).toEqual(data)

		// Async
		const encAsync = await provider.encrypt(data)
		expect(encAsync.kdf).toBeUndefined()
		const decAsync = await provider.decrypt(encAsync)
		expect(decAsync).toEqual(data)
	})

	it('Pass 7 #1: accepts a 32-byte ArrayBuffer as encryption key in sync and async modes', async () => {
		const rawKeyBytes = new Uint8Array(32)
		rawKeyBytes.fill(99)
		const arrayBuf = rawKeyBytes.buffer

		const provider = new CNodeCryptoEncryptionProvider(arrayBuf as any)
		const payload = { arrayBufTest: true }

		const encSync = provider.encryptSync(payload)
		const decSync = provider.decryptSync(encSync)
		expect(decSync).toEqual(payload)

		const encAsync = await provider.encrypt(payload)
		const decAsync = await provider.decrypt(encAsync)
		expect(decAsync).toEqual(payload)
	})

	it('Pass 7 #2: decryptFieldsSync reuses derived key across fields and does not leak memory', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret, { kdf: 'pbkdf2' })
		const record = { a: 'first', b: 'second', c: 'third' }
		const enc = provider.encryptFieldsSync(record, ['a', 'b', 'c'])

		const deriveSpy = vi.spyOn(provider as any, 'deriveKeySync')
		try {
			const dec = provider.decryptFieldsSync(enc, ['a', 'b', 'c'])
			expect(dec).toEqual(record)
			// Key was derived once for the record rather than 3 times
			expect(deriveSpy).toHaveBeenCalledTimes(1)
		} finally {
			deriveSpy.mockRestore()
		}
	})

	it('Pass 8 #1 & #3: rejects non-32-byte Buffer keys (16, 24, 64 bytes) with a clear error', async () => {
		const buf16 = Buffer.alloc(16, 1)
		const buf24 = Buffer.alloc(24, 2)
		const buf64 = Buffer.alloc(64, 3)

		for (const badBuf of [buf16, buf24, buf64]) {
			const provider = new CNodeCryptoEncryptionProvider(badBuf as any)
			expect(() => provider.encryptSync({ test: true })).toThrow(/AES-GCM-256 requires a 32-byte key/)
			await expect(provider.encrypt({ test: true })).rejects.toThrow(/AES-GCM-256 requires a 32-byte key/)
		}
	})

	it('Pass 8 #8: supports Uint8Array and ArrayBuffer as kdfSalt', async () => {
		const saltBytes = new Uint8Array([1, 2, 3, 4, 5, 6, 7, 8, 9, 10, 11, 12, 13, 14, 15, 16])
		const providerWithUint8 = new CNodeCryptoEncryptionProvider('test-passphrase', {
			kdf: 'pbkdf2',
			kdfSalt: saltBytes
		})
		const enc1 = providerWithUint8.encryptSync({ message: 'typed salt' })
		const dec1 = providerWithUint8.decryptSync(enc1)
		expect(dec1).toEqual({ message: 'typed salt' })

		const providerWithArrayBuf = new CNodeCryptoEncryptionProvider('test-passphrase', {
			kdf: 'pbkdf2',
			kdfSalt: saltBytes.buffer
		})
		const enc2 = await providerWithArrayBuf.encrypt({ message: 'arraybuf salt' })
		const dec2 = await providerWithArrayBuf.decrypt(enc2)
		expect(dec2).toEqual({ message: 'arraybuf salt' })
	})

	it('Pass 9 #2: warmupKey() with 32-byte raw Buffer preserves cache for sync and async encrypt()', async () => {
		const rawKey = Buffer.alloc(32, 55)
		const provider = new CNodeCryptoEncryptionProvider(rawKey)
		await provider.warmupKey()

		const encSync = provider.encryptSync({ test: 'cached-raw-sync' })
		const decSync = provider.decryptSync(encSync)
		expect(decSync).toEqual({ test: 'cached-raw-sync' })

		const encAsync = await provider.encrypt({ test: 'cached-raw-async' })
		const decAsync = await provider.decrypt(encAsync)
		expect(decAsync).toEqual({ test: 'cached-raw-async' })
	})

	it('Pass 9 #3: decryptFieldsSync and decryptFieldsAsync safely throw SyntaxError on malformed JSON', async () => {
		// Encrypt non-JSON text directly into an envelope
		const key = Buffer.alloc(32, 1)
		const provider = new CNodeCryptoEncryptionProvider(key)

		// Create a validly encrypted envelope whose decrypted plaintext is not valid JSON
		const iv = Buffer.alloc(12, 0)
		const cipher = (await import('node:crypto')).createCipheriv('aes-256-gcm', key, iv)
		cipher.setAAD(Buffer.from('aad:|field:field'))
		const encrypted = Buffer.concat([cipher.update('not-valid-json{', 'utf8'), cipher.final()])
		const authTag = cipher.getAuthTag()
		const badEnvelope = {
			__encrypted: true,
			ciphertext: Buffer.concat([encrypted, authTag]).toString('base64'),
			iv: iv.toString('base64'),
			alg: 'AES-GCM'
		}

		const dataToDecrypt = { field: badEnvelope }
		expect(() => provider.decryptSync(dataToDecrypt, { fields: ['field'] })).toThrow(SyntaxError)
		await expect(provider.decrypt(dataToDecrypt, { fields: ['field'] })).rejects.toThrow(SyntaxError)
	})

	it('Pass 9 #9: encryptFieldsSync and encryptFieldsAsync return input copy unchanged when no fields need encryption', async () => {
		const provider = new CNodeCryptoEncryptionProvider('test-passphrase')
		const original = { id: 1, name: 'public' }
		const resSync = provider.encryptSync(original, { fields: ['ssn'] })
		expect(resSync).toEqual(original)

		const resAsync = await provider.encrypt(original, { fields: ['ssn'] })
		expect(resAsync).toEqual(original)
	})

	it('Pass 10 #9: warmupKeySync primes key cache synchronously', () => {
		const provider = new CNodeCryptoEncryptionProvider('test-passphrase', { kdf: 'pbkdf2' })
		provider.warmupKeySync()

		const cachedKey = (provider as any)._cachedKey
		expect(cachedKey).toBeDefined()
		expect(cachedKey.length).toBe(32)

		const start = performance.now()
		const enc = provider.encryptSync({ sync: 'fast' })
		const elapsed = performance.now() - start
		// 310,000 PBKDF2 iterations take >50ms; cached execution takes <20ms
		expect(elapsed).toBeLessThan(30)
		expect((provider as any)._cachedKey).toBe(cachedKey)
		expect(provider.decryptSync(enc)).toEqual({ sync: 'fast' })
	})

	it('Pass 10 #2: HKDF supports binary Uint8Array info context', () => {
		;(globalThis as any).allowExpectedWarnings()
		const infoBufA = new Uint8Array([10, 20, 30])
		const infoBufB = new Uint8Array([40, 50, 60])
		const providerA = new CNodeCryptoEncryptionProvider('shared-key', { kdf: 'hkdf', info: infoBufA })
		const providerB = new CNodeCryptoEncryptionProvider('shared-key', { kdf: 'hkdf', info: infoBufB })

		const enc = providerA.encryptSync({ test: 'binary-info' })
		expect(providerA.decryptSync(enc)).toEqual({ test: 'binary-info' })
		expect(() => providerB.decryptSync(enc)).toThrow()
	})

	it('Pass 11 #5: rejects whitespace-only string keys and 0-byte buffers in sync and async methods', async () => {
		const whitespaceProvider = new CNodeCryptoEncryptionProvider('   ')
		expect(() => whitespaceProvider.encryptSync({ test: 1 })).toThrow(/Key provider resolved to empty or undefined key/)
		await expect(whitespaceProvider.encrypt({ test: 1 })).rejects.toThrow(/Key provider resolved to empty or undefined key/)

		const emptyBufferProvider = new CNodeCryptoEncryptionProvider(Buffer.alloc(0) as any)
		expect(() => emptyBufferProvider.encryptSync({ test: 1 })).toThrow(/Key provider resolved to empty or undefined key/)
		await expect(emptyBufferProvider.encrypt({ test: 1 })).rejects.toThrow(/Key provider resolved to empty or undefined key/)
	})

	it('Pass 13 #4: supports Symbol.asyncDispose and Symbol.dispose on CNodeCryptoEncryptionProvider', async () => {
		const provider = new CNodeCryptoEncryptionProvider('test-passphrase')
		await provider.warmupKey()
		expect(provider.getDefaultKey()).toBe('test-passphrase')

		await provider[Symbol.asyncDispose]()
		expect(provider.getDefaultKey()).toBeUndefined()
		expect(() => provider.encryptSync({ a: 1 })).toThrow(/No encryption key or keyProvider was supplied/)
	})

	it('Pass 13 #7: emits warning when decrypting legacy envelope with no KDF in deriveKeySync and deriveKeyAsync', async () => {
		const iv = crypto.randomBytes(12)
		const key = crypto.createHash('sha256').update('legacy-pass', 'utf8').digest()
		const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
		const ct = Buffer.concat([cipher.update(JSON.stringify({ legacy: true }), 'utf8'), cipher.final()])
		const tag = cipher.getAuthTag()
		const legacyEnvelope: IEncryptedPayload = {
			__encrypted: true,
			ciphertext: Buffer.concat([ct, tag]).toString('base64'),
			iv: iv.toString('base64'),
			alg: 'AES-GCM',
			kdf: 'none'
		}

		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		try {
			const providerSync = new CNodeCryptoEncryptionProvider('legacy-pass', { allowInsecureKdf: true })
			expect(providerSync.decryptSync(legacyEnvelope)).toEqual({ legacy: true })
			expect(warnSpy).toHaveBeenCalledWith(
				expect.stringContaining('[CNodeCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF')
			)
			warnSpy.mockClear()

			const providerAsync = new CNodeCryptoEncryptionProvider('legacy-pass', { allowInsecureKdf: true })
			expect(await providerAsync.decrypt(legacyEnvelope)).toEqual({ legacy: true })
			expect(warnSpy).toHaveBeenCalledWith(
				expect.stringContaining('[CNodeCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF')
			)
		} finally {
			warnSpy.mockRestore()
		}
	})

	it('Pass 14: strictly respects fields whitelist in sync and async, leaving unlisted fields in plaintext', async () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const userRecord = {
			id: 88,
			_id: 'mongo-id-88',
			uuid: 'abc-uuid-88',
			accountKey: 'ACC-88',
			name: 'Barry',
			surname: 'Allen',
			speed: 1000
		}

		// 1. Sync
		const encSync = provider.encryptSync(userRecord, {
			fields: ['name', 'surname']
		})
		expect(encSync.id).toBe(88)
		expect(encSync._id).toBe('mongo-id-88')
		expect(encSync.uuid).toBe('abc-uuid-88')
		expect(encSync.accountKey).toBe('ACC-88')
		expect(encSync.speed).toBe(1000)
		expect(encSync.name.__encrypted).toBe(true)
		expect(encSync.surname.__encrypted).toBe(true)

		const decSync = provider.decryptSync(encSync, {
			fields: ['name', 'surname']
		})
		expect(decSync.id).toBe(88)
		expect(decSync.name).toBe('Barry')
		expect(decSync.surname).toBe('Allen')
		expect(decSync.speed).toBe(1000)

		// 2. Async
		const encAsync = await provider.encrypt(userRecord, {
			fields: ['name', 'surname']
		})
		expect(encAsync.id).toBe(88)
		expect(encAsync._id).toBe('mongo-id-88')
		expect(encAsync.uuid).toBe('abc-uuid-88')
		expect(encAsync.accountKey).toBe('ACC-88')
		expect(encAsync.speed).toBe(1000)
		expect(encAsync.name.__encrypted).toBe(true)
		expect(encAsync.surname.__encrypted).toBe(true)

		const decAsync = await provider.decrypt(encAsync, {
			fields: ['name', 'surname']
		})
		expect(decAsync.id).toBe(88)
		expect(decAsync.name).toBe('Barry')
		expect(decAsync.surname).toBe('Allen')
		expect(decAsync.speed).toBe(1000)
	})

	it('Security: prevents prototype pollution in encryptSync and decryptSync', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const payload = {
			id: 1,
			__proto__: { pollutedSync: true } as any,
			secret: 'hidden'
		}
		const encrypted = provider.encryptSync(payload, { fields: ['secret'] })
		expect((Object.prototype as any).pollutedSync).toBeUndefined()

		const decrypted = provider.decryptSync(encrypted, { fields: ['secret'] })
		expect(decrypted.secret).toBe('hidden')
		expect((Object.prototype as any).pollutedSync).toBeUndefined()
	})

	it('Security: prevents prototype pollution in async encrypt and decrypt', async () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const payload = {
			id: 1,
			__proto__: { pollutedAsync: true } as any,
			secret: 'hidden'
		}
		const encrypted = await provider.encrypt(payload, { fields: ['secret'] })
		expect((Object.prototype as any).pollutedAsync).toBeUndefined()

		const decrypted = await provider.decrypt(encrypted, { fields: ['secret'] })
		expect(decrypted.secret).toBe('hidden')
		expect((Object.prototype as any).pollutedAsync).toBeUndefined()
	})

	it('Security: rejects truncated authentication tags (12, 8, 4 bytes) to prevent forgery', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const payload = { account: 'ACC-12345', amount: 1000000 }
		const encrypted = provider.encryptSync(payload)

		// Create envelope with external tag field
		const fullCiphertext = Buffer.from(encrypted.ciphertext, 'base64')
		const actualCiphertext = fullCiphertext.subarray(0, fullCiphertext.length - 16)
		const actualTag = fullCiphertext.subarray(fullCiphertext.length - 16)

		// 1. Valid 16-byte tag passes
		const validPayload: IEncryptedPayload = {
			...encrypted,
			ciphertext: actualCiphertext.toString('base64'),
			tag: actualTag.toString('base64')
		}
		expect(provider.decryptSync(validPayload)).toEqual(payload)

		// 2. Truncated tags (4, 8, 12 bytes) must all be rejected
		for (const len of [4, 8, 12, 15]) {
			const truncatedTag = actualTag.subarray(0, len)
			const forgedPayload: IEncryptedPayload = {
				...encrypted,
				ciphertext: actualCiphertext.toString('base64'),
				tag: truncatedTag.toString('base64')
			}
			expect(() => provider.decryptSync(forgedPayload)).toThrow(/Authentication tag must be exactly 16 bytes/)
		}
	})
})

