import { describe, it, expect } from 'vitest'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CKeyManager } from '../../services/EncryptionProvider/CKeyManager'
import type { IEncryptedPayload } from '../../services/EncryptionProvider/types'

describe('CWebCryptoEncryptionProvider — Core & Concurrency', () => {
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
})
