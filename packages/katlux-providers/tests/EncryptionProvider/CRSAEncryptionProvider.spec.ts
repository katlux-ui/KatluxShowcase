import { describe, it, expect } from 'vitest'
import { CRSAEncryptionProvider } from '../../services/EncryptionProvider/CRSAEncryptionProvider'
import { CKeyManager } from '../../services/EncryptionProvider/CKeyManager'
import type { IKeyPair } from '../../services/EncryptionProvider/types'

describe('CRSAEncryptionProvider', () => {
	let keyPair: IKeyPair
	let provider: CRSAEncryptionProvider

	it('generates an RSA-OAEP keypair', async () => {
		keyPair = await CRSAEncryptionProvider.generateKeyPair(2048) // 2048 for faster test execution
		expect(keyPair.publicKey).toBeDefined()
		expect(keyPair.privateKey).toBeDefined()
		expect(keyPair.publicKey.algorithm.name).toBe('RSA-OAEP')
		expect(keyPair.privateKey.extractable).toBe(false)

		provider = new CRSAEncryptionProvider(keyPair.publicKey, keyPair.privateKey)
	})

	it('encrypts with public key and decrypts with private key', async () => {
		const message = 'Confidential asymmetric message via RSA-OAEP'
		const encrypted = await provider.encrypt(message)

		expect(encrypted.__encrypted).toBe(true)
		expect(encrypted.alg).toContain('RSA-OAEP')
		expect(typeof encrypted.wrappedKey).toBe('string')
		expect(typeof encrypted.ciphertext).toBe('string')
		expect(typeof encrypted.iv).toBe('string')

		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toBe(message)
	})

	it('encrypts complex objects and arrays', async () => {
		const payload = {
			ledgerId: 'LEDGER-001',
			amount: 54000.75,
			metadata: { authorizedBy: 'Admin', role: 'FINANCE' }
		}

		const encrypted = await provider.encrypt(payload)
		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toEqual(payload)
	})

	it('handles large payloads (>1 MB) proving hybrid AES-GCM scalability', async () => {
		// RSA alone cannot encrypt > 446 bytes. Hybrid can encrypt unlimited data.
		const largeString = 'A'.repeat(1024 * 1024) // 1MB string
		const encrypted = await provider.encrypt(largeString)
		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toBe(largeString)
	})

	it('fails decryption when using a different recipient private key', async () => {
		const otherPair = await CRSAEncryptionProvider.generateKeyPair(2048)
		const wrongProvider = new CRSAEncryptionProvider(otherPair.publicKey, otherPair.privateKey)

		const encrypted = await provider.encrypt('Secret for user 1')
		await expect(wrongProvider.decrypt(encrypted)).rejects.toThrow(/Decryption failed/)
	})

	it('exports and imports RSA keys via JWK', async () => {
		const exportablePair = await CRSAEncryptionProvider.generateKeyPair(2048, true)
		expect(exportablePair.privateKey.extractable).toBe(true)

		const pubJwk = await CRSAEncryptionProvider.exportPublicKey(exportablePair.publicKey)
		const privJwk = await CRSAEncryptionProvider.exportPrivateKey(exportablePair.privateKey)

		expect(pubJwk.kty).toBe('RSA')
		expect(privJwk.kty).toBe('RSA')

		const importedPub = await CRSAEncryptionProvider.importPublicKey(pubJwk)
		const importedPriv = await CRSAEncryptionProvider.importPrivateKey(privJwk)

		const roundTripProvider = new CRSAEncryptionProvider(importedPub, importedPriv)
		const encrypted = await roundTripProvider.encrypt('Tested JWK round-trip')
		const decrypted = await roundTripProvider.decrypt(encrypted)
		expect(decrypted).toBe('Tested JWK round-trip')
	})

	it('supports field-level asymmetric encryption', async () => {
		const user = {
			id: 1,
			username: 'alice',
			ssn: '123-45-6789'
		}

		const encrypted = await provider.encrypt(user, { fields: ['ssn'] })
		expect(encrypted.id).toBe(1)
		expect(encrypted.username).toBe('alice')
		expect(encrypted.ssn.__encrypted).toBe(true)
		expect(encrypted.ssn.wrappedKey).toBeDefined()

		const decrypted = await provider.decrypt(encrypted, { fields: ['ssn'] })
		expect(decrypted).toEqual(user)
	})

	it('handles falsy values (0, false, empty string)', async () => {
		expect(await provider.decrypt(await provider.encrypt(0))).toBe(0)
		expect(await provider.decrypt(await provider.encrypt(false))).toBe(false)
		expect(await provider.decrypt(await provider.encrypt(''))).toBe('')
	})

	it('throws descriptive error when setDefaultKey() is called', () => {
		expect(() => provider.setDefaultKey('any-key')).toThrow(/setDefaultKey\(\) is not applicable/)
	})

	it('shares a single wrappedKey across multiple fields in the same record', async () => {
		const user = {
			id: 10,
			ssn: '111-22-3333',
			creditCard: '4111-2222-3333-4444',
			pin: '1234'
		}

		const encrypted = await provider.encrypt(user, { fields: ['ssn', 'creditCard', 'pin'] })
		expect(encrypted.wrappedKey).toBeUndefined()
		expect(encrypted.ssn.sharedKey).toBe(true)
		expect(encrypted.creditCard.sharedKey).toBe(true)
		expect(encrypted.pin.sharedKey).toBe(true)
		expect(typeof encrypted.ssn.wrappedKey).toBe('string')
		expect(encrypted.ssn.wrappedKey).toBe(encrypted.creditCard.wrappedKey)
		expect(encrypted.creditCard.wrappedKey).toBe(encrypted.pin.wrappedKey)

		const decrypted = await provider.decrypt(encrypted, { fields: ['ssn', 'creditCard', 'pin'] })
		expect(decrypted).toEqual(user)
		expect(decrypted.wrappedKey).toBeUndefined()
	})

	it('supports backward-compatible decryption of legacy records with top-level wrappedKey', async () => {
		const plainUser = { id: 7, ssn: '999-88-7777', email: 'test@example.com' }
		const enc = await provider.encrypt('999-88-7777')
		const legacyRecord = {
			id: 7,
			email: 'test@example.com',
			wrappedKey: enc.wrappedKey, // legacy root key injection
			ssn: {
				__encrypted: true,
				ciphertext: enc.ciphertext,
				iv: enc.iv,
				wrappedKey: enc.wrappedKey,
				sharedKey: true,
				alg: enc.alg
			}
		}

		await expect(provider.decrypt(legacyRecord, { fields: ['ssn'] })).rejects.toThrow(/Decryption failed/)
		const decrypted = await provider.decrypt(legacyRecord, { fields: ['ssn'], allowUnboundAadFallback: true })
		expect(decrypted.id).toBe(7)
		expect(decrypted.ssn).toBe('999-88-7777')
		expect(decrypted.email).toBe('test@example.com')
		expect(decrypted.wrappedKey).toBeUndefined()
	})

	it('supports backward-compatible decryption of legacy per-field wrappedKey format', async () => {
		const plainUser = { id: 5, secret: 'legacy-data' }
		const encEnvelope = await provider.encrypt(plainUser.secret)

		const legacyRecord = {
			id: 5,
			secret: {
				__encrypted: true,
				ciphertext: encEnvelope.ciphertext,
				iv: encEnvelope.iv,
				wrappedKey: encEnvelope.wrappedKey,
				alg: encEnvelope.alg
			}
		}

		await expect(provider.decrypt(legacyRecord, { fields: ['secret'] })).rejects.toThrow(/Decryption failed/)
		const decrypted = await provider.decrypt(legacyRecord, { fields: ['secret'], allowUnboundAadFallback: true })
		expect(decrypted).toEqual(plainUser)
	})

	it('Fix #3: decryptFields with wrong RSA private key throws Decryption failed on root unwrap', async () => {
		const otherPair = await CRSAEncryptionProvider.generateKeyPair(2048)
		const wrongProvider = new CRSAEncryptionProvider(otherPair.publicKey, otherPair.privateKey)

		const user = { id: 1, ssn: '123-45-6789' }
		const encrypted = await provider.encrypt(user, { fields: ['ssn'] })

		await expect(wrongProvider.decrypt(encrypted, { fields: ['ssn'] })).rejects.toThrow(
			/Decryption failed/
		)
	})

	it('Fix #7: rethrows SyntaxError unwrapped when decrypted RSA payload is invalid JSON', async () => {
		const subtle = (globalThis as any).crypto.subtle
		const enc = new TextEncoder()
		const aesKey = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
		const rawKey = await subtle.exportKey('raw', aesKey)
		const wrappedKey = await subtle.encrypt({ name: 'RSA-OAEP' }, keyPair.publicKey, rawKey)

		const iv = (globalThis as any).crypto.getRandomValues(new Uint8Array(12))
		const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv }, aesKey, enc.encode('{ malformed json: '))

		const envelope = {
			__encrypted: true,
			ciphertext: Buffer.from(ciphertext).toString('base64'),
			iv: Buffer.from(iv).toString('base64'),
			wrappedKey: Buffer.from(wrappedKey).toString('base64'),
			alg: 'RSA-OAEP-256+AES-GCM-256'
		}

		await expect(provider.decrypt(envelope)).rejects.toThrow(SyntaxError)
	})

	it('Pass 3 #4: preserves legitimate user wrappedKey property on domain object without deleting it', async () => {
		const userWithVaultKey = {
			id: 42,
			wrappedKey: 'user-domain-wrapped-key-value-12345',
			ssn: '123-45-6789'
		}

		const encrypted = await provider.encrypt(userWithVaultKey, { fields: ['ssn'] })
		// User's domain wrappedKey must not be overwritten
		expect(encrypted.wrappedKey).toBe('user-domain-wrapped-key-value-12345')

		const decrypted = await provider.decrypt(encrypted, { fields: ['ssn'] })
		// User's domain wrappedKey must not be deleted
		expect(decrypted.wrappedKey).toBe('user-domain-wrapped-key-value-12345')
		expect(decrypted.ssn).toBe('123-45-6789')
	})

	it('Pass 3 #7: supports recipientPublicKey and recipientPrivateKey in context options', async () => {
		const isolatedProvider = new CRSAEncryptionProvider()
		const enc = await isolatedProvider.encrypt('context-key-msg', { recipientPublicKey: keyPair.publicKey })
		expect(CRSAEncryptionProvider.isEncrypted(enc)).toBe(true)

		const dec = await isolatedProvider.decrypt(enc, { recipientPrivateKey: keyPair.privateKey })
		expect(dec).toBe('context-key-msg')
	})

	it('Pass 3 #8 & #9: supports clearKeys() lifecycle and polymorphic isEncrypted()', async () => {
		const testProvider = new CRSAEncryptionProvider(keyPair.publicKey, keyPair.privateKey)
		const enc = await testProvider.encrypt({ secret: 'data' })
		expect(testProvider.isEncrypted(enc)).toBe(true)
		expect(testProvider.isEncrypted({ plain: 'text' })).toBe(false)

		testProvider.clearKeys()
		expect(testProvider.getPublicKey()).toBeUndefined()
		expect(testProvider.getPrivateKey()).toBeUndefined()
		await expect(testProvider.encrypt({ secret: 'data' })).rejects.toThrow(/No RSA public key provided/)
	})

	it('Pass 4 #1: does not double-encrypt an already encrypted field (field-level idempotency)', async () => {
		const user = { id: 10, pin: '9988' }
		const once = await provider.encrypt(user, { fields: ['pin'] })
		expect(once.pin.__encrypted).toBe(true)

		const twice = await provider.encrypt(once, { fields: ['pin'] })
		expect(twice.pin.ciphertext).toBe(once.pin.ciphertext)

		const decrypted = await provider.decrypt(twice, { fields: ['pin'] })
		expect(decrypted.pin).toBe('9988')
	})

	it('Pass 4 #9: setDefaultKey routes public and private CryptoKey instances', () => {
		const rsa = new CRSAEncryptionProvider()
		rsa.setDefaultKey(keyPair.publicKey)
		expect(rsa.getPublicKey()).toBe(keyPair.publicKey)

		rsa.setDefaultKey(keyPair.privateKey)
		expect(rsa.getPrivateKey()).toBe(keyPair.privateKey)
	})

	it('Pass 4 #8: supports PEM import and export convenience methods', async () => {
		const exportablePair = await CRSAEncryptionProvider.generateKeyPair(2048, true)
		const pubPem = await CRSAEncryptionProvider.exportPublicKeyToPEM(exportablePair.publicKey)
		const privPem = await CRSAEncryptionProvider.exportPrivateKeyToPEM(exportablePair.privateKey)

		expect(pubPem).toContain('-----BEGIN PUBLIC KEY-----')
		expect(privPem).toContain('-----BEGIN PRIVATE KEY-----')

		const importedPub = await CRSAEncryptionProvider.importPublicKeyFromPEM(pubPem)
		const importedPriv = await CRSAEncryptionProvider.importPrivateKeyFromPEM(privPem)

		const customRsa = new CRSAEncryptionProvider(importedPub, importedPriv)
		const enc = await customRsa.encrypt('pem-rsa-test')
		const dec = await customRsa.decrypt(enc)
		expect(dec).toBe('pem-rsa-test')
	})

	it('Pass 5 #11: setDefaultKey accepts an IKeyPair object', async () => {
		const rsa = new CRSAEncryptionProvider()
		rsa.setDefaultKey(keyPair)
		expect(rsa.getPublicKey()).toBe(keyPair.publicKey)
		expect(rsa.getPrivateKey()).toBe(keyPair.privateKey)

		const enc = await rsa.encrypt('keypair-test')
		const dec = await rsa.decrypt(enc)
		expect(dec).toBe('keypair-test')
	})

	it('Pass 9 #6: setDefaultKey accepts single-key containers ({ publicKey }, { recipientPublicKey }, { privateKey })', async () => {
		const rsa1 = new CRSAEncryptionProvider()
		rsa1.setDefaultKey({ publicKey: keyPair.publicKey })
		expect(rsa1.getPublicKey()).toBe(keyPair.publicKey)
		expect(rsa1.getPrivateKey()).toBeUndefined()

		const rsa2 = new CRSAEncryptionProvider()
		rsa2.setDefaultKey({ recipientPublicKey: keyPair.publicKey })
		expect(rsa2.getPublicKey()).toBe(keyPair.publicKey)

		const rsa3 = new CRSAEncryptionProvider()
		rsa3.setDefaultKey({ privateKey: keyPair.privateKey })
		expect(rsa3.getPrivateKey()).toBe(keyPair.privateKey)
		expect(rsa3.getPublicKey()).toBeUndefined()
	})

	it('Pass 9 #7: isEncrypted checks iv, and decrypt() rejects envelopes missing wrappedKey or iv with explicit errors', async () => {
		const rsa = new CRSAEncryptionProvider(keyPair.publicKey, keyPair.privateKey)

		// Envelope missing IV
		const noIv = { __encrypted: true, ciphertext: 'abc', wrappedKey: 'def' }
		expect(CRSAEncryptionProvider.isEncrypted(noIv)).toBe(false)
		expect(rsa.isEncrypted(noIv)).toBe(false)

		// Decrypting envelope missing wrappedKey
		const badEnvelopeNoWrappedKey = { __encrypted: true, ciphertext: 'abc', iv: 'def' }
		expect(await rsa.decrypt(badEnvelopeNoWrappedKey)).toBe(badEnvelopeNoWrappedKey)

		// Direct decrypt with corrupted envelope that claims to be encrypted
		const pseudoEnvelope = { __encrypted: true, ciphertext: 'abc', iv: 'def', wrappedKey: '', sharedKey: true }
		await expect(rsa.decrypt(pseudoEnvelope)).rejects.toThrow(/missing wrappedKey in envelope/)
	})

	it('Pass 10 #5: constructor unpacks key pair container object ({ publicKey, privateKey })', async () => {
		const rsaFromPair = new CRSAEncryptionProvider(keyPair)
		expect(rsaFromPair.getPublicKey()).toBe(keyPair.publicKey)
		expect(rsaFromPair.getPrivateKey()).toBe(keyPair.privateKey)

		const enc = await rsaFromPair.encrypt('pair-constructor-test')
		const dec = await rsaFromPair.decrypt(enc)
		expect(dec).toBe('pair-constructor-test')
	})

	it('Pass 11 #3: setDefaultKey(undefined) and setDefaultKey(null) gracefully clears keys', async () => {
		const tempProvider = new CRSAEncryptionProvider(keyPair)
		expect(tempProvider.getPublicKey()).toBeDefined()
		expect(tempProvider.getPrivateKey()).toBeDefined()

		tempProvider.setDefaultKey(undefined as any)
		expect(tempProvider.getPublicKey()).toBeUndefined()
		expect(tempProvider.getPrivateKey()).toBeUndefined()

		tempProvider.setDefaultKey(keyPair)
		expect(tempProvider.getPublicKey()).toBeDefined()
		tempProvider.setDefaultKey(null as any)
		expect(tempProvider.getPublicKey()).toBeUndefined()
	})

	it('Pass 12 #1: recombines separate tag property in decrypt() and decryptFields()', async () => {
		const rsa = new CRSAEncryptionProvider(keyPair.publicKey, keyPair.privateKey)
		const enc = await rsa.encrypt('separate-tag-payload')

		// Separate ciphertext and 16-byte tag (WebCrypto format puts tag at the end)
		const fullBytes = CKeyManager.fromBase64(enc.ciphertext)
		const ctBytes = fullBytes.subarray(0, fullBytes.length - 16)
		const tagBytes = fullBytes.subarray(fullBytes.length - 16)

		const separatedEnvelope = {
			...enc,
			ciphertext: CKeyManager.toBase64(ctBytes),
			tag: CKeyManager.toBase64(tagBytes)
		}
		const dec = await rsa.decrypt(separatedEnvelope)
		expect(dec).toBe('separate-tag-payload')

		// In field encryption:
		const fieldEnc = await rsa.encrypt({ secretField: 'field-with-separate-tag' }, { fields: ['secretField'] })
		const fieldFullBytes = CKeyManager.fromBase64(fieldEnc.secretField.ciphertext)
		const fieldCt = fieldFullBytes.subarray(0, fieldFullBytes.length - 16)
		const fieldTag = fieldFullBytes.subarray(fieldFullBytes.length - 16)

		fieldEnc.secretField.ciphertext = CKeyManager.toBase64(fieldCt)
		fieldEnc.secretField.tag = CKeyManager.toBase64(fieldTag)

		const fieldDec = await rsa.decrypt(fieldEnc, { fields: ['secretField'] })
		expect(fieldDec.secretField).toBe('field-with-separate-tag')
	})

	it('Pass 12 #4: supports ECMAScript explicit resource management via Symbol.dispose', async () => {
		const rsa = new CRSAEncryptionProvider(keyPair)
		expect(rsa.getPublicKey()).toBeDefined()
		expect(rsa.getPrivateKey()).toBeDefined()

		rsa[Symbol.dispose]()
		expect(rsa.getPublicKey()).toBeUndefined()
		expect(rsa.getPrivateKey()).toBeUndefined()
	})

	it('Pass 13 #4: supports ECMAScript explicit resource management via Symbol.asyncDispose', async () => {
		const rsa = new CRSAEncryptionProvider(keyPair)
		expect(rsa.getPublicKey()).toBeDefined()
		expect(rsa.getPrivateKey()).toBeDefined()

		await rsa[Symbol.asyncDispose]()
		expect(rsa.getPublicKey()).toBeUndefined()
		expect(rsa.getPrivateKey()).toBeUndefined()
	})

	it('Pass 14: strictly respects fields whitelist and leaves unlisted fields (such as identity keys) in plaintext', async () => {
		const rsa = new CRSAEncryptionProvider(keyPair)
		const userRecord = {
			id: 42,
			_id: 'mongo-id-42',
			uuid: 'abc-uuid-42',
			idKeyField: 'custom-42',
			name: 'Carol',
			surname: 'Danvers',
			bio: 'Super hero'
		}

		// Only whitelisted fields are encrypted
		const encrypted = await rsa.encrypt(userRecord, {
			fields: ['name', 'surname']
		})

		// Unlisted fields (including id, _id, uuid, custom id, bio) remain plaintext
		expect(encrypted.id).toBe(42)
		expect(encrypted._id).toBe('mongo-id-42')
		expect(encrypted.uuid).toBe('abc-uuid-42')
		expect(encrypted.idKeyField).toBe('custom-42')
		expect(encrypted.bio).toBe('Super hero')

		// Only name and surname are encrypted
		expect(encrypted.name.__encrypted).toBe(true)
		expect(encrypted.surname.__encrypted).toBe(true)

		const decrypted = await rsa.decrypt(encrypted, {
			fields: ['name', 'surname']
		})

		expect(decrypted.id).toBe(42)
		expect(decrypted.name).toBe('Carol')
		expect(decrypted.surname).toBe('Danvers')
		expect(decrypted.bio).toBe('Super hero')
	})

	it('multi-key record decryption: decrypts record containing fields encrypted under distinct wrapped keys', async () => {
		// Field A encrypted individually (creates wrappedKey A)
		const encFieldA = await provider.encryptField('secret-A', { recordId: 77, fieldName: 'fieldA' })
		// Field B encrypted individually (creates wrappedKey B)
		const encFieldB = await provider.encryptField('secret-B', { recordId: 77, fieldName: 'fieldB' })

		expect(encFieldA.wrappedKey).toBeDefined()
		expect(encFieldB.wrappedKey).toBeDefined()
		expect(encFieldA.wrappedKey).not.toBe(encFieldB.wrappedKey)

		const recordWithDistinctKeys = {
			id: 77,
			fieldA: encFieldA,
			fieldB: encFieldB
		}

		const decrypted = await provider.decrypt(recordWithDistinctKeys, { fields: ['fieldA', 'fieldB'] })
		expect(decrypted.id).toBe(77)
		expect(decrypted.fieldA).toBe('secret-A')
		expect(decrypted.fieldB).toBe('secret-B')
	})

	it('DX: validates keys in setPublicKey and setPrivateKey with clear errors', async () => {
		expect(() => provider.setPublicKey(keyPair.privateKey)).toThrow(/expected a 'public' RSA-OAEP CryptoKey/)
		expect(() => provider.setPrivateKey(keyPair.publicKey)).toThrow(/expected a 'private' RSA-OAEP CryptoKey/)
	})

	it('Security: prevents prototype pollution during field encryption and decryption', async () => {
		const payload = {
			id: 1,
			__proto__: { polluted: true } as any,
			secret: 'hidden'
		}
		const encrypted = await provider.encrypt(payload, { fields: ['secret'] })
		expect((Object.prototype as any).polluted).toBeUndefined()

		const decrypted = await provider.decrypt(encrypted, { fields: ['secret'] })
		expect(decrypted.secret).toBe('hidden')
		expect((Object.prototype as any).polluted).toBeUndefined()
	})

	describe('BUG-069: strict mode, allowedKids, and AAD enforcement', () => {
		it('enforces allowedKids in strict mode and rejects unauthorized kid', async () => {
			const enc = await provider.encryptValue('confidential-rsa', { kid: 'key-unauthorized' })
			expect(enc.kid).toBe('key-unauthorized')

			await expect(
				provider.decryptValue(enc, {
					strict: true,
					allowedKids: ['key-authorized-only']
				})
			).rejects.toThrow(/Unauthorized key: kid 'key-unauthorized' is not in allowedKids/)
		})

		it('enforces allowedKids in strict mode and rejects missing kid in envelope', async () => {
			const enc = await provider.encryptValue('confidential-rsa')
			expect(enc.kid).toBeUndefined()

			await expect(
				provider.decryptValue(enc, {
					strict: true,
					allowedKids: ['key-v1']
				})
			).rejects.toThrow(/Unauthorized key: missing kid in envelope while allowedKids is enforced under strict mode/)
		})

		it('binds and verifies AAD in hybrid AES-GCM decryption; rejects modified AAD', async () => {
			const enc = await provider.encryptValue('confidential-data', { aad: 'tenant-42', strict: true })
			expect(enc.aad).toBe(true)

			// Correct AAD succeeds
			const dec = await provider.decryptValue(enc, { aad: 'tenant-42', strict: true })
			expect(dec).toBe('confidential-data')

			// Modified AAD rejects
			await expect(
				provider.decryptValue(enc, { aad: 'tenant-99', strict: true })
			).rejects.toThrow(/Decryption failed/)

			// Missing AAD rejects
			await expect(
				provider.decryptValue(enc, { strict: true })
			).rejects.toThrow(/Payload requires Authenticated Additional Data/)
		})
	})
})



