import { describe, it, expect, vi } from 'vitest'
import { CWebCryptoEncryptionProvider } from './CWebCryptoEncryptionProvider'
import { CKeyManager } from './CKeyManager'
import { isEncrypted } from './index'
import { isDataEncrypted } from '../DataProvider/AAPIDataProvider'
import type { IEncryptedPayload, TKdfStrategy, TKdfHash, TEncryptionAlgorithm } from './types'

describe('CWebCryptoEncryptionProvider', () => {
	const testSecret = 'super-secret-master-key-32-chars!'

	it('encrypts and decrypts a simple string', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const plaintext = 'Hello, Katlux Security!'

		const encrypted = await provider.encrypt(plaintext)
		expect(encrypted.__encrypted).toBe(true)
		expect(encrypted.alg).toBe('AES-GCM')
		expect(typeof encrypted.ciphertext).toBe('string')
		expect(typeof encrypted.iv).toBe('string')

		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toBe(plaintext)
	})

	it('encrypts and decrypts complex nested objects and arrays', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const data = {
			companyId: 104,
			companyName: 'Acme Global Corp',
			active: true,
			metadata: {
				balance: 145000.50,
				currency: 'USD',
				tags: ['enterprise', 'vip', 'priority']
			},
			partners: [
				{ id: 1, name: 'Partner A' },
				{ id: 2, name: 'Partner B' }
			]
		}

		const encrypted = await provider.encrypt(data)
		expect(encrypted.__encrypted).toBe(true)

		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toEqual(data)
	})

	it('handles UTF-8 characters, emojis, and multiline text', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const specialText = '🔒 Secure Ledger — Çağatay & Co. 🚀 日本語, Türkçe, 100% Guaranteed!'

		const encrypted = await provider.encrypt(specialText)
		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toBe(specialText)
	})

	it('supports dynamic asynchronous keyProvider functions', async () => {
		let keyCallCount = 0
		const asyncKeyProvider = async () => {
			keyCallCount++
			return 'async-derived-secret-key-123456'
		}

		const provider = new CWebCryptoEncryptionProvider(asyncKeyProvider)
		const payload = { secretInfo: 'confidential' }

		const encrypted = await provider.encrypt(payload)
		expect(keyCallCount).toBeGreaterThanOrEqual(1)

		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toEqual(payload)
	})

	it('detects tampering and throws on corrupted ciphertext', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const encrypted = await provider.encrypt('unaltered-payload')

		// Corrupt the ciphertext base64 string
		const corruptEnvelope: IEncryptedPayload = {
			...encrypted,
			ciphertext: encrypted.ciphertext.substring(0, encrypted.ciphertext.length - 4) + 'AAAA'
		}

		await expect(provider.decrypt(corruptEnvelope)).rejects.toThrow(/Decryption failed/)
	})

	it('detects tampering and throws on corrupted IV', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const encrypted = await provider.encrypt('unaltered-payload')

		const corruptEnvelope: IEncryptedPayload = {
			...encrypted,
			iv: 'AAAAAAAAAAAAAAAA' // Invalid/mismatched IV
		}

		await expect(provider.decrypt(corruptEnvelope)).rejects.toThrow(/Decryption failed/)
	})

	it('fails when decrypting with a wrong key', async () => {
		const encryptor = new CWebCryptoEncryptionProvider('correct-key-11111')
		const decryptor = new CWebCryptoEncryptionProvider('wrong-key-99999')

		const encrypted = await encryptor.encrypt({ account: '1234-5678' })
		await expect(decryptor.decrypt(encrypted)).rejects.toThrow(/Decryption failed/)
	})

	it('throws an error if no key is provided', async () => {
		const provider = new CWebCryptoEncryptionProvider()
		await expect(provider.encrypt('test')).rejects.toThrow(/No encryption key/)
	})

	it('does not double-encrypt an already encrypted payload (idempotency)', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const data = { token: 'secret' }

		const firstPass = await provider.encrypt(data)
		const secondPass = await provider.encrypt(firstPass)

		expect(secondPass).toEqual(firstPass)
		const decrypted = await provider.decrypt(secondPass)
		expect(decrypted).toEqual(data)
	})

	it('supports field-level encryption for designated fields on an object', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const userRecord = {
			id: 42,
			username: 'johndoe',
			ssn: '123-45-6789',
			creditCard: '4111-2222-3333-4444'
		}

		const encrypted = await provider.encrypt(userRecord, { fields: ['ssn', 'creditCard'] })

		// Non-sensitive fields remain plaintext
		expect(encrypted.id).toBe(42)
		expect(encrypted.username).toBe('johndoe')

		// Sensitive fields are encrypted envelopes
		expect(encrypted.ssn.__encrypted).toBe(true)
		expect(encrypted.creditCard.__encrypted).toBe(true)

		// Decrypt field-level
		const decrypted = await provider.decrypt(encrypted, { fields: ['ssn', 'creditCard'] })
		expect(decrypted).toEqual(userRecord)
	})

	it('supports field-level encryption on an array of objects', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const rows = [
			{ id: 1, name: 'Alice', salary: 90000 },
			{ id: 2, name: 'Bob', salary: 85000 }
		]

		const encrypted = await provider.encrypt(rows, { fields: ['salary'] })
		expect(encrypted[0].id).toBe(1)
		expect(encrypted[0].salary.__encrypted).toBe(true)
		expect(encrypted[1].id).toBe(2)
		expect(encrypted[1].salary.__encrypted).toBe(true)

		const decrypted = await provider.decrypt(encrypted, { fields: ['salary'] })
		expect(decrypted).toEqual(rows)
	})

	it('returns plaintext unchanged if decrypt is called on non-encrypted payload', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const plain = { hello: 'world' }
		const result = await provider.decrypt(plain)
		expect(result).toEqual(plain)
	})

	it('encrypts and decrypts primitive falsy values: number 0, boolean false, and empty string', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)

		// 1. Number 0
		const encZero = await provider.encrypt(0)
		expect(encZero.__encrypted).toBe(true)
		expect(await provider.decrypt(encZero)).toBe(0)

		// 2. Boolean false
		const encFalse = await provider.encrypt(false)
		expect(encFalse.__encrypted).toBe(true)
		expect(await provider.decrypt(encFalse)).toBe(false)

		// 3. Empty string
		const encEmpty = await provider.encrypt('')
		expect(encEmpty.__encrypted).toBe(true)
		expect(await provider.decrypt(encEmpty)).toBe('')
	})

	it('returns null and undefined unchanged without throwing', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		expect(await provider.encrypt(null)).toBeNull()
		expect(await provider.encrypt(undefined)).toBeUndefined()
		expect(await provider.decrypt(null)).toBeNull()
		expect(await provider.decrypt(undefined)).toBeUndefined()
	})

	it('supports pre-generated native CryptoKey instances as keyProvider', async () => {
		const nativeKey = await globalThis.crypto.subtle.generateKey(
			{ name: 'AES-GCM', length: 256 },
			true,
			['encrypt', 'decrypt']
		)

		const provider = new CWebCryptoEncryptionProvider(nativeKey)
		const data = { token: 'native-cryptokey-data' }

		const encrypted = await provider.encrypt(data)
		expect(encrypted.__encrypted).toBe(true)

		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toEqual(data)
	})

	it('gracefully handles malformed base64 strings with a descriptive error', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const malformedEnvelope = {
			__encrypted: true as const,
			ciphertext: '!!!not-valid-base64@@@',
			iv: 'not-valid-iv###',
			alg: 'AES-GCM',
			kdf: 'PBKDF2',
			salt: CKeyManager.toBase64(new Uint8Array(16)),
			iter: 1000
		}

		await expect(provider.decrypt(malformedEnvelope)).rejects.toThrow(/Decryption failed/)
	})

	it('safely skips missing or null fields during field-level encryption', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const record = {
			id: 1,
			name: 'Alice',
			ssn: null, // field exists but is null
			// 'creditCard' field is completely missing
		}

		const encrypted = await provider.encrypt(record, { fields: ['ssn', 'creditCard'] })
		expect(encrypted.id).toBe(1)
		expect(encrypted.name).toBe('Alice')
		expect(encrypted.ssn).toBeNull()
		expect(encrypted.creditCard).toBeUndefined()

		const decrypted = await provider.decrypt(encrypted, { fields: ['ssn', 'creditCard'] })
		expect(decrypted).toEqual(record)
	})

	it('handles large datasets (1,000 complex items) under performance stress', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const largeDataset = Array.from({ length: 1000 }, (_, i) => ({
			id: i + 1,
			uuid: `550e8400-e29b-41d4-a716-44665544000${i}`,
			account: `ACC-${100000 + i}`,
			balance: (i * 137.45) % 50000,
			description: `Transaction record ${i} with random text ${Math.random()}`,
			tags: ['ledger', 'financial', 'audit', `batch-${i % 10}`]
		}))

		const startEnc = Date.now()
		const encrypted = await provider.encrypt(largeDataset)
		expect(encrypted.__encrypted).toBe(true)
		expect(Date.now() - startEnc).toBeLessThan(3000)

		const startDec = Date.now()
		const decrypted = await provider.decrypt(encrypted)
		expect(Date.now() - startDec).toBeLessThan(3000)
		expect(decrypted).toHaveLength(1000)
		expect(decrypted[500].account).toBe('ACC-100500')
	})

	it('executes concurrent encryption and decryption operations safely without race conditions', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const concurrentTasks = Array.from({ length: 30 }, async (_, i) => {
			const data = { threadId: i, timestamp: Date.now() + i, payload: `msg-${i}` }
			const encrypted = await provider.encrypt(data)
			const decrypted = await provider.decrypt(encrypted)
			return { original: data, decrypted }
		})

		const results = await Promise.all(concurrentTasks)
		expect(results).toHaveLength(30)
		results.forEach(({ original, decrypted }) => {
			expect(decrypted).toEqual(original)
		})
	}, 15000)

	it('inherits key management methods from AEncryptionProvider', () => {
		const provider = new CWebCryptoEncryptionProvider('initial-key')
		expect(provider.getDefaultKey()).toBe('initial-key')

		provider.setDefaultKey('updated-key')
		expect(provider.getDefaultKey()).toBe('updated-key')
	})

	it('supports PBKDF2 key derivation with random salt in envelope', async () => {
		const provider1 = new CWebCryptoEncryptionProvider('user-weak-passphrase', {
			kdf: 'pbkdf2',
			kdfIterations: 10_000 // speed up test
		})
		const provider2 = new CWebCryptoEncryptionProvider('user-weak-passphrase', {
			kdf: 'pbkdf2',
			kdfIterations: 10_000 // speed up test
		})

		const plain = { secret: 'pbkdf2-protected-payload' }
		const enc1 = await provider1.encrypt(plain)
		const enc2 = await provider2.encrypt(plain)

		expect(enc1.kdf).toBe('PBKDF2')
		expect(enc2.kdf).toBe('PBKDF2')
		expect(typeof enc1.salt).toBe('string')
		expect(typeof enc2.salt).toBe('string')
		// Random salt per instance means salts differ
		expect(enc1.salt).not.toBe(enc2.salt)

		// Decrypt both using provider1 (including envelope from provider2 with foreign salt)
		const dec1 = await provider1.decrypt(enc1)
		const dec2 = await provider1.decrypt(enc2)
		expect(dec1).toEqual(plain)
		expect(dec2).toEqual(plain)
	})

	it('supports HKDF key derivation with random salt in envelope', async () => {
		const provider = new CWebCryptoEncryptionProvider('user-master-passphrase', {
			kdf: 'hkdf'
		})

		const plain = { message: 'hkdf-encrypted-data' }
		const encrypted = await provider.encrypt(plain)

		expect(encrypted.kdf).toBe('HKDF')
		expect(typeof encrypted.salt).toBe('string')

		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toEqual(plain)
	})

	it('primes key cache using warmupKey()', async () => {
		const provider = new CWebCryptoEncryptionProvider('cached-secret-key')
		await provider.warmupKey()

		const start = performance.now()
		const encrypted = await provider.encrypt({ warmed: true })
		const elapsed = performance.now() - start
		expect(elapsed).toBeLessThan(50)

		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toEqual({ warmed: true })
	})

	it('preserves 100% backward compatibility with legacy envelopes lacking salt and kdf when allowInsecureKdf: true is set', async () => {
		const subtle = (globalThis as any).crypto.subtle
		const enc = new TextEncoder()
		const keyHash = await subtle.digest('SHA-256', enc.encode(testSecret))
		const cryptoKey = await subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, ['encrypt'])
		const iv = (globalThis as any).crypto.getRandomValues(new Uint8Array(12))
		const payload = { legacy: true, version: 1 }
		const ciphertextBuffer = await subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, enc.encode(JSON.stringify(payload)))
		const legacyEnvelope: IEncryptedPayload = {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ciphertextBuffer),
			iv: CKeyManager.toBase64(iv),
			alg: 'AES-GCM'
		}

		// Default PBKDF2 provider rejects without allowInsecureKdf: true
		const defaultProvider = new CWebCryptoEncryptionProvider(testSecret)
		await expect(defaultProvider.decrypt(legacyEnvelope)).rejects.toThrow(/ERR_INSECURE_KDF/)

		// Decrypt succeeds with explicit allowInsecureKdf: true
		const decrypted = await defaultProvider.decrypt(legacyEnvelope, { allowInsecureKdf: true })
		expect(decrypted).toEqual(payload)
	})

	it('Fix #5: encrypt with { kdf: "pbkdf2" } hits pre-warmed cache without re-deriving', async () => {
		const provider = new CWebCryptoEncryptionProvider('cached-test-key')
		await provider.warmupKey()

		const deriveSpy = vi.spyOn(CKeyManager, 'deriveKey')
		try {
			await provider.encrypt({ test: 1 }, { kdf: 'pbkdf2' })
			expect(deriveSpy).not.toHaveBeenCalled()
		} finally {
			deriveSpy.mockRestore()
		}
	})

	it('Fix #7: rethrows SyntaxError unwrapped when decrypted ciphertext does not contain valid JSON', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const subtle = (globalThis as any).crypto.subtle
		const enc = new TextEncoder()
		const keyHash = await subtle.digest('SHA-256', enc.encode(testSecret))
		const cryptoKey = await subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, ['encrypt'])
		const iv = (globalThis as any).crypto.getRandomValues(new Uint8Array(12))
		const malformedJson = '{ invalid: json'
		const ciphertextBuffer = await subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, enc.encode(malformedJson))

		const envelope: IEncryptedPayload = {
			__encrypted: true,
			ciphertext: Buffer.from(ciphertextBuffer).toString('base64'),
			iv: Buffer.from(iv).toString('base64'),
			alg: 'AES-GCM',
			kdf: 'none'
		}

		await expect(provider.decrypt(envelope, { allowInsecureKdf: true })).rejects.toThrow(SyntaxError)
	})

	it('Fix #A: inherits and executes resolveRawKey from AEncryptionProvider correctly', async () => {
		const provider = new CWebCryptoEncryptionProvider()
		provider.setDefaultKey(async () => 'resolved-via-base-class')
		const enc = await provider.encrypt('hello-base')
		const dec = await provider.decrypt(enc)
		expect(dec).toBe('hello-base')
	})

	it('Pass 3 #2: preserves custom kdfIterations in field-level encryption and decrypts accurately', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret, {
			kdf: 'pbkdf2',
			kdfIterations: 50_000
		})

		const data = { id: 1, ssn: '999-88-7777' }
		const enc = await provider.encrypt(data, { fields: ['ssn'], kdfIterations: 50_000 })
		expect(enc.ssn.iter).toBe(50_000)

		// Fresh receiver without kdfIterations configured decrypts correctly using field envelope iter
		const receiver = new CWebCryptoEncryptionProvider(testSecret)
		const dec = await receiver.decrypt(enc, { fields: ['ssn'] })
		expect(dec).toEqual(data)
	})

	it('Pass 3 #5: does not corrupt prototype properties like toString during field encryption', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const data = { id: 1, name: 'Alice' }
		// Specify a prototype property name in fields
		const enc = await provider.encrypt(data, { fields: ['name', 'toString'] })
		// toString must remain a function on prototype, not overwritten with encrypted object
		expect(typeof enc.toString).toBe('function')
		expect(enc.name.__encrypted).toBe(true)

		const dec = await provider.decrypt(enc, { fields: ['name', 'toString'] })
		expect(dec.name).toBe('Alice')
		expect(typeof dec.toString).toBe('function')
	})

	it('Pass 3 #8 & #9: supports clearKeys() lifecycle and polymorphic isEncrypted()', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		await provider.warmupKey()
		const enc = await provider.encrypt({ test: 'hello' })
		expect(provider.isEncrypted(enc)).toBe(true)
		expect(provider.isEncrypted('not encrypted')).toBe(false)

		provider.clearKeys()
		expect(provider.getDefaultKey()).toBeUndefined()
		await expect(provider.encrypt({ test: 'hello' })).rejects.toThrow(/No encryption key or keyProvider was supplied/)
	})

	it('Pass 4 #1: does not double-encrypt an already encrypted field (field-level idempotency)', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		const user = { id: 1, ssn: '123-45-6789' }
		const once = await provider.encrypt(user, { fields: ['ssn'] })
		expect(once.ssn.__encrypted).toBe(true)

		// Encrypting a second time with the same fields must be idempotent
		const twice = await provider.encrypt(once, { fields: ['ssn'] })
		expect(twice.ssn.ciphertext).toBe(once.ssn.ciphertext)

		const decrypted = await provider.decrypt(twice, { fields: ['ssn'] })
		expect(decrypted.ssn).toBe('123-45-6789')
	})

	it('Pass 4 #2: does not reuse cached key when kdfIterations differs from cached iterations', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret)
		await provider.warmupKey() // cached with 310,000 iterations

		const deriveSpy = vi.spyOn(CKeyManager, 'deriveKey')
		try {
			// Different iterations must trigger fresh derivation
			const enc = await provider.encrypt({ sensitive: 'data' }, { kdfIterations: 50_000 })
			expect(deriveSpy).toHaveBeenCalled()
			expect(enc.iter).toBe(50_000)
		} finally {
			deriveSpy.mockRestore()
		}
	})

	it('Pass 4 #6: supports async keyProvider returning a Promise<CryptoKey>', async () => {
		const aesKey = await CKeyManager.generateAESKey(256, 'AES-GCM')
		const asyncKeyProvider = async () => aesKey
		const provider = new CWebCryptoEncryptionProvider(asyncKeyProvider)

		const data = { token: 'session-xyz' }
		const enc = await provider.encrypt(data)
		const dec = await provider.decrypt(enc)
		expect(dec).toEqual(data)
	})

	it('Pass 5 #1: decrypting a legacy envelope does not poison _cachedKey or degrade subsequent encrypt() calls', async () => {
		// 1. Construct a legacy envelope without KDF
		const subtle = (globalThis as any).crypto.subtle
		const enc = new TextEncoder()
		const keyHash = await subtle.digest('SHA-256', enc.encode(testSecret))
		const cryptoKey = await subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, ['encrypt'])
		const iv = (globalThis as any).crypto.getRandomValues(new Uint8Array(12))
		const ciphertextBuffer = await subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, enc.encode(JSON.stringify({ secret: 'legacy-data' })))
		const legacyEnvelope: IEncryptedPayload = {
			__encrypted: true,
			ciphertext: CKeyManager.toBase64(ciphertextBuffer),
			iv: CKeyManager.toBase64(iv),
			alg: 'AES-GCM'
		}

		// 2. A default PBKDF2 provider decrypts the legacy envelope with allowInsecureKdf: true
		const standardProvider = new CWebCryptoEncryptionProvider(testSecret)
		const decryptedLegacy = await standardProvider.decrypt(legacyEnvelope, { allowInsecureKdf: true })
		expect(decryptedLegacy).toEqual({ secret: 'legacy-data' })

		// 3. Subsequent outbound encrypt() call MUST still use PBKDF2 and generate a salt, not the weak 'none' key
		const newEnc = await standardProvider.encrypt({ secret: 'new-data' })
		expect(newEnc.kdf).toBe('PBKDF2')
		expect(newEnc.salt).toBeDefined()
		expect(newEnc.iter).toBe(310_000)

		const decryptedNew = await standardProvider.decrypt(newEnc)
		expect(decryptedNew).toEqual({ secret: 'new-data' })
	})

	it('Pass 6 #4: accepts Uint8Array directly and caches imported CryptoKey', async () => {
		const rawKeyBytes = new Uint8Array(32)
		rawKeyBytes.fill(99)

		const provider = new CWebCryptoEncryptionProvider(rawKeyBytes)
		const data = { rawKeySuccess: true }

		const enc1 = await provider.encrypt(data)
		expect(enc1.kdf).toBeUndefined() // Raw 32-byte key skips KDF

		const dec1 = await provider.decrypt(enc1)
		expect(dec1).toEqual(data)

		// Subsequent encrypt reuses cached CryptoKey seamlessly
		const enc2 = await provider.encrypt(data)
		const dec2 = await provider.decrypt(enc2)
		expect(dec2).toEqual(data)
	})

	it('Pass 8 #5: encrypt() organically populates key cache without requiring warmupKey()', async () => {
		const provider = new CWebCryptoEncryptionProvider(testSecret, { kdf: 'pbkdf2' })
		const deriveSpy = vi.spyOn(CKeyManager, 'deriveKey')
		try {
			// First encrypt: derives key via PBKDF2
			const enc1 = await provider.encrypt({ test: 1 })
			expect(deriveSpy).toHaveBeenCalledTimes(1)
			deriveSpy.mockClear()

			// Second encrypt: should reuse organically cached key without invoking deriveKey again
			const enc2 = await provider.encrypt({ test: 2 })
			expect(deriveSpy).not.toHaveBeenCalled()

			const dec1 = await provider.decrypt(enc1)
			const dec2 = await provider.decrypt(enc2)
			expect(dec1).toEqual({ test: 1 })
			expect(dec2).toEqual({ test: 2 })
		} finally {
			deriveSpy.mockRestore()
		}
	})

	it('Pass 8 #8: supports Uint8Array and ArrayBuffer as kdfSalt', async () => {
		const saltBytes = new Uint8Array([10, 20, 30, 40, 50, 60, 70, 80, 90, 100, 110, 120, 130, 140, 150, 160])
		const providerWithUint8 = new CWebCryptoEncryptionProvider('test-passphrase', {
			kdf: 'pbkdf2',
			kdfSalt: saltBytes
		})
		const enc1 = await providerWithUint8.encrypt({ message: 'web crypto typed salt' })
		const dec1 = await providerWithUint8.decrypt(enc1)
		expect(dec1).toEqual({ message: 'web crypto typed salt' })

		const providerWithArrayBuf = new CWebCryptoEncryptionProvider('test-passphrase', {
			kdf: 'pbkdf2',
			kdfSalt: saltBytes.buffer
		})
		const enc2 = await providerWithArrayBuf.encrypt({ message: 'web crypto arraybuf salt' })
		const dec2 = await providerWithArrayBuf.decrypt(enc2)
		expect(dec2).toEqual({ message: 'web crypto arraybuf salt' })
	})

	it('Pass 9 #2: warmupKey() with 32-byte raw Uint8Array preserves cache for subsequent encrypt()', async () => {
		const rawKey = new Uint8Array(32).fill(88)
		const provider = new CWebCryptoEncryptionProvider(rawKey)
		await provider.warmupKey()

		const enc = await provider.encrypt({ test: 'cached-raw' })
		const dec = await provider.decrypt(enc)
		expect(dec).toEqual({ test: 'cached-raw' })
	})

	it('Pass 9 #4: decrypts external AES-GCM envelope where auth tag is stored in separate payload.tag field', async () => {
		// Create a synthetic envelope with separate ciphertext and tag
		const key = 'shared-tag-passphrase'
		const provider = new CWebCryptoEncryptionProvider(key, { kdf: 'hkdf' })
		const envelope = await provider.encrypt({ message: 'separate-tag-payload' })

		// Split the 16-byte auth tag from the end of ciphertext
		const fullBytes = CKeyManager.fromBase64(envelope.ciphertext)
		const ciphertextBytes = fullBytes.subarray(0, fullBytes.length - 16)
		const tagBytes = fullBytes.subarray(fullBytes.length - 16)

		const separatedEnvelope = {
			...envelope,
			ciphertext: CKeyManager.toBase64(ciphertextBytes),
			tag: CKeyManager.toBase64(tagBytes)
		}

		const decrypted = await provider.decrypt(separatedEnvelope)
		expect(decrypted).toEqual({ message: 'separate-tag-payload' })
	})

	it('Pass 9 #8: HKDF key derivation respects info option and differentiates derived keys', async () => {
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






