import { describe, it, expect, vi } from 'vitest'
import * as crypto from 'node:crypto'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import type { IEncryptedPayload } from '#providers/EncryptionProvider/types'

describe('CNodeCryptoEncryptionProvider — Core & Interoperability', () => {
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
		;(globalThis as any).allowExpectedWarnings(() => {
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
		const key = crypto.createHash('sha256').update(testSecret, 'utf8').digest()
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

		const decrypted = (globalThis as any).allowExpectedWarnings(() =>
			provider.decryptSync(record, { fields: ['secretField'], allowInsecureKdf: true, allowUnboundAadFallback: true })
		)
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
		await (globalThis as any).allowExpectedWarnings(async () => {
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

		expect(() => new CNodeCryptoEncryptionProvider({ foo: 'bar' } as any)).toThrow(
			/ERR_INVALID_KEY_TYPE/
		)
		const providerArbitraryFn = new CNodeCryptoEncryptionProvider((() => ({ foo: 'bar' })) as any)
		expect(() => providerArbitraryFn.encryptSync('data')).toThrow(
			/ERR_INVALID_KEY_TYPE/
		)
		await expect(providerArbitraryFn.encrypt('data')).rejects.toThrow(
			/ERR_INVALID_KEY_TYPE/
		)
	})

	it('Fix #7: rethrows SyntaxError unwrapped when decrypted plaintext is invalid JSON', () => {
		const provider = new CNodeCryptoEncryptionProvider(testSecret)
		const iv = crypto.randomBytes(12)
		const key = crypto.createHash('sha256').update(testSecret, 'utf8').digest()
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

		expect(() =>
			(globalThis as any).allowExpectedWarnings(() =>
				provider.decryptSync(badEnvelope, { allowInsecureKdf: true })
			)
		).toThrow(SyntaxError)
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
})
