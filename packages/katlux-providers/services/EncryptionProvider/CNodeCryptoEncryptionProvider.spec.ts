import { describe, it, expect } from 'vitest'
import * as crypto from 'node:crypto'
import { CNodeCryptoEncryptionProvider } from './CNodeCryptoEncryptionProvider'
import { CWebCryptoEncryptionProvider } from './CWebCryptoEncryptionProvider'
import type { IEncryptedPayload } from './types'

describe('CNodeCryptoEncryptionProvider', () => {
	const testSecret = 'node-crypto-server-secret-key-123'

	it('encrypts and decrypts synchronously using encryptSync / decryptSync', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const data = { action: 'audit-log', recordId: 4402, status: 'approved' }

		const encrypted = provider.encryptSync(data)
		expect(encrypted.__encrypted).toBe(true)
		expect(encrypted.alg).toBe('AES-GCM')
		expect(typeof encrypted.ciphertext).toBe('string')
		expect(typeof encrypted.iv).toBe('string')

		const decrypted = provider.decryptSync(encrypted)
		expect(decrypted).toEqual(data)
	})

	it('encrypts and decrypts asynchronously using standard contract methods', async () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const message = 'Async contract call to node crypto'

		const encrypted = await provider.encrypt(message)
		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toBe(message)
	})

	it('supports PBKDF2 with random salt via pbkdf2Sync', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret, {
			kdf: 'pbkdf2',
			kdfIterations: 5_000
		})

		const data = { balance: 9500 }
		const enc = provider.encryptSync(data)
		expect(enc.kdf).toBe('PBKDF2')
		expect(typeof enc.salt).toBe('string')

		const dec = provider.decryptSync(enc)
		expect(dec).toEqual(data)
	})

	it('supports HKDF with random salt via hkdfSync', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret, {
			kdf: 'hkdf'
		})

		const data = { token: 'node-hkdf-token' }
		const enc = provider.encryptSync(data)
		expect(enc.kdf).toBe('HKDF')
		expect(typeof enc.salt).toBe('string')

		const dec = provider.decryptSync(enc)
		expect(dec).toEqual(data)
	})

	it('supports field-level synchronous encryption', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const user = {
			id: 101,
			username: 'server_agent',
			apiKey: 'live_sk_secret_998877'
		}

		const enc = provider.encryptSync(user, { fields: ['apiKey'] })
		expect(enc.id).toBe(101)
		expect(enc.username).toBe('server_agent')
		expect(enc.apiKey.__encrypted).toBe(true)

		const dec = provider.decryptSync(enc, { fields: ['apiKey'] })
		expect(dec).toEqual(user)
	})

	it('detects tampering and throws on corrupted ciphertext', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const encrypted = provider.encryptSync('unaltered')

		const corruptEnvelope: IEncryptedPayload = {
			...encrypted,
			ciphertext: encrypted.ciphertext.substring(0, encrypted.ciphertext.length - 4) + 'AAAA'
		}

		expect(() => provider.decryptSync(corruptEnvelope)).toThrow(/Decryption failed/)
	})

	// ── Cross-Provider Interoperability ──────────────────────────────────────

	it('INTEROP: data encrypted by CNodeCrypto decrypts in CWebCrypto (AES-GCM)', async () => {
		const nodeProvider = new CNodeCryptoEncryptionProvider(testSecret)
		const webProvider = new CWebCryptoEncryptionProvider(testSecret)

		const sharedData = {
			accountNumber: 'ACC-998811',
			client: 'Katlux Multiplatform Corp',
			active: true
		}

		// Encrypt in Node (synchronous)
		const nodeEncrypted = nodeProvider.encryptSync(sharedData)

		// Decrypt in WebCrypto (asynchronous)
		const webDecrypted = await webProvider.decrypt(nodeEncrypted)
		expect(webDecrypted).toEqual(sharedData)
	})

	it('INTEROP: data encrypted by CWebCrypto decrypts in CNodeCrypto (AES-GCM)', async () => {
		const nodeProvider = new CNodeCryptoEncryptionProvider(testSecret)
		const webProvider = new CWebCryptoEncryptionProvider(testSecret)

		const clientData = {
			submittedBy: 'browser-user-42',
			timestamp: 1720000000,
			secretPayload: 'Sensitive financial transaction'
		}

		// Encrypt in WebCrypto
		const webEncrypted = await webProvider.encrypt(clientData)

		// Decrypt in Node
		const nodeDecrypted = nodeProvider.decryptSync(webEncrypted)
		expect(nodeDecrypted).toEqual(clientData)
	})

	it('INTEROP: PBKDF2 data encrypted by CNodeCrypto decrypts in CWebCrypto', async () => {
		const nodeProvider = new CNodeCryptoEncryptionProvider('shared-passphrase', {
			kdf: 'pbkdf2',
			kdfIterations: 10_000
		})
		const webProvider = new CWebCryptoEncryptionProvider('shared-passphrase')

		const data = { crossPlatform: 'PBKDF2 verified' }
		const enc = nodeProvider.encryptSync(data)
		const dec = await webProvider.decrypt(enc)
		expect(dec).toEqual(data)
	})

	it('INTEROP: PBKDF2 data encrypted by CWebCrypto decrypts in CNodeCrypto', async () => {
		const webProvider = new CWebCryptoEncryptionProvider('shared-passphrase', {
			kdf: 'pbkdf2',
			kdfIterations: 10_000
		})
		const nodeProvider = new CNodeCryptoEncryptionProvider('shared-passphrase')

		const data = { crossPlatform: 'WebCrypto PBKDF2 to Node' }
		const enc = await webProvider.encrypt(data)
		const dec = nodeProvider.decryptSync(enc)
		expect(dec).toEqual(data)
	})

	it('decrypts field-level envelope that includes separate tag property in decryptFieldsSync', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const iv = crypto.randomBytes(12)
		const { key } = (provider as any).deriveKeySync(testSecret, 'none')
		const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
		const plaintext = JSON.stringify('secret-field-value')
		const ciphertext = Buffer.concat([cipher.update(plaintext, 'utf8'), cipher.final()])
		const tag = cipher.getAuthTag()

		const record = {
			id: 42,
			secretField: {
				__encrypted: true,
				ciphertext: ciphertext.toString('base64'),
				iv: iv.toString('base64'),
				tag: tag.toString('base64'),
				alg: 'AES-GCM'
			}
		}

		const decrypted = provider.decryptSync(record, { fields: ['secretField'] })
		expect(decrypted.id).toBe(42)
		expect(decrypted.secretField).toBe('secret-field-value')
	})

	it('supports async keyProvider functions with field-level async encrypt/decrypt', async () => {
		const asyncKeyProvider = async () => 'async-retrieved-key-secret-123'
		const provider = new CNodeCryptoEncryptionProvider(asyncKeyProvider)

		const record = {
			userId: 101,
			secretPin: '9988'
		}

		const encrypted = await provider.encrypt(record, { fields: ['secretPin'] })
		expect(encrypted.userId).toBe(101)
		expect(encrypted.secretPin.__encrypted).toBe(true)

		const decrypted = await provider.decrypt(encrypted, { fields: ['secretPin'] })
		expect(decrypted).toEqual(record)
	})

	it('supports async field-level encryption on multiple fields', async () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const account = {
			name: 'Bob',
			ssn: '000-11-2222',
			creditScore: 780
		}

		const encrypted = await provider.encrypt(account, { fields: ['ssn', 'creditScore'] })
		expect(encrypted.name).toBe('Bob')
		expect(encrypted.ssn.__encrypted).toBe(true)
		expect(encrypted.creditScore.__encrypted).toBe(true)

		const decrypted = await provider.decrypt(encrypted, { fields: ['ssn', 'creditScore'] })
		expect(decrypted).toEqual(account)
	})

	it('Fix #1: derives key asynchronously with HKDF without blocking event loop', async () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret, {
			kdf: 'hkdf'
		})
		const data = { asyncHkdf: true, timestamp: Date.now() }
		const enc = await provider.encrypt(data)
		expect(enc.kdf).toBe('HKDF')
		expect(typeof enc.salt).toBe('string')

		const dec = await provider.decrypt(enc)
		expect(dec).toEqual(data)
	})

	it('Fix #2: rejects CryptoKey and arbitrary objects in resolveRawKeySync and resolveRawKeyAsync', async () => {
		const mockCryptoKey = { type: 'secret', algorithm: { name: 'AES-GCM' } } as any
		const providerSync = new CNodeCryptoEncryptionProvider(mockCryptoKey)

		expect(() => providerSync.encryptSync('data')).toThrow(
			/CryptoKey objects cannot be used with the synchronous Node\.js provider/
		)

		await expect(providerSync.encrypt('data')).rejects.toThrow(
			/CryptoKey objects cannot be used with the Node\.js provider/
		)

		const providerArbitrary = new CNodeCryptoEncryptionProvider({ foo: 'bar' } as any)
		expect(() => providerArbitrary.encryptSync('data')).toThrow(
			/CryptoKey objects cannot be used with the synchronous Node\.js provider/
		)
	})

	it('Fix #7: rethrows SyntaxError unwrapped when decrypted plaintext is invalid JSON', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const iv = crypto.randomBytes(12)
		const { key } = (provider as any).deriveKeySync(testSecret, 'none')
		const cipher = crypto.createCipheriv('aes-256-gcm', key, iv)
		const malformedJson = '{ not-valid-json: '
		const ciphertext = Buffer.concat([cipher.update(malformedJson, 'utf8'), cipher.final()])
		const tag = cipher.getAuthTag()
		const combined = Buffer.concat([ciphertext, tag])

		const badEnvelope: IEncryptedPayload = {
			__encrypted: true,
			ciphertext: combined.toString('base64'),
			iv: iv.toString('base64'),
			alg: 'AES-GCM'
		}

		expect(() => provider.decryptSync(badEnvelope)).toThrow(SyntaxError)
	})

	it('Pass 3 #2: preserves custom kdfIterations in sync field-level encryption and decrypts accurately', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret, {
			kdf: 'pbkdf2',
			kdfIterations: 45_000
		})

		const data = { id: 2, ssn: '123-45-6789' }
		const enc = provider.encryptSync(data, { fields: ['ssn'], kdfIterations: 45_000 })
		expect(enc.ssn.iter).toBe(45_000)

		const receiver = new CNodeCryptoEncryptionProvider(testSecret)
		const dec = receiver.decryptSync(enc, { fields: ['ssn'] })
		expect(dec).toEqual(data)
	})

	it('Pass 3 #5: does not corrupt prototype properties like toString during field encryption', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const data = { id: 2, name: 'Bob' }
		const enc = provider.encryptSync(data, { fields: ['name', 'toString'] })
		expect(typeof enc.toString).toBe('function')
		expect(enc.name.__encrypted).toBe(true)

		const dec = provider.decryptSync(enc, { fields: ['name', 'toString'] })
		expect(dec.name).toBe('Bob')
		expect(typeof dec.toString).toBe('function')
	})

	it('Pass 3 #8 & #9: supports clearKeys() lifecycle and polymorphic isEncrypted()', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const enc = provider.encryptSync({ test: true })
		expect(provider.isEncrypted(enc)).toBe(true)
		expect(provider.isEncrypted({ plain: true })).toBe(false)

		provider.clearKeys()
		expect(provider.getDefaultKey()).toBeUndefined()
		expect(() => provider.encryptSync({ test: true })).toThrow(/No encryption key or keyProvider was supplied/)
	})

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
		const legacyProvider = new CNodeCryptoEncryptionProvider(testSecret, { kdf: 'none' })
		const legacyEnvelope = legacyProvider.encryptSync({ secret: 'legacy-node' })
		expect(legacyEnvelope.kdf).toBeUndefined()
		expect(legacyEnvelope.salt).toBeUndefined()

		const standardProvider = new CNodeCryptoEncryptionProvider(testSecret)
		const decryptedLegacy = standardProvider.decryptSync(legacyEnvelope)
		expect(decryptedLegacy).toEqual({ secret: 'legacy-node' })

		// Subsequent encryptSync call must still use PBKDF2 with salt, not 'none'
		const newEnc = standardProvider.encryptSync({ secret: 'new-node' })
		expect(newEnc.kdf).toBe('PBKDF2')
		expect(newEnc.salt).toBeDefined()
		expect(newEnc.iter).toBe(310_000)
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
		const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
		try {
			const providerSync = new CNodeCryptoEncryptionProvider('legacy-pass', { kdf: 'none' })
			providerSync.encryptSync({ legacy: true }, { kdf: 'none' })
			expect(warnSpy).toHaveBeenCalledWith(
				expect.stringContaining('[CNodeCryptoEncryptionProvider] WARNING: Decrypting a legacy envelope with no KDF')
			)
			warnSpy.mockClear()

			const providerAsync = new CNodeCryptoEncryptionProvider('legacy-pass', { kdf: 'none' })
			await providerAsync.encrypt({ legacy: true }, { kdf: 'none' })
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



