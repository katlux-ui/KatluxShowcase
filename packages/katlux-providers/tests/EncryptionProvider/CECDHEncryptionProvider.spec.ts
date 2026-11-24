import { describe, it, expect } from 'vitest'
import { CECDHEncryptionProvider } from '../../services/EncryptionProvider/CECDHEncryptionProvider'
import { CKeyManager } from '../../services/EncryptionProvider/CKeyManager'
import type { IKeyPair } from '../../services/EncryptionProvider/types'

describe('CECDHEncryptionProvider', () => {
	let recipientPair: IKeyPair
	let provider: CECDHEncryptionProvider

	it('generates an ECDH P-256 keypair', async () => {
		recipientPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
		expect(recipientPair.publicKey).toBeDefined()
		expect(recipientPair.privateKey).toBeDefined()
		expect(recipientPair.publicKey.algorithm.name).toBe('ECDH')
		expect(recipientPair.privateKey.extractable).toBe(false)

		provider = new CECDHEncryptionProvider(recipientPair.publicKey, recipientPair.privateKey, 'P-256')
	})

	it('encrypts with recipient public key and decrypts with recipient private key', async () => {
		const text = 'Confidential message using ECDH key agreement'
		const encrypted = await provider.encrypt(text)

		expect(encrypted.__encrypted).toBe(true)
		expect(encrypted.alg).toBe('ECDH-P-256+AES-GCM-256')
		expect(typeof encrypted.ciphertext).toBe('string')
		expect(typeof encrypted.iv).toBe('string')
		expect(typeof encrypted.epk).toBe('object')
		expect(encrypted.epk.kty).toBe('EC')
		expect(encrypted.epk.crv).toBe('P-256')

		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toBe(text)
	})

	it('generates a fresh ephemeral keypair per encryption call (forward secrecy)', async () => {
		const text = 'Same message twice'
		const enc1 = await provider.encrypt(text)
		const enc2 = await provider.encrypt(text)

		// Ciphertexts and ephemeral public keys are completely different
		expect(enc1.ciphertext).not.toBe(enc2.ciphertext)
		expect(enc1.epk.x).not.toBe(enc2.epk.x)
		expect(enc1.epk.y).not.toBe(enc2.epk.y)

		expect(await provider.decrypt(enc1)).toBe(text)
		expect(await provider.decrypt(enc2)).toBe(text)
	})

	it('encrypts complex objects and arrays', async () => {
		const data = {
			userId: 'usr_77',
			roles: ['accountant', 'auditor'],
			balance: 99402.12
		}

		const encrypted = await provider.encrypt(data)
		const decrypted = await provider.decrypt(encrypted)
		expect(decrypted).toEqual(data)
	})

	it('fails decryption with wrong recipient private key', async () => {
		const otherPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
		const wrongProvider = new CECDHEncryptionProvider(otherPair.publicKey, otherPair.privateKey)

		const encrypted = await provider.encrypt('Secret data')
		await expect(wrongProvider.decrypt(encrypted)).rejects.toThrow(/Decryption failed/)
	})

	it('supports curves P-256, P-384, and P-521', async () => {
		const curves: Array<'P-256' | 'P-384' | 'P-521'> = ['P-256', 'P-384', 'P-521']

		for (const curve of curves) {
			const pair = await CECDHEncryptionProvider.generateKeyPair(curve)
			const p = new CECDHEncryptionProvider(pair.publicKey, pair.privateKey, curve)

			const message = `Hello from curve ${curve}`
			const enc = await p.encrypt(message)
			expect(enc.alg).toBe(`ECDH-${curve}+AES-GCM-256`)
			expect(enc.epk.crv).toBe(curve)

			const dec = await p.decrypt(enc)
			expect(dec).toBe(message)
		}
	})

	it('exports and imports ECDH keys via JWK', async () => {
		const exportablePair = await CECDHEncryptionProvider.generateKeyPair('P-256', true)
		expect(exportablePair.privateKey.extractable).toBe(true)

		const pubJwk = await CECDHEncryptionProvider.exportPublicKey(exportablePair.publicKey)
		const privJwk = await CECDHEncryptionProvider.exportPrivateKey(exportablePair.privateKey)

		const importedPub = await CECDHEncryptionProvider.importPublicKey(pubJwk)
		const importedPriv = await CECDHEncryptionProvider.importPrivateKey(privJwk)

		const p = new CECDHEncryptionProvider(importedPub, importedPriv)
		const enc = await p.encrypt('JWK ECDH roundtrip')
		const dec = await p.decrypt(enc)
		expect(dec).toBe('JWK ECDH roundtrip')
	})

	it('supports field-level encryption with ECDH', async () => {
		const doc = {
			id: 1,
			title: 'Annual Report',
			secretNote: 'Confidential merger details'
		}

		const enc = await provider.encrypt(doc, { fields: ['secretNote'] })
		expect(enc.id).toBe(1)
		expect(enc.title).toBe('Annual Report')
		expect(enc.secretNote.__encrypted).toBe(true)
		expect(enc.secretNote.epk).toBeDefined()

		const dec = await provider.decrypt(enc, { fields: ['secretNote'] })
		expect(dec).toEqual(doc)
	})

	it('handles falsy values (0, false, empty string)', async () => {
		expect(await provider.decrypt(await provider.encrypt(0))).toBe(0)
		expect(await provider.decrypt(await provider.encrypt(false))).toBe(false)
		expect(await provider.decrypt(await provider.encrypt(''))).toBe('')
	})

	it('throws descriptive error when setDefaultKey() is called', () => {
		expect(() => provider.setDefaultKey('any-key')).toThrow(/setDefaultKey\(\) is not applicable/)
	})

	it('supports field-level encryption with P-384 curve', async () => {
		const pair384 = await CECDHEncryptionProvider.generateKeyPair('P-384')
		const p384 = new CECDHEncryptionProvider(pair384.publicKey, pair384.privateKey, 'P-384')
		const data = { id: 2, secret: 'p384-secret-field' }
		const enc = await p384.encrypt(data, { fields: ['secret'] })
		expect(enc.secret.__encrypted).toBe(true)
		expect(enc.secret.epk.crv).toBe('P-384')
		const dec = await p384.decrypt(enc, { fields: ['secret'] })
		expect(dec).toEqual(data)
	})

	it('Fix #7: rethrows SyntaxError unwrapped when decrypted ECDH payload is invalid JSON', async () => {
		const subtle = (globalThis as any).crypto.subtle
		const enc = new TextEncoder()
		const ephPair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveKey', 'deriveBits'])
		const sharedSecret = await subtle.deriveBits(
			{ name: 'ECDH', public: recipientPair.publicKey },
			ephPair.privateKey,
			256
		)
		const hkdfBase = await subtle.importKey('raw', sharedSecret, 'HKDF', false, ['deriveKey'])
		const dataKey = await subtle.deriveKey(
			{ name: 'HKDF', salt: new Uint8Array(16), info: enc.encode('katlux-ecdh-aes-gcm'), hash: 'SHA-256' },
			hkdfBase,
			{ name: 'AES-GCM', length: 256 },
			false,
			['encrypt']
		)
		const iv = (globalThis as any).crypto.getRandomValues(new Uint8Array(12))
		const ciphertext = await subtle.encrypt({ name: 'AES-GCM', iv }, dataKey, enc.encode('{ malformed json: '))
		const epkJwk = await subtle.exportKey('jwk', ephPair.publicKey)

		const envelope = {
			__encrypted: true,
			ciphertext: Buffer.from(ciphertext).toString('base64'),
			iv: Buffer.from(iv).toString('base64'),
			epk: epkJwk,
			alg: 'ECDH-ES+AES-GCM-256'
		}

		await expect(provider.decrypt(envelope)).rejects.toThrow(SyntaxError)
	})

	it('Pass 3 #8 & #9: supports clearKeys() lifecycle and polymorphic isEncrypted()', async () => {
		const testProvider = new CECDHEncryptionProvider(recipientPair.publicKey, recipientPair.privateKey)
		const enc = await testProvider.encrypt('ecdh-lifecycle-secret')
		expect(testProvider.isEncrypted(enc)).toBe(true)
		expect(testProvider.isEncrypted('plain text')).toBe(false)

		testProvider.clearKeys()
		expect(testProvider.getRecipientPublicKey()).toBeUndefined()
		expect(testProvider.getRecipientPrivateKey()).toBeUndefined()
		await expect(testProvider.encrypt('secret')).rejects.toThrow(/No recipient ECDH public key provided/)
	})

	it('Pass 3: rejects invalid curve with descriptive error', async () => {
		await expect(
			provider.encrypt('test', { curve: 'invalid-curve' as any })
		).rejects.toThrow(/Unsupported curve/)
	})

	it('Pass 4 #1: does not double-encrypt an already encrypted field (field-level idempotency)', async () => {
		const user = { id: 20, apiKey: 'live_sk_secret_123' }
		const once = await provider.encrypt(user, { fields: ['apiKey'] })
		expect(once.apiKey.__encrypted).toBe(true)

		const twice = await provider.encrypt(once, { fields: ['apiKey'] })
		expect(twice.apiKey.ciphertext).toBe(once.apiKey.ciphertext)

		const decrypted = await provider.decrypt(twice, { fields: ['apiKey'] })
		expect(decrypted.apiKey).toBe('live_sk_secret_123')
	})

	it('Pass 4 #9: setDefaultKey routes public and private CryptoKey instances', () => {
		const ecdh = new CECDHEncryptionProvider()
		ecdh.setDefaultKey(recipientPair.publicKey)
		expect(ecdh.getRecipientPublicKey()).toBe(recipientPair.publicKey)

		ecdh.setDefaultKey(recipientPair.privateKey)
		expect(ecdh.getRecipientPrivateKey()).toBe(recipientPair.privateKey)
	})

	it('Pass 4 #8: supports PEM import and export convenience methods', async () => {
		const exportablePair = await CECDHEncryptionProvider.generateKeyPair('P-256', true)
		const pubPem = await CECDHEncryptionProvider.exportPublicKeyToPEM(exportablePair.publicKey)
		const privPem = await CECDHEncryptionProvider.exportPrivateKeyToPEM(exportablePair.privateKey)

		expect(pubPem).toContain('-----BEGIN PUBLIC KEY-----')
		expect(privPem).toContain('-----BEGIN PRIVATE KEY-----')

		const importedPub = await CECDHEncryptionProvider.importPublicKeyFromPEM(pubPem, 'P-256')
		const importedPriv = await CECDHEncryptionProvider.importPrivateKeyFromPEM(privPem, 'P-256')

		const customEcdh = new CECDHEncryptionProvider(importedPub, importedPriv)
		const enc = await customEcdh.encrypt('pem-ecdh-test')
		const dec = await customEcdh.decrypt(enc)
		expect(dec).toBe('pem-ecdh-test')
	})

	it('Pass 5 #11: setDefaultKey accepts an IKeyPair object', async () => {
		const ecdh = new CECDHEncryptionProvider()
		ecdh.setDefaultKey(recipientPair)
		expect(ecdh.getRecipientPublicKey()).toBe(recipientPair.publicKey)
		expect(ecdh.getRecipientPrivateKey()).toBe(recipientPair.privateKey)

		const enc = await ecdh.encrypt('keypair-ecdh-test')
		const dec = await ecdh.decrypt(enc)
		expect(dec).toBe('keypair-ecdh-test')
	})

	it('Pass 5 #13: respects custom options.info for HKDF domain separation', async () => {
		const data = 'custom-info-msg'
		const enc = await provider.encrypt(data, { info: 'tenant-domain-1' })
		const dec = await provider.decrypt(enc, { info: 'tenant-domain-1' })
		expect(dec).toBe(data)

		// Mismatched domain separation info must fail decryption
		await expect(provider.decrypt(enc, { info: 'tenant-domain-2' })).rejects.toThrow(/Decryption failed/)
	})

	it('Pass 5 #9: field-level encryption executes efficiently with shared DEK and epk', async () => {
		const account = {
			id: 101,
			balance: 50000,
			secretNote: 'Audit note',
			taxId: 'TX-9988'
		}

		const enc = await provider.encrypt(account, { fields: ['secretNote', 'taxId'] })
		expect(enc.id).toBe(101)
		expect(enc.balance).toBe(50000)
		expect(enc.secretNote.__encrypted).toBe(true)
		expect(enc.taxId.__encrypted).toBe(true)
		// Both fields share the same ephemeral public key from the single record-level derivation
		expect(enc.secretNote.epk.x).toBe(enc.taxId.epk.x)
		expect(enc.secretNote.epk.y).toBe(enc.taxId.epk.y)
		// Unique IV per field
		expect(enc.secretNote.iv).not.toBe(enc.taxId.iv)

		const dec = await provider.decrypt(enc, { fields: ['secretNote', 'taxId'] })
		expect(dec).toEqual(account)
	})

	it('Pass 6 #3: decryptFields handles fields with different salts without cache collision', async () => {
		const objA = await provider.encrypt({ fieldA: 'alpha' }, { fields: ['fieldA'] })
		const objB = await provider.encrypt({ fieldB: 'beta' }, { fields: ['fieldB'] })

		// Combine fields encrypted with different salts into a single object
		const combined = {
			fieldA: objA.fieldA,
			fieldB: objB.fieldB
		}
		expect(combined.fieldA.salt).not.toBe(combined.fieldB.salt)

		const decrypted = await provider.decrypt(combined, { fields: ['fieldA', 'fieldB'] })
		expect(decrypted.fieldA).toBe('alpha')
		expect(decrypted.fieldB).toBe('beta')
	})

	it('Pass 9 #6: setDefaultKey accepts single-key containers ({ recipientPublicKey }, { publicKey })', async () => {
		const ecdh1 = new CECDHEncryptionProvider()
		ecdh1.setDefaultKey({ recipientPublicKey: recipientPair.publicKey })
		expect(ecdh1.getRecipientPublicKey()).toBe(recipientPair.publicKey)
		expect(ecdh1.getRecipientPrivateKey()).toBeUndefined()

		const ecdh2 = new CECDHEncryptionProvider()
		ecdh2.setDefaultKey({ publicKey: recipientPair.publicKey })
		expect(ecdh2.getRecipientPublicKey()).toBe(recipientPair.publicKey)

		const ecdh3 = new CECDHEncryptionProvider()
		ecdh3.setDefaultKey({ privateKey: recipientPair.privateKey })
		expect(ecdh3.getRecipientPrivateKey()).toBe(recipientPair.privateKey)
		expect(ecdh3.getRecipientPublicKey()).toBeUndefined()
	})

	it('Pass 9 #7: isEncrypted checks iv and rejects null epk, and decrypt() rejects invalid envelopes', async () => {
		const ecdh = new CECDHEncryptionProvider(recipientPair.publicKey, recipientPair.privateKey)

		// Envelope with null epk
		const nullEpk = { __encrypted: true, ciphertext: 'abc', iv: 'def', epk: null }
		expect(CECDHEncryptionProvider.isEncrypted(nullEpk)).toBe(false)
		expect(ecdh.isEncrypted(nullEpk)).toBe(false)

		// Envelope missing iv
		const noIv = { __encrypted: true, ciphertext: 'abc', epk: { kty: 'EC' } }
		expect(CECDHEncryptionProvider.isEncrypted(noIv)).toBe(false)
		expect(ecdh.isEncrypted(noIv)).toBe(false)

		// Decrypting non-encrypted payload returns it directly
		await expect(ecdh.decrypt(nullEpk)).resolves.toBe(nullEpk)

		// Envelope claiming to be encrypted but corrupted
		const badEnvelope = { __encrypted: true, ciphertext: 'abc', iv: '', epk: { kty: 'EC', crv: 'P-256' }, alg: 'ECDH-P-256+AES-GCM-256' }
		await expect(ecdh.decrypt(badEnvelope)).rejects.toThrow(/missing IV in envelope/)
	})

	it('Pass 10 #5: constructor unpacks key pair container object ({ recipientPublicKey, recipientPrivateKey })', async () => {
		const ecdhFromPair = new CECDHEncryptionProvider(recipientPair)
		expect(ecdhFromPair.getRecipientPublicKey()).toBe(recipientPair.publicKey)
		expect(ecdhFromPair.getRecipientPrivateKey()).toBe(recipientPair.privateKey)

		const enc = await ecdhFromPair.encrypt('ecdh-pair-constructor')
		const dec = await ecdhFromPair.decrypt(enc)
		expect(dec).toBe('ecdh-pair-constructor')
	})

	it('Pass 10 #2: HKDF supports binary Uint8Array info context', async () => {
		const infoA = new Uint8Array([1, 3, 5, 7])
		const infoB = new Uint8Array([2, 4, 6, 8])

		const enc = await provider.encrypt('binary-ecdh-info', { info: infoA })
		expect(await provider.decrypt(enc, { info: infoA })).toBe('binary-ecdh-info')
		await expect(provider.decrypt(enc, { info: infoB })).rejects.toThrow(/Decryption failed/)
	})

	it('Pass 11 #3: setDefaultKey(undefined) and setDefaultKey(null) gracefully clears keys', async () => {
		const tempProvider = new CECDHEncryptionProvider(recipientPair)
		expect(tempProvider.getRecipientPublicKey()).toBeDefined()
		expect(tempProvider.getRecipientPrivateKey()).toBeDefined()

		tempProvider.setDefaultKey(undefined as any)
		expect(tempProvider.getRecipientPublicKey()).toBeUndefined()
		expect(tempProvider.getRecipientPrivateKey()).toBeUndefined()

		tempProvider.setDefaultKey(recipientPair)
		expect(tempProvider.getRecipientPublicKey()).toBeDefined()
		tempProvider.setDefaultKey(null as any)
		expect(tempProvider.getRecipientPublicKey()).toBeUndefined()
	})

	it('Pass 11 #1: decryptFields maintains curve isolation during batch field decryption', async () => {
		const p256Pair = await CECDHEncryptionProvider.generateKeyPair('P-256')
		const p256Provider = new CECDHEncryptionProvider(p256Pair, undefined, 'P-256')

		const payload = {
			fieldA: 'sensitive A',
			fieldB: 'sensitive B'
		}
		const encRecord = await p256Provider.encrypt(payload, { fields: ['fieldA', 'fieldB'] })
		const decRecord = await p256Provider.decrypt(encRecord, { fields: ['fieldA', 'fieldB'] })
		expect(decRecord.fieldA).toBe('sensitive A')
		expect(decRecord.fieldB).toBe('sensitive B')
	})

	it('Pass 12 #1: recombines separate tag property in decrypt() and decryptFields()', async () => {
		const enc = await provider.encrypt('ecdh-separate-tag-payload')

		const fullBytes = CKeyManager.fromBase64(enc.ciphertext)
		const ctBytes = fullBytes.subarray(0, fullBytes.length - 16)
		const tagBytes = fullBytes.subarray(fullBytes.length - 16)

		const separatedEnvelope = {
			...enc,
			ciphertext: CKeyManager.toBase64(ctBytes),
			tag: CKeyManager.toBase64(tagBytes)
		}
		const dec = await provider.decrypt(separatedEnvelope)
		expect(dec).toBe('ecdh-separate-tag-payload')

		// Field-level decryption with separate tag
		const fieldEnc = await provider.encrypt({ testProp: 'field-value' }, { fields: ['testProp'] })
		const fieldFullBytes = CKeyManager.fromBase64(fieldEnc.testProp.ciphertext)
		const fieldCt = fieldFullBytes.subarray(0, fieldFullBytes.length - 16)
		const fieldTag = fieldFullBytes.subarray(fieldFullBytes.length - 16)

		fieldEnc.testProp.ciphertext = CKeyManager.toBase64(fieldCt)
		fieldEnc.testProp.tag = CKeyManager.toBase64(fieldTag)

		const fieldDec = await provider.decrypt(fieldEnc, { fields: ['testProp'] })
		expect(fieldDec.testProp).toBe('field-value')
	})

	it('Pass 12 #4: supports ECMAScript explicit resource management via Symbol.dispose', async () => {
		const tempProvider = new CECDHEncryptionProvider(recipientPair)
		expect(tempProvider.getRecipientPublicKey()).toBeDefined()
		expect(tempProvider.getRecipientPrivateKey()).toBeDefined()

		tempProvider[Symbol.dispose]()
		expect(tempProvider.getRecipientPublicKey()).toBeUndefined()
		expect(tempProvider.getRecipientPrivateKey()).toBeUndefined()
	})

	it('Pass 13 #4: supports ECMAScript explicit resource management via Symbol.asyncDispose', async () => {
		const tempProvider = new CECDHEncryptionProvider(recipientPair)
		expect(tempProvider.getRecipientPublicKey()).toBeDefined()
		expect(tempProvider.getRecipientPrivateKey()).toBeDefined()

		await tempProvider[Symbol.asyncDispose]()
		expect(tempProvider.getRecipientPublicKey()).toBeUndefined()
		expect(tempProvider.getRecipientPrivateKey()).toBeUndefined()
	})

	it('Pass 14: strictly respects fields whitelist and leaves unlisted fields (such as identity keys) in plaintext', async () => {
		const userRecord = {
			id: 77,
			_id: 'mongo-id-77',
			uuid: 'abc-uuid-77',
			customId: 'custom-77',
			name: 'Diana',
			surname: 'Prince',
			status: 'active'
		}

		// Only whitelisted fields are encrypted
		const encrypted = await provider.encrypt(userRecord, {
			fields: ['name', 'surname']
		})

		// Unlisted fields (including id, _id, uuid, customId, status) remain plaintext
		expect(encrypted.id).toBe(77)
		expect(encrypted._id).toBe('mongo-id-77')
		expect(encrypted.uuid).toBe('abc-uuid-77')
		expect(encrypted.customId).toBe('custom-77')
		expect(encrypted.status).toBe('active')

		// Only name and surname are encrypted
		expect(encrypted.name.__encrypted).toBe(true)
		expect(encrypted.surname.__encrypted).toBe(true)

		const decrypted = await provider.decrypt(encrypted, {
			fields: ['name', 'surname']
		})

		expect(decrypted.id).toBe(77)
		expect(decrypted.name).toBe('Diana')
		expect(decrypted.surname).toBe('Prince')
		expect(decrypted.status).toBe('active')
	})

	it('DX: validates keys in setRecipientPublicKey and setRecipientPrivateKey with clear errors', async () => {
		expect(() => provider.setRecipientPublicKey(recipientPair.privateKey)).toThrow(/expected a 'public' ECDH CryptoKey/)
		expect(() => provider.setRecipientPrivateKey(recipientPair.publicKey)).toThrow(/expected a 'private' ECDH CryptoKey/)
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
			const enc = await provider.encryptValue('confidential-ecdh', { kid: 'key-unauthorized' })
			expect(enc.kid).toBe('key-unauthorized')

			await expect(
				provider.decryptValue(enc, {
					strict: true,
					allowedKids: ['key-authorized-only']
				})
			).rejects.toThrow(/Unauthorized key: kid 'key-unauthorized' is not in allowedKids/)
		})

		it('enforces allowedKids in strict mode and rejects missing kid in envelope', async () => {
			const enc = await provider.encryptValue('confidential-ecdh')
			expect(enc.kid).toBeUndefined()

			await expect(
				provider.decryptValue(enc, {
					strict: true,
					allowedKids: ['key-v1']
				})
			).rejects.toThrow(/Unauthorized key: missing kid in envelope while allowedKids is enforced under strict mode/)
		})

		it('binds and verifies AAD in ECDH AES-GCM decryption; rejects modified AAD', async () => {
			const enc = await provider.encryptValue('confidential-ecdh-data', { aad: 'tenant-ecdh-1', strict: true })
			expect(enc.aad).toBe(true)

			// Correct AAD succeeds
			const dec = await provider.decryptValue(enc, { aad: 'tenant-ecdh-1', strict: true })
			expect(dec).toBe('confidential-ecdh-data')

			// Modified AAD rejects
			await expect(
				provider.decryptValue(enc, { aad: 'tenant-ecdh-2', strict: true })
			).rejects.toThrow(/Decryption failed/)

			// Missing AAD rejects
			await expect(
				provider.decryptValue(enc, { strict: true })
			).rejects.toThrow(/Payload requires Authenticated Additional Data/)
		})
	})
})



