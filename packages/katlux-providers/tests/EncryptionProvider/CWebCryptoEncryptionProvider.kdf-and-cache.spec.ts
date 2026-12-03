import { describe, it, expect, vi } from 'vitest'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import type { IEncryptedPayload } from '#providers/EncryptionProvider/types'

describe('CWebCryptoEncryptionProvider — KDF Strategies, Caching & Envelope Formats', () => {
	const testSecret = 'super-secret-master-key-32-chars!'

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
		;(globalThis as any).allowExpectedWarnings()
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
		;(globalThis as any).allowExpectedWarnings()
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
		;(globalThis as any).allowExpectedWarnings()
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
		;(globalThis as any).allowExpectedWarnings()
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
		expect(newEnc.iter).toBe(600_000)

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
		;(globalThis as any).allowExpectedWarnings()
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
})

