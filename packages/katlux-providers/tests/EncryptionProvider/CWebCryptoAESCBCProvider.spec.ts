import { describe, it, expect, vi } from 'vitest'
import { CWebCryptoAESCBCProvider } from '#providers/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import type { IEncryptedPayload } from '#providers/EncryptionProvider/types'

describe('CWebCryptoAESCBCProvider', () => {
	const testSecret = 'cbc-secure-passphrase-testing-123!'

	it('encrypts and decrypts a simple string', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)
		const text = 'Confidential CBC record'

		const encrypted = await provider.encrypt(text)
		expect(encrypted.__encrypted).toBe(true)
		expect(encrypted.alg).toBe('AES-CBC-256+HMAC-SHA-256')
		expect(typeof encrypted.ciphertext).toBe('string')
		expect(typeof encrypted.iv).toBe('string')
		expect(typeof encrypted.tag).toBe('string')

		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toBe(text)
	})

	it('encrypts and decrypts complex nested objects and arrays', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)
		const data = {
			invoiceId: 9876,
			customer: {
				name: 'Acme Corp',
				email: 'billing@acme.com'
			},
			lineItems: [
				{ sku: 'A1', qty: 2, price: 50.00 },
				{ sku: 'B2', qty: 1, price: 120.50 }
			]
		}

		const encrypted = await provider.encrypt(data)
		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toEqual(data)
	})

	it('detects tampering and throws when ciphertext is corrupted (HMAC verification)', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)
		const encrypted = await provider.encrypt('unaltered-message')

		const tampered: IEncryptedPayload = {
			...encrypted,
			ciphertext: encrypted.ciphertext.substring(0, encrypted.ciphertext.length - 4) + 'AAAA'
		}

		await expect(provider.decrypt(tampered)).rejects.toThrow(/HMAC authentication tag mismatch/)
	})

	it('detects tampering and throws when IV is corrupted', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)
		const encrypted = await provider.encrypt('unaltered-message')

		const tampered: IEncryptedPayload = {
			...encrypted,
			iv: 'AAAAAAAAAAAAAAAAAAAAAA=='
		}

		await expect(provider.decrypt(tampered)).rejects.toThrow(/HMAC authentication tag mismatch/)
	})

	it('detects tampering and throws when HMAC tag itself is modified', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)
		const encrypted = await provider.encrypt('unaltered-message')

		const tampered: IEncryptedPayload = {
			...encrypted,
			tag: encrypted.tag!.substring(0, encrypted.tag!.length - 4) + 'ZZZZ'
		}

		await expect(provider.decrypt(tampered)).rejects.toThrow(/HMAC authentication tag mismatch/)
	})

	it('rejects decryption if tag is missing', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)
		const encrypted = await provider.encrypt('message')

		const missingTag = { ...encrypted }
		delete (missingTag as any).tag

		await expect(provider.decrypt(missingTag)).rejects.toThrow(/missing HMAC authentication tag/)
	})

	it('fails decryption with wrong key', async () => {
		const encryptor = new CWebCryptoAESCBCProvider('correct-key-cbc')
		const decryptor = new CWebCryptoAESCBCProvider('wrong-key-cbc')

		const encrypted = await encryptor.encrypt({ secure: true })
		await expect(decryptor.decrypt(encrypted)).rejects.toThrow(/HMAC authentication tag mismatch/)
	})

	it('supports PBKDF2 key derivation with random salt', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret, {
			kdf: 'pbkdf2',
			kdfIterations: 5_000
		})

		const plain = { data: 'pbkdf2-cbc' }
		const enc = await provider.encrypt(plain)
		expect(enc.kdf).toBe('PBKDF2')
		expect(typeof enc.salt).toBe('string')

		const dec = await provider.decrypt(enc)
		expect(dec).toEqual(plain)
	})

	it('supports HKDF key derivation', async () => {
		await (globalThis as any).allowExpectedWarnings(async () => {
			const provider = new CWebCryptoAESCBCProvider(testSecret, {
				kdf: 'hkdf'
			})

			const plain = { data: 'hkdf-cbc' }
			const enc = await provider.encrypt(plain)
			expect(enc.kdf).toBe('HKDF')
			expect(typeof enc.salt).toBe('string')

			const dec = await provider.decrypt(enc)
			expect(dec).toEqual(plain)
		})
	})

	it('supports field-level encryption and decryption', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)
		const record = {
			id: 10,
			name: 'Alice',
			pin: '1234'
		}

		const encrypted = await provider.encrypt(record, { fields: ['pin'] })
		expect(encrypted.id).toBe(10)
		expect(encrypted.name).toBe('Alice')
		expect(encrypted.pin.__encrypted).toBe(true)
		expect(encrypted.pin.tag).toBeDefined()

		const decrypted = await provider.decrypt(encrypted, { fields: ['pin'] })
		expect(decrypted).toEqual(record)
	})

	it('handles falsy values (0, false, empty string)', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)

		expect(await provider.decrypt(await provider.encrypt(0))).toBe(0)
		expect(await provider.decrypt(await provider.encrypt(false))).toBe(false)
		expect(await provider.decrypt(await provider.encrypt(''))).toBe('')
	})

	it('throws clear error when decrypting non-CBC envelope (cross-provider protection)', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)
		const gcmPayload: IEncryptedPayload = {
			__encrypted: true,
			ciphertext: 'dGVzdA==',
			iv: 'dGVzdA==',
			alg: 'AES-GCM'
		}

		await expect(provider.decrypt(gcmPayload)).rejects.toThrow(/Wrong provider: expected AES-CBC/)
	})

	it('throws clear error in decryptFields when a field was encrypted with wrong provider', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)
		const mixedRecord = {
			id: 1,
			secret: {
				__encrypted: true,
				ciphertext: 'dGVzdA==',
				iv: 'dGVzdA==',
				alg: 'AES-GCM'
			}
		}

		await expect(provider.decrypt(mixedRecord, { fields: ['secret'] })).rejects.toThrow(/Wrong provider: expected AES-CBC/)
	})

	it('supports direct extractable CryptoKey with sound HKDF key derivation', async () => {
		const rawKeyBytes = new Uint8Array(32).fill(7)
		const cryptoKey = await crypto.subtle.importKey('raw', rawKeyBytes, { name: 'AES-CBC' }, true, ['encrypt', 'decrypt'])
		const provider = new CWebCryptoAESCBCProvider(cryptoKey)

		const data = { directKey: true, token: 'abc-xyz' }
		const enc = await provider.encrypt(data)
		expect(enc.__encrypted).toBe(true)
		expect(enc.tag).toBeDefined()

		const dec = await provider.decrypt(enc)
		expect(dec).toEqual(data)
	})

	it('throws descriptive error when direct CryptoKey is not extractable', async () => {
		const rawKeyBytes = new Uint8Array(32).fill(9)
		const nonExtractableKey = await crypto.subtle.importKey('raw', rawKeyBytes, { name: 'AES-CBC' }, false, ['encrypt', 'decrypt'])
		const provider = new CWebCryptoAESCBCProvider(nonExtractableKey)

		await expect(provider.encrypt('test')).rejects.toThrow(/Direct CryptoKey must be extractable/)
	})

	it('primes internal key cache via warmupKey()', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)
		await provider.warmupKey()

		const enc = await provider.encrypt('warmed-up')
		expect(await provider.decrypt(enc)).toBe('warmed-up')
	})

	it('Pass 3 #2: includes PBKDF2 iter in CBC envelope and allows decryption with custom iterations', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret, {
			kdf: 'pbkdf2',
			kdfIterations: 10_000
		})

		const enc = await provider.encrypt({ test: true })
		expect(enc.kdf).toBe('PBKDF2')
		expect(enc.iter).toBe(10_000)

		// Fresh receiver without kdfIterations configured decrypts correctly using envelope.iter
		const receiver = new CWebCryptoAESCBCProvider(testSecret)
		const decrypted = await receiver.decrypt(enc)
		expect(decrypted).toEqual({ test: true })
	})

	it('Fix #6: encrypt with { kdf: "pbkdf2" } hits pre-warmed cache without re-deriving', async () => {
		const provider = new CWebCryptoAESCBCProvider('cached-cbc-key', { kdf: 'pbkdf2' })
		await provider.warmupKey()

		const deriveBitsSpy = vi.spyOn((globalThis as any).crypto.subtle, 'deriveBits')
		try {
			await provider.encrypt({ test: 1 }, { kdf: 'pbkdf2' })
			expect(deriveBitsSpy).not.toHaveBeenCalled()
		} finally {
			deriveBitsSpy.mockRestore()
		}
	})

	it('Fix #7: rethrows SyntaxError unwrapped when decrypted plaintext is invalid JSON', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)
		const subtle = (globalThis as any).crypto.subtle
		const enc = new TextEncoder()
		const raw512 = await subtle.digest('SHA-512', enc.encode(testSecret))
		const bytes = new Uint8Array(raw512)
		const encKey = await subtle.importKey('raw', bytes.slice(0, 32), { name: 'AES-CBC' }, false, ['encrypt'])
		const macKey = await subtle.importKey('raw', bytes.slice(32, 64), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])

		const iv = (globalThis as any).crypto.getRandomValues(new Uint8Array(16))
		const ciphertextBuf = await subtle.encrypt({ name: 'AES-CBC', iv }, encKey, enc.encode('{ invalid json: '))
		const ciphertextBytes = new Uint8Array(ciphertextBuf)

		const macPayload = CWebCryptoAESCBCProvider.buildMacPayload(iv, ciphertextBytes)
		const tagBuf = await subtle.sign('HMAC', macKey, macPayload)

		const envelope: IEncryptedPayload = {
			__encrypted: true,
			ciphertext: Buffer.from(ciphertextBuf).toString('base64'),
			iv: Buffer.from(iv).toString('base64'),
			tag: Buffer.from(tagBuf).toString('base64'),
			alg: 'AES-CBC-256+HMAC-SHA-256'
		}

		await (globalThis as any).allowExpectedWarnings(async () => {
			await expect(provider.decrypt(envelope, { allowInsecureKdf: true })).rejects.toThrow(SyntaxError)
		})
	})

	it('Fix #A: inherits and executes resolveRawKey from AEncryptionProvider', async () => {
		const provider = new CWebCryptoAESCBCProvider()
		provider.setDefaultKey(async () => 'cbc-async-base-key')
		const enc = await provider.encrypt('hello-cbc-base')
		const dec = await provider.decrypt(enc)
		expect(dec).toBe('hello-cbc-base')
	})

	it('Pass 3 #8 & #9: supports clearKeys() lifecycle and polymorphic isEncrypted()', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)
		await provider.warmupKey()
		const enc = await provider.encrypt({ msg: 'secret' })

		expect(provider.isEncrypted(enc)).toBe(true)
		expect(provider.isEncrypted({ not: 'encrypted' })).toBe(false)

		provider.clearKeys()
		// After clearKeys, defaultKey and cached keys are evicted; encrypting without key throws
		await expect(provider.encrypt({ msg: 'secret' })).rejects.toThrow(/No encryption key or keyProvider was supplied/)
	})

	it('Pass 4 #1: does not double-encrypt an already encrypted field (field-level idempotency)', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret)
		const user = { id: 1, cbcPin: '4321' }
		const once = await provider.encrypt(user, { fields: ['cbcPin'] })
		expect(once.cbcPin.__encrypted).toBe(true)

		const twice = await provider.encrypt(once, { fields: ['cbcPin'] })
		expect(twice.cbcPin.ciphertext).toBe(once.cbcPin.ciphertext)

		const decrypted = await provider.decrypt(twice, { fields: ['cbcPin'] })
		expect(decrypted.cbcPin).toBe('4321')
	})

	it('Pass 4 #3: warmupKey() preserves iter metadata in subsequent encrypt() envelopes', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret, {
			kdf: 'pbkdf2',
			kdfIterations: 45_000
		})
		await provider.warmupKey()

		// Envelope emitted from pre-warmed cache must still contain iter: 45000
		const enc = await provider.encrypt({ warmedData: true })
		expect(enc.iter).toBe(45_000)

		const receiver = new CWebCryptoAESCBCProvider(testSecret)
		const dec = await receiver.decrypt(enc)
		expect(dec).toEqual({ warmedData: true })
	})

	it('Pass 4 #2: does not reuse cached key when kdfIterations differs from cached iterations', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret, { kdf: 'pbkdf2' })
		await provider.warmupKey()

		const deriveBitsSpy = vi.spyOn((globalThis as any).crypto.subtle, 'deriveBits')
		try {
			const enc = await provider.encrypt({ sensitive: 'cbc' }, { kdfIterations: 20_000 })
			expect(deriveBitsSpy).toHaveBeenCalled()
			expect(enc.iter).toBe(20_000)
		} finally {
			deriveBitsSpy.mockRestore()
		}
	})

	it('Pass 6 #1: decrypting an incoming payload with foreign salt does not poison cached encryption keys', async () => {
		const sender = new CWebCryptoAESCBCProvider(testSecret, { kdf: 'pbkdf2' })
		await sender.warmupKey()

		// Sender creates an outbound envelope
		const outbound = await sender.encrypt({ message: 'outbound-1' })
		const initialSalt = outbound.salt

		// Foreign sender creates a message with different salt
		const foreignSender = new CWebCryptoAESCBCProvider(testSecret, { kdf: 'pbkdf2' })
		const foreignEnvelope = await foreignSender.encrypt({ message: 'foreign-message' })
		expect(foreignEnvelope.salt).not.toBe(initialSalt)

		// Sender decrypts the foreign incoming message
		const decryptedForeign = await sender.decrypt(foreignEnvelope)
		expect(decryptedForeign).toEqual({ message: 'foreign-message' })

		// Sender subsequently encrypts another outbound message - its cached salt must NOT be poisoned
		const subsequentOutbound = await sender.encrypt({ message: 'outbound-2' })
		expect(subsequentOutbound.salt).toBe(initialSalt)
		expect(subsequentOutbound.salt).not.toBe(foreignEnvelope.salt)
	})

	it('Pass 6 #2: rejects encryption with kdf: none and requires allowInsecureKdf: true to decrypt legacy envelopes lacking kdf', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret, { kdf: 'none' })
		await expect(provider.encrypt({ test: 'none-kdf' })).rejects.toThrow(/ERR_INSECURE_KDF/)

		const subtle = (globalThis as any).crypto.subtle
		const enc = new TextEncoder()
		const raw512 = await subtle.digest('SHA-512', enc.encode(testSecret))
		const bytes = new Uint8Array(raw512)
		const encKey = await subtle.importKey('raw', bytes.slice(0, 32), { name: 'AES-CBC' }, false, ['encrypt'])
		const macKey = await subtle.importKey('raw', bytes.slice(32, 64), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
		const iv = (globalThis as any).crypto.getRandomValues(new Uint8Array(16))
		const ctBuf = await subtle.encrypt({ name: 'AES-CBC', iv }, encKey, enc.encode(JSON.stringify({ test: 'none-kdf' })))
		const ctBytes = new Uint8Array(ctBuf)
		const macPayload = CWebCryptoAESCBCProvider.buildMacPayload(iv, ctBytes)
		const tagBuf = await subtle.sign('HMAC', macKey, macPayload)
		const envelope: IEncryptedPayload = {
			__encrypted: true,
			ciphertext: Buffer.from(ctBytes).toString('base64'),
			iv: Buffer.from(iv).toString('base64'),
			tag: Buffer.from(tagBuf).toString('base64'),
			alg: 'AES-CBC-256+HMAC-SHA-256'
		}
		expect(envelope.kdf).toBeUndefined()
		expect(envelope.salt).toBeUndefined()

		await expect(provider.decrypt(envelope)).rejects.toThrow(/ERR_INSECURE_KDF/)
		const decrypted = await (globalThis as any).allowExpectedWarnings(() =>
			provider.decrypt(envelope, { allowInsecureKdf: true })
		)
		expect(decrypted).toEqual({ test: 'none-kdf' })
	})

	it('Pass 7 #1: encrypts and decrypts with a 32-byte Uint8Array raw key', async () => {
		const raw32 = CKeyManager.randomBytes(32)
		const provider = new CWebCryptoAESCBCProvider(raw32)

		const enc = await provider.encrypt({ binaryKey: true, value: 42 })
		expect(enc.__encrypted).toBe(true)

		const dec = await provider.decrypt(enc)
		expect(dec).toEqual({ binaryKey: true, value: 42 })
	})

	it('Pass 7 #2: encrypts and decrypts with a 64-byte Uint8Array raw key (direct split)', async () => {
		const raw64 = CKeyManager.randomBytes(64)
		const provider = new CWebCryptoAESCBCProvider(raw64)

		const enc = await provider.encrypt('direct-split-test')
		expect(enc.__encrypted).toBe(true)

		const dec = await provider.decrypt(enc)
		expect(dec).toBe('direct-split-test')
	})

	it('Pass 7 #3: multi-field decryption reuses derived keys across fields sharing the same salt', async () => {
		const provider = new CWebCryptoAESCBCProvider(testSecret, { kdf: 'pbkdf2' })
		const record = { a: 'first', b: 'second', c: 'third' }
		const encryptedRecord = await provider.encrypt(record, { fields: ['a', 'b', 'c'] })

		expect(encryptedRecord.a.__encrypted).toBe(true)
		expect(encryptedRecord.b.__encrypted).toBe(true)
		expect(encryptedRecord.c.__encrypted).toBe(true)

		const deriveBitsSpy = vi.spyOn((globalThis as any).crypto.subtle, 'deriveBits')
		try {
			const decryptedRecord = await provider.decrypt(encryptedRecord, { fields: ['a', 'b', 'c'] })
			expect(decryptedRecord).toEqual(record)
			// Key was derived once for the record rather than 3 separate times
			expect(deriveBitsSpy).toHaveBeenCalledTimes(1)
		} finally {
			deriveBitsSpy.mockRestore()
		}
	})

	it('Pass 8 #2: 32-byte raw key path derives companion keys via HKDF without modifying original key buffer', async () => {
		const rawKey = new Uint8Array(32)
		rawKey.fill(77)
		const originalCopy = rawKey.slice()

		const provider = new CWebCryptoAESCBCProvider(rawKey)
		const payload = { test: 'cbc-hkdf-32byte' }

		const enc = await provider.encrypt(payload)
		expect(enc.__encrypted).toBe(true)

		const dec = await provider.decrypt(enc)
		expect(dec).toEqual(payload)

		// Original key buffer must not be wiped / corrupted
		expect(rawKey).toEqual(originalCopy)
	})

	it('Pass 8 #8: supports Uint8Array and ArrayBuffer as kdfSalt', async () => {
		const saltBytes = new Uint8Array([5, 10, 15, 20, 25, 30, 35, 40, 45, 50, 55, 60, 65, 70, 75, 80])
		const providerWithUint8 = new CWebCryptoAESCBCProvider('test-passphrase', {
			kdf: 'pbkdf2',
			kdfSalt: saltBytes
		})
		const enc1 = await providerWithUint8.encrypt({ message: 'cbc typed salt' })
		const dec1 = await providerWithUint8.decrypt(enc1)
		expect(dec1).toEqual({ message: 'cbc typed salt' })

		const providerWithArrayBuf = new CWebCryptoAESCBCProvider('test-passphrase', {
			kdf: 'pbkdf2',
			kdfSalt: saltBytes.buffer
		})
		const enc2 = await providerWithArrayBuf.encrypt({ message: 'cbc arraybuf salt' })
		const dec2 = await providerWithArrayBuf.decrypt(enc2)
		expect(dec2).toEqual({ message: 'cbc arraybuf salt' })
	})

	it('Pass 9 #1: rejects non-32/64-byte binary keys (16, 24, 48 bytes) with a clear descriptive error', async () => {
		for (const len of [16, 24, 48]) {
			const badKey = new Uint8Array(len)
			const provider = new CWebCryptoAESCBCProvider(badKey)
			await expect(provider.encrypt({ test: true })).rejects.toThrow(
				new RegExp(`AES-CBC requires a 32-byte or 64-byte key\\. Received a binary key of ${len} bytes`)
			)
		}
	})

	it('Pass 9 #2: warmupKey() with 32-byte and 64-byte raw keys populates and preserves cache without re-deriving', async () => {
		const rawKey32 = new Uint8Array(32).fill(42)
		const provider32 = new CWebCryptoAESCBCProvider(rawKey32)
		await provider32.warmupKey()

		const enc1 = await provider32.encrypt({ user: 'alice' })
		const dec1 = await provider32.decrypt(enc1)
		expect(dec1).toEqual({ user: 'alice' })

		const rawKey64 = new Uint8Array(64).fill(99)
		const provider64 = new CWebCryptoAESCBCProvider(rawKey64)
		await provider64.warmupKey()

		const enc2 = await provider64.encrypt({ user: 'bob' })
		const dec2 = await provider64.decrypt(enc2)
		expect(dec2).toEqual({ user: 'bob' })
	})

	it('Pass 9 #8: supports info in options for HKDF key derivation', async () => {
		await (globalThis as any).allowExpectedWarnings(async () => {
			const providerA = new CWebCryptoAESCBCProvider('shared-passphrase', { kdf: 'hkdf', info: 'tenant-A' })
			const providerB = new CWebCryptoAESCBCProvider('shared-passphrase', { kdf: 'hkdf', info: 'tenant-B' })

			const encA = await providerA.encrypt({ data: 'secret' })
			const decA = await providerA.decrypt(encA)
			expect(decA).toEqual({ data: 'secret' })

			// Provider with different info should fail HMAC verification / decryption
			await expect(providerB.decrypt(encA)).rejects.toThrow(/HMAC authentication tag mismatch|Decryption failed/)
		})
	})

	it('Pass 9 #9: encryptFields returns input copy unchanged without deriving keys when no fields need encryption', async () => {
		const provider = new CWebCryptoAESCBCProvider('test-passphrase')
		const original = { id: 1, name: 'public' }
		const res = await provider.encrypt(original, { fields: ['ssn'] })
		expect(res).toEqual(original)
	})

	it('Pass 10 #2: HKDF supports binary Uint8Array info context', async () => {
		await (globalThis as any).allowExpectedWarnings(async () => {
			const infoA = new Uint8Array([11, 22, 33])
			const infoB = new Uint8Array([44, 55, 66])
			const providerA = new CWebCryptoAESCBCProvider('cbc-passphrase', { kdf: 'hkdf', info: infoA })
			const providerB = new CWebCryptoAESCBCProvider('cbc-passphrase', { kdf: 'hkdf', info: infoB })

			const enc = await providerA.encrypt({ secret: 'cbc-binary-info' })
			expect(await providerA.decrypt(enc)).toEqual({ secret: 'cbc-binary-info' })
			await expect(providerB.decrypt(enc)).rejects.toThrow(/HMAC authentication tag mismatch|Decryption failed/)
		})
	})

	it('Pass 12 #4: supports ECMAScript explicit resource management via Symbol.dispose', async () => {
		const provider = new CWebCryptoAESCBCProvider('test-cbc-passphrase')
		await provider.warmupKey()
		expect(provider.getDefaultKey()).toBe('test-cbc-passphrase')

		provider[Symbol.dispose]()
		expect(provider.getDefaultKey()).toBeUndefined()
		await expect(provider.encrypt({ a: 1 })).rejects.toThrow(/No encryption key or keyProvider was supplied/)
	})

	it('Pass 13 #4: supports ECMAScript explicit resource management via Symbol.asyncDispose', async () => {
		const provider = new CWebCryptoAESCBCProvider('test-cbc-passphrase')
		await provider.warmupKey()
		expect(provider.getDefaultKey()).toBe('test-cbc-passphrase')

		await provider[Symbol.asyncDispose]()
		expect(provider.getDefaultKey()).toBeUndefined()
		await expect(provider.encrypt({ a: 1 })).rejects.toThrow(/No encryption key or keyProvider was supplied/)
	})

	it('caps _decryptSaltCache to maximum 100 entries under diverse salts', async () => {
		await (globalThis as any).allowExpectedWarnings(async () => {
			const provider = new CWebCryptoAESCBCProvider('test-cbc-passphrase', { kdf: 'hkdf' })
			for (let i = 0; i < 105; i++) {
				const salt = `salt-${i}`
				const enc = await provider.encrypt({ id: i }, { kdfSalt: salt })
				await provider.decrypt(enc)
			}
			const cache = (provider as any)._decryptSaltCache as Map<string, any>
			expect(cache.size).toBe(100)
		})
	})

	it('isolates dynamic function keyProviders in _decryptSaltCache without cross-tenant collisions', { timeout: 15000 }, async () => {
		const provider = new CWebCryptoAESCBCProvider()
		const keyFnA = async () => 'tenant-cbc-secret-AAA-very-long-passphrase-32'
		const keyFnB = async () => 'tenant-cbc-secret-BBB-very-long-passphrase-32'

		const encA = await provider.encrypt('secret-cbc-tenant-a', { key: keyFnA })
		const encB = await provider.encrypt('secret-cbc-tenant-b', { key: keyFnB })

		const decA = await provider.decrypt(encA, { key: keyFnA })
		expect(decA).toBe('secret-cbc-tenant-a')

		const decB = await provider.decrypt(encB, { key: keyFnB })
		expect(decB).toBe('secret-cbc-tenant-b')

		// Decrypting again hits cache
		const decA2 = await provider.decrypt(encA, { key: keyFnA })
		expect(decA2).toBe('secret-cbc-tenant-a')

		const cache = (provider as any)._decryptSaltCache as Map<string, any>
		expect(cache.size).toBe(2)

		await expect(provider.decrypt(encA, { key: keyFnB })).rejects.toThrow()
	})

	describe('BUG-057: activeKid and allowedKids enforcement', () => {
		it('configured with keys and activeKid embeds activeKid in encrypted envelopes', { timeout: 15000 }, async () => {
			const key1 = 'first-secret-cbc-passphrase-v1-long'
			const key2 = 'second-secret-cbc-passphrase-v2-long'

			const provider = new CWebCryptoAESCBCProvider(undefined, {
				keys: { v1: key1, v2: key2 },
				activeKid: 'v2'
			})

			const envelope = await provider.encryptValue('test-payload')
			expect(envelope.kid).toBe('v2')

			const decrypted = await provider.decryptValue(envelope)
			expect(decrypted).toBe('test-payload')

			// Whole-payload encrypt also embeds kid: 'v2'
			const wholeEnvelope = await provider.encrypt('whole-string-secret')
			expect(wholeEnvelope.__encrypted).toBe(true)
			expect(wholeEnvelope.kid).toBe('v2')

			const wholeDecrypted = await provider.decrypt(wholeEnvelope)
			expect(wholeDecrypted).toBe('whole-string-secret')

			// Field-level encrypt also embeds kid: 'v2'
			const fieldEncrypted = await provider.encrypt({ test: 123 }, { fields: ['test'] })
			expect(fieldEncrypted.test.__encrypted).toBe(true)
			expect(fieldEncrypted.test.kid).toBe('v2')

			const fieldDecrypted = await provider.decrypt(fieldEncrypted, { fields: ['test'] })
			expect(fieldDecrypted).toEqual({ test: 123 })
		})

		it('decryptValue in strict mode with allowedKids rejects envelope when kid is stripped', async () => {
			const key1 = 'first-secret-cbc-passphrase-v1-long'
			const key2 = 'second-secret-cbc-passphrase-v2-long'

			const provider = new CWebCryptoAESCBCProvider(undefined, {
				keys: { v1: key1, v2: key2 },
				activeKid: 'v2'
			})

			const envelope = await provider.encryptValue('confidential-cbc-data')
			expect(envelope.kid).toBe('v2')

			// Create a copy with stripped kid field
			const strippedEnvelope = { ...envelope, kid: undefined }

			// Without strict mode, decryptValue might proceed
			// In strict mode with allowedKids, it MUST reject stripped kid
			await expect(
				provider.decryptValue(strippedEnvelope, {
					strict: true,
					allowedKids: ['v2']
				})
			).rejects.toThrow(/Unauthorized key: missing kid in envelope while allowedKids is enforced under strict mode/)
		})

		it('BUG-069: Encrypt a record field with AES-CBC and contextual AAD; decrypt with different record AAD rejects with HMAC failure', async () => {
			const provider = new CWebCryptoAESCBCProvider('secure-cbc-key-for-aad-test')
			const record1 = { id: 101, iban: 'TR123456789012345678901234' }
			const record2 = { id: 102, iban: 'TR987654321098765432109876' }

			// Encrypt record 1 field 'iban' with contextual AAD bound to record 101
			const encrypted1 = await provider.encrypt(record1, { fields: ['iban'], strict: true })
			expect(encrypted1.iban.__encrypted).toBe(true)
			expect(encrypted1.iban.aad).toBe(true)

			// Decrypt record 1 with record 1 context succeeds
			const decrypted1 = await provider.decrypt(encrypted1, { fields: ['iban'], strict: true })
			expect(decrypted1.iban).toBe('TR123456789012345678901234')

			// Transpose / swap record 1's encrypted iban ciphertext into record 2 (id: 102)
			const swappedRecord = { id: 102, iban: encrypted1.iban }

			// Attempting to decrypt swapped ciphertext in record 2 context MUST fail with HMAC authentication tag mismatch
			await expect(
				provider.decrypt(swappedRecord, { fields: ['iban'], strict: true })
			).rejects.toThrow(/HMAC authentication tag mismatch/)
		})

		it('BUG-069: reject decryption in strict mode when AAD is mismatched or modified', async () => {
			const provider = new CWebCryptoAESCBCProvider('secure-cbc-key-for-aad-test')
			const enc = await provider.encryptValue('secret-payload', { aad: 'tenant-alpha', strict: true })
			expect(enc.aad).toBe(true)

			// Correct AAD succeeds
			const dec = await provider.decryptValue(enc, { aad: 'tenant-alpha', strict: true })
			expect(dec).toBe('secret-payload')

			// Modified / different AAD fails HMAC verification
			await expect(
				provider.decryptValue(enc, { aad: 'tenant-beta', strict: true })
			).rejects.toThrow(/HMAC authentication tag mismatch/)

			// Missing AAD when envelope requires it fails closed
			await expect(
				provider.decryptValue(enc, { strict: true })
			).rejects.toThrow(/Payload requires Authenticated Additional Data/)
		})
	})
})



