import { describe, it, expect, vi } from 'vitest'
import * as crypto from 'node:crypto'
import { createEncryptionProvider } from '../../services/EncryptionProvider/encryptionFactory'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '../../services/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CNodeCryptoEncryptionProvider } from '../../services/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CRSAEncryptionProvider } from '../../services/EncryptionProvider/CRSAEncryptionProvider'
import { CECDHEncryptionProvider } from '../../services/EncryptionProvider/CECDHEncryptionProvider'
import { bindFieldAad } from '../../services/EncryptionProvider/encryptionHelpers'
import { buildAadString } from '../../services/EncryptionProvider/reencrypt/reencryptKeyring'
import { reencryptBatch } from '../../services/EncryptionProvider/reencrypt/reencryptBatch'
import { CKeyManager } from '../../services/EncryptionProvider/CKeyManager'
import { encryptBlob, decryptBlob } from '../../services/EncryptionProvider/CWebCryptoStreamCipher'
import { getSubtleCrypto } from '../../services/EncryptionProvider/cryptoUtils'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import type { IEncryptedPayload } from '../../services/EncryptionProvider/types'

describe('BUG-097: Cryptographic Provider Hardening', () => {
	describe('1. RSA & ECDH Factory Forwarding, Keyring Lookup & onDecryptError (AC 0 & 1)', () => {
		it('forwards keys, activeKid, kid/keyId, allowedKids, and allowedAlgorithms to CRSAEncryptionProvider via createEncryptionProvider', async () => {
			const pair1 = await CRSAEncryptionProvider.generateKeyPair(2048)
			const pair2 = await CRSAEncryptionProvider.generateKeyPair(2048)

			const providerV1 = createEncryptionProvider({
				algorithm: 'RSA-OAEP',
				keys: { k1: pair1, k2: pair2 },
				activeKid: 'k1',
				allowedKids: ['k1', 'k2'],
				allowedAlgorithms: ['RSA-OAEP-2048+AES-GCM-256']
			})

			const envV1 = await providerV1.encrypt({ secret: 'rsa-v1' })
			expect(envV1.kid).toBe('k1')

			// Explicit kid/keyId override when no activeKid is set
			const providerKeyId = createEncryptionProvider({
				algorithm: 'RSA-OAEP',
				publicKey: pair1.publicKey,
				privateKey: pair1.privateKey,
				keyId: 'legacy-rsa-id'
			})
			const envLegacy = await providerKeyId.encrypt('hello')
			expect(envLegacy.kid).toBe('legacy-rsa-id')

			// Rotated provider with activeKid: k2 still decrypts k1 via keys['k1']
			const providerV2 = createEncryptionProvider({
				algorithm: 'RSA-OAEP',
				keys: { k1: pair1, k2: pair2 },
				activeKid: 'k2',
				allowedKids: ['k1', 'k2'],
				allowedAlgorithms: ['RSA-OAEP-2048+AES-GCM-256']
			})
			const envV2 = await providerV2.encrypt({ secret: 'rsa-v2' })
			expect(envV2.kid).toBe('k2')

			expect(await providerV2.decrypt(envV1, { strict: true })).toEqual({ secret: 'rsa-v1' })
			expect(await providerV2.decrypt(envV2, { strict: true })).toEqual({ secret: 'rsa-v2' })

			// Field-level mixed-kid decryption in CRSAEncryptionProvider
			const f1 = await providerV1.encryptField!('val-1', { recordId: 10, fieldName: 'a' })
			const f2 = await providerV2.encryptField!('val-2', { recordId: 10, fieldName: 'b' })
			const decRec = await providerV2.decrypt({ id: 10, a: f1, b: f2 }, { fields: ['a', 'b'], strict: true })
			expect(decRec.a).toBe('val-1')
			expect(decRec.b).toBe('val-2')

			// Retiring k1 from allowedKids rejects k1 envelopes; allowedAlgorithms rejects disallowed algorithm
			const retiredKidProvider = createEncryptionProvider({
				algorithm: 'RSA-OAEP',
				keys: { k1: pair1, k2: pair2 },
				activeKid: 'k2',
				allowedKids: ['k2'],
				allowedAlgorithms: ['RSA-OAEP-2048+AES-GCM-256']
			})
			await expect(retiredKidProvider.decrypt(envV1)).rejects.toThrow(/Unauthorized key: kid 'k1' is not in allowedKids/)

			const restrictedAlgProvider = createEncryptionProvider({
				algorithm: 'RSA-OAEP',
				keys: { k1: pair1, k2: pair2 },
				activeKid: 'k2',
				allowedKids: ['k1', 'k2'],
				allowedAlgorithms: ['RSA-OAEP-4096+AES-GCM-256']
			})
			await expect(restrictedAlgProvider.decrypt(envV2)).rejects.toThrow(/Algorithm mismatch/)
		})

		it('forwards keys, activeKid, kid/keyId, allowedKids, and allowedAlgorithms to CECDHEncryptionProvider via createEncryptionProvider', async () => {
			const pair1 = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const pair2 = await CECDHEncryptionProvider.generateKeyPair('P-384')

			const providerV1 = createEncryptionProvider({
				algorithm: 'ECDH',
				keys: { k1: (async () => pair1) as any, k2: pair2 },
				activeKid: 'k1',
				allowedKids: ['k1', 'k2'],
				allowedAlgorithms: ['ECDH-P-256+AES-GCM-256', 'ECDH-P-384+AES-GCM-256']
			})

			const envV1 = await providerV1.encrypt({ secret: 'ecdh-v1' })
			expect(envV1.kid).toBe('k1')
			expect(envV1.alg).toBe('ECDH-P-256+AES-GCM-256')

			const providerKeyId = createEncryptionProvider({
				algorithm: 'ECDH',
				recipientPublicKey: pair1.publicKey,
				recipientPrivateKey: pair1.privateKey,
				keyId: 'legacy-ecdh-id'
			})
			expect((await providerKeyId.encrypt('hi')).kid).toBe('legacy-ecdh-id')

			const providerV2 = createEncryptionProvider({
				algorithm: 'ECDH',
				keys: { k1: pair1, k2: pair2 },
				activeKid: 'k2',
				allowedKids: ['k1', 'k2'],
				allowedAlgorithms: ['ECDH-P-256+AES-GCM-256', 'ECDH-P-384+AES-GCM-256']
			})
			const envV2 = await providerV2.encrypt({ secret: 'ecdh-v2' })
			expect(envV2.kid).toBe('k2')
			expect(envV2.alg).toBe('ECDH-P-384+AES-GCM-256')

			expect(await providerV2.decrypt(envV1, { strict: true })).toEqual({ secret: 'ecdh-v1' })
			expect(await providerV2.decrypt(envV2, { strict: true })).toEqual({ secret: 'ecdh-v2' })

			// Mixed-kid record field decryption
			const f1 = await providerV1.encryptField!('val-1', { recordId: 5, fieldName: 'a' })
			const f2 = await providerV2.encryptField!('val-2', { recordId: 5, fieldName: 'b' })
			const decRec = await providerV2.decrypt({ id: 5, a: f1, b: f2 }, { fields: ['a', 'b'], strict: true })
			expect(decRec.a).toBe('val-1')
			expect(decRec.b).toBe('val-2')

			// Unauthorized kid & algorithm rejection
			const restricted = createEncryptionProvider({
				algorithm: 'ECDH',
				keys: { k1: pair1, k2: pair2 },
				activeKid: 'k2',
				allowedKids: ['k2'],
				allowedAlgorithms: ['ECDH-P-256+AES-GCM-256', 'ECDH-P-384+AES-GCM-256']
			})
			await expect(restricted.decrypt(envV1)).rejects.toThrow(/Unauthorized key: kid 'k1' is not in allowedKids/)

			const restrictedAlg = createEncryptionProvider({
				algorithm: 'ECDH',
				keys: { k1: pair1, k2: pair2 },
				activeKid: 'k2',
				allowedKids: ['k1', 'k2'],
				allowedAlgorithms: ['ECDH-P-384+AES-GCM-256']
			})
			await expect(restrictedAlg.decrypt(envV1)).rejects.toThrow(/Algorithm mismatch/)
		})

		it('routes metadata and field decryption errors through _handleDecryptError in RSA and ECDH', async () => {
			const rsaPair1 = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsaPair2 = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsa1 = new CRSAEncryptionProvider(rsaPair1)
			const rsa2 = new CRSAEncryptionProvider(rsaPair2)

			const badRsaRec = {
				id: 1,
				good: await rsa1.encryptField('ok', { recordId: 1, fieldName: 'good' }),
				wrongKey: await rsa2.encryptField('nope', { recordId: 1, fieldName: 'wrongKey' }),
				badKid: await rsa1.encryptField('nope2', { recordId: 1, fieldName: 'badKid', kid: 'forbidden' })
			}

			const rsaErrors: any[] = []
			const decRsa = await rsa1.decrypt(badRsaRec, {
				fields: ['good', 'wrongKey', 'badKid'],
				allowedKids: ['allowed-only'],
				onDecryptError: (info) => {
					rsaErrors.push(info.field)
					return `[ERR:${info.field}]`
				}
			})
			expect(decRsa.good).toBe('ok')
			expect(decRsa.__decryptErrors.wrongKey).toBeInstanceOf(Error)
			expect(decRsa.__decryptErrors.badKid).toBeInstanceOf(Error)
			expect(rsaErrors).toContain('wrongKey')
			expect(rsaErrors).toContain('badKid')

			// Array single-envelope onDecryptError in RSA
			const arrRsa = await rsa1.decrypt([badRsaRec.wrongKey], {
				onDecryptError: (info) => `fallback-${info.index}`
			})
			expect(arrRsa).toEqual(['fallback-0'])

			// ECDH _handleDecryptError parity
			const ecdhPair1 = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const ecdhPair2 = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const ecdh1 = new CECDHEncryptionProvider(ecdhPair1)
			const ecdh2 = new CECDHEncryptionProvider(ecdhPair2)

			const badEcdhRec = {
				id: 2,
				good: await ecdh1.encryptField('ecdh-ok', { recordId: 2, fieldName: 'good' }),
				wrongKey: await ecdh2.encryptField('nope', { recordId: 2, fieldName: 'wrongKey' }),
				badKid: await ecdh1.encryptField('nope2', { recordId: 2, fieldName: 'badKid', kid: 'forbidden' })
			}

			const decEcdh = await ecdh1.decrypt(badEcdhRec, {
				fields: ['good', 'wrongKey', 'badKid'],
				allowedKids: ['allowed-only'],
				onDecryptError: true
			})
			expect(decEcdh.good).toBe('ecdh-ok')
			expect(decEcdh.wrongKey).toBe('[⚠ Decryption Error]')
			expect(decEcdh.badKid).toBe('[⚠ Decryption Error]')
			expect(decEcdh.__decryptErrors.wrongKey).toBeInstanceOf(Error)
			expect(decEcdh.__decryptErrors.badKid).toBeInstanceOf(Error)
		})
	})

	describe('2. CWebCryptoAESCBCProvider _assertKdfAllowed (AC 2)', () => {
		it('rejects kdf: none on encryption and requires allowInsecureKdf: true on decryption', async () => {
			const secret = 'cbc-passphrase-for-kdf-guard'
			const cbcNone = new CWebCryptoAESCBCProvider(secret, { kdf: 'none' })
			await expect(cbcNone.encrypt({ a: 1 })).rejects.toThrow(/ERR_INSECURE_KDF/)

			const cbcDefault = new CWebCryptoAESCBCProvider(secret)
			await expect(cbcDefault.encrypt({ a: 1 }, { kdf: 'none' })).rejects.toThrow(/ERR_INSECURE_KDF/)

			// Construct legacy SHA-512 envelope
			const subtle = getSubtleCrypto()
			const raw512 = await subtle.digest('SHA-512', new TextEncoder().encode(secret))
			const bytes = new Uint8Array(raw512)
			const encKey = await subtle.importKey('raw', bytes.slice(0, 32), { name: 'AES-CBC' }, false, ['encrypt'])
			const macKey = await subtle.importKey('raw', bytes.slice(32, 64), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
			const iv = new Uint8Array(16).fill(9)
			const ctBuf = await subtle.encrypt({ name: 'AES-CBC', iv }, encKey, new TextEncoder().encode(JSON.stringify({ ok: true })))
			const ctBytes = new Uint8Array(ctBuf)
			const macPayload = new Uint8Array(iv.length + ctBytes.length)
			macPayload.set(iv, 0)
			macPayload.set(ctBytes, iv.length)
			const tagBuf = await subtle.sign('HMAC', macKey, macPayload)
			const legacyEnv: IEncryptedPayload = {
				__encrypted: true,
				ciphertext: Buffer.from(ctBytes).toString('base64'),
				iv: Buffer.from(iv).toString('base64'),
				tag: Buffer.from(tagBuf).toString('base64'),
				alg: 'AES-CBC-256+HMAC-SHA-256'
			}

			// Rejected in non-strict mode by default
			await expect(cbcDefault.decrypt(legacyEnv)).rejects.toThrow(/ERR_INSECURE_KDF/)
			await expect(cbcDefault.decrypt({ ...legacyEnv, kdf: 'none' })).rejects.toThrow(/ERR_INSECURE_KDF/)

			// Permitted only with allowInsecureKdf: true
			expect(await cbcDefault.decrypt(legacyEnv, { allowInsecureKdf: true })).toEqual({ ok: true })

			// Positive: raw 32-byte key works under strict and non-strict without ERR_INSECURE_KDF
			const raw32Provider = new CWebCryptoAESCBCProvider(CKeyManager.randomBytes(32))
			const enc32 = await raw32Provider.encrypt({ ok: 'raw-32' }, { strict: true })
			expect(await raw32Provider.decrypt(enc32, { strict: true })).toEqual({ ok: 'raw-32' })
		})
	})

	describe('3. Non-Strict AAD Enforcement & reencryptBatch Hardening (AC 3)', () => {
		it('enforces configured AAD by default across all 5 providers even in non-strict mode', async () => {
			const raw32 = CKeyManager.randomBytes(32)
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')

			const providers = [
				{ name: 'WebCrypto-GCM', p: new CWebCryptoEncryptionProvider(raw32) },
				{ name: 'NodeCrypto-GCM', p: new CNodeCryptoEncryptionProvider(Buffer.from(raw32)) },
				{ name: 'WebCrypto-CBC', p: new CWebCryptoAESCBCProvider(raw32) },
				{ name: 'RSA-OAEP', p: new CRSAEncryptionProvider(rsaPair) },
				{ name: 'ECDH', p: new CECDHEncryptionProvider(ecdhPair) }
			]

			for (const { p } of providers) {
				// Encrypt an unbound envelope (no AAD)
				const unbound = await p.encryptValue('forged-unbound')
				const forgedAadFalse = { ...unbound, aad: false as any }

				// Non-strict decryption with configured AAD MUST reject both omitted aad and aad: false
				await expect(p.decryptValue(unbound, { aad: 'tenant:A' })).rejects.toThrow()
				await expect(p.decryptValue(forgedAadFalse, { aad: 'tenant:A' })).rejects.toThrow(/ERR_AAD_VIOLATION/)

				// Non-strict decryption in record/fields mode MUST reject unbound field envelope
				await expect(p.decrypt({ id: 1, secret: unbound }, { fields: ['secret'] })).rejects.toThrow()
				await expect(p.decrypt({ id: 1, secret: forgedAadFalse }, { fields: ['secret'] })).rejects.toThrow(/ERR_AAD_VIOLATION/)

				// Explicit allowUnboundAadFallback: true permits legacy unbound in non-strict mode
				expect(await p.decryptValue(unbound, { aad: 'tenant:A', allowUnboundAadFallback: true })).toBe('forged-unbound')
				expect(await p.decryptValue(forgedAadFalse, { aad: 'tenant:A', allowUnboundAadFallback: true })).toBe('forged-unbound')
				expect((await p.decrypt({ id: 1, secret: unbound }, { fields: ['secret'], allowUnboundAadFallback: true })).secret).toBe('forged-unbound')

				// strict: true MUST STILL reject even if allowUnboundAadFallback: true is passed
				await expect(p.decryptValue(unbound, { aad: 'tenant:A', strict: true, allowUnboundAadFallback: true })).rejects.toThrow()
				await expect(p.decryptValue(forgedAadFalse, { aad: 'tenant:A', strict: true, allowUnboundAadFallback: true })).rejects.toThrow(/ERR_STRICT_AAD_VIOLATION/)

				// Positive: properly AAD-bound envelope decrypts cleanly
				const bound = await p.encryptValue('valid-bound', { aad: 'tenant:A' })
				expect(await p.decryptValue(bound, { aad: 'tenant:A' })).toBe('valid-bound')
			}

			// Sync NodeCrypto path parity
			const nodeSync = new CNodeCryptoEncryptionProvider(Buffer.from(raw32))
			const syncUnbound = nodeSync.encryptValueSync('sync-unbound')
			expect(() => nodeSync.decryptValueSync(syncUnbound, { aad: 'tenant:A' })).toThrow()
			expect(() => nodeSync.decryptValueSync({ ...syncUnbound, aad: false as any }, { aad: 'tenant:A' })).toThrow(/ERR_AAD_VIOLATION/)
			expect(nodeSync.decryptValueSync(syncUnbound, { aad: 'tenant:A', allowUnboundAadFallback: true })).toBe('sync-unbound')
			expect(() => nodeSync.decryptValueSync(syncUnbound, { aad: 'tenant:A', strict: true, allowUnboundAadFallback: true })).toThrow()
		})

		it('rejects aad: false and unbound envelopes in reencryptBatch even under strict: true unless allowUnboundAadFallback: true in non-strict', async () => {
			const subtle = getSubtleCrypto()
			const k1 = await subtle.importKey('raw', CKeyManager.randomBytes(32) as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
			const k2 = await subtle.importKey('raw', CKeyManager.randomBytes(32) as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])

			const p1 = new CWebCryptoEncryptionProvider(k1, { kid: 'v1' })
			const unbound = await p1.encryptValue('unbound-val', { kid: 'v1' })
			const aadFalse = { ...unbound, aad: false as any }

			// Both strict and non-strict reject unbound and aad:false by default
			await expect(reencryptBatch([{ id: 'r1', secret: unbound, updatedAt: 1 }], {
				targetKid: 'v2', keyring: { v1: k1, v2: k2 }, encryptedFields: ['secret'], strict: true
			})).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED/)

			await expect(reencryptBatch([{ id: 'r1', secret: aadFalse, updatedAt: 1 }], {
				targetKid: 'v2', keyring: { v1: k1, v2: k2 }, encryptedFields: ['secret'], strict: true
			})).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED/)

			await expect(reencryptBatch([{ id: 'r1', secret: aadFalse, updatedAt: 1 }], {
				targetKid: 'v2', keyring: { v1: k1, v2: k2 }, encryptedFields: ['secret']
			})).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED/)

			// strict: true ignores allowUnboundAadFallback
			await expect(reencryptBatch([{ id: 'r1', secret: unbound, updatedAt: 1 }], {
				targetKid: 'v2', keyring: { v1: k1, v2: k2 }, encryptedFields: ['secret'], strict: true, allowUnboundAadFallback: true
			})).rejects.toThrow(/ERR_REKEY_DECRYPT_FAILED/)

			// Non-strict with allowUnboundAadFallback: true succeeds
			const okLegacy = await reencryptBatch([{ id: 'r1', secret: aadFalse, updatedAt: 1 }], {
				targetKid: 'v2', keyring: { v1: k1, v2: k2 }, encryptedFields: ['secret'], allowUnboundAadFallback: true
			})
			expect(okLegacy.migratedCount).toBe(1)

			// Positive: AAD-bound field envelope migrates cleanly under strict: true
			const boundRow = await p1.encrypt({ id: 'r2', secret: 'bound-val', updatedAt: 1 }, { fields: ['secret'] })
			const okStrict = await reencryptBatch([boundRow], {
				targetKid: 'v2', keyring: { v1: k1, v2: k2 }, encryptedFields: ['secret'], strict: true
			})
			expect(okStrict.migratedCount).toBe(1)
		})
	})

	describe('4. Request Context AAD in bindFieldAad & Query Replay Protection (AC 4)', () => {
		it('preserves |req:method:url in bindFieldAad and rejects ?t=1 -> ?t=2 replay in fields, valueEncryption, and RequestProvider', async () => {
			const raw32 = CKeyManager.randomBytes(32)
			const cipher = new CWebCryptoEncryptionProvider(raw32)

			const bound = bindFieldAad({ id: 'row-1' }, 'secret', {
				bindRequestContextAad: true,
				url: '/api/data?t=1&_t=999',
				method: 'GET'
			})
			expect(bound.aad).toBe('aad:|record:row-1|field:secret|req:GET:/api/data?t=1')

			// 1. fields mode
			const encField = await cipher.encrypt({ id: 'row-1', secret: 's1' }, {
				fields: ['secret'],
				bindRequestContextAad: true,
				url: '/api/data?t=1',
				method: 'GET',
				strict: true
			})
			expect((await cipher.decrypt(encField, {
				fields: ['secret'],
				bindRequestContextAad: true,
				url: '/api/data?t=1&_t=12345',
				method: 'GET',
				strict: true
			})).secret).toBe('s1')

			await expect(cipher.decrypt(encField, {
				fields: ['secret'],
				bindRequestContextAad: true,
				url: '/api/data?t=2',
				method: 'GET',
				strict: true
			})).rejects.toThrow()

			// 2. valueEncryption: true mode
			const encVal = await cipher.encrypt({ token: 'tok-1' }, {
				valueEncryption: true,
				bindRequestContextAad: true,
				url: '/api/data?t=1',
				method: 'GET',
				strict: true
			})
			expect(await cipher.decrypt(encVal, {
				valueEncryption: true,
				bindRequestContextAad: true,
				url: '/api/data?t=1',
				method: 'GET',
				strict: true
			})).toEqual({ token: 'tok-1' })

			await expect(cipher.decrypt(encVal, {
				valueEncryption: true,
				bindRequestContextAad: true,
				url: '/api/data?t=2',
				method: 'GET',
				strict: true
			})).rejects.toThrow()

			// 3. RequestProvider end-to-end replay rejection across ?t=1 and ?t=2
			const capturedForT1 = await cipher.encrypt({ id: 'r1', secret: 'tenant-secret' }, {
				fields: ['secret'],
				bindRequestContextAad: true,
				url: '/api/data?t=1',
				method: 'GET'
			})
			;(globalThis as any).$fetch = vi.fn().mockResolvedValue(capturedForT1)

			const rp = new RequestProvider()
			rp.setEncryption({
				enabled: true,
				key: raw32,
				fields: ['secret'],
				bindRequestContextAad: true,
				strict: true
			})

			const okRes = await rp.request<any>('/api/data', { query: { t: 1 } })
			expect(okRes.secret).toBe('tenant-secret')

			await expect(rp.request('/api/data', { query: { t: 2 } })).rejects.toThrow()
		})
	})

	describe('5. AAD Canonicalization, Framing, Type-Tagging & PK Alignment (AC 5)', () => {
		it('escapes baseAad and options.aad, disambiguates aadFields types, ignores null id, and extracts uuid/key', async () => {
			// Collision 1: baseAad containing '|record:7' vs real id=7
			const aadFakeRecord = bindFieldAad({}, 'secret', { baseAad: 'x|record:7' }).aad
			const aadRealRecord = bindFieldAad({ id: 7 }, 'secret', { baseAad: 'x' }).aad
			expect(aadFakeRecord).not.toBe(aadRealRecord)
			expect(buildAadString({}, 'secret', 'x|record:7')).toBe(aadFakeRecord)
			expect(buildAadString({ id: 7 }, 'secret', 'x')).toBe(aadRealRecord)

			// Collision 2: baseAad vs options.aad framing
			const aadWithOpt = bindFieldAad({ id: 1 }, 'secret', { baseAad: 'x', aad: 'y' }).aad
			const aadForgedOpt = bindFieldAad({ id: 1 }, 'secret', { baseAad: 'x|opt:y' }).aad
			expect(aadWithOpt).not.toBe(aadForgedOpt)

			// Collision 3: id: null must not become |record:null
			const aadNullId = bindFieldAad({ id: null }, 'secret').aad
			const aadNoId = bindFieldAad({}, 'secret').aad
			expect(aadNullId).toBe(aadNoId)
			expect(String(aadNullId)).not.toContain('null')

			// Collision 4: aadFields type disambiguation across bindFieldAad and buildAadString
			const rowNull = { id: 1, v: null }
			const rowStrNull = { id: 1, v: 'null' }
			const rowUndef = { id: 1, v: undefined }
			const rowEmpty = { id: 1, v: '' }
			const rowNum = { id: 1, v: 7 }
			const rowStrNum = { id: 1, v: '7' }

			const aNull = bindFieldAad(rowNull, 'f', { aadFields: ['v'] }).aad
			const aStrNull = bindFieldAad(rowStrNull, 'f', { aadFields: ['v'] }).aad
			const aUndef = bindFieldAad(rowUndef, 'f', { aadFields: ['v'] }).aad
			const aEmpty = bindFieldAad(rowEmpty, 'f', { aadFields: ['v'] }).aad
			const aNum = bindFieldAad(rowNum, 'f', { aadFields: ['v'] }).aad
			const aStrNum = bindFieldAad(rowStrNum, 'f', { aadFields: ['v'] }).aad

			expect(new Set([aNull, aStrNull, aUndef, aEmpty, aNum, aStrNum]).size).toBe(6)
			expect(buildAadString(rowNull, 'f', undefined, ['v'])).toBe(aNull)
			expect(buildAadString(rowStrNull, 'f', undefined, ['v'])).toBe(aStrNull)
			expect(buildAadString(rowNum, 'f', undefined, ['v'])).toBe(aNum)
			expect(buildAadString(rowStrNum, 'f', undefined, ['v'])).toBe(aStrNum)

			// PK parity: uuid and key extracted identically to extractDefaultRowId
			const k1 = await getSubtleCrypto().importKey('raw', CKeyManager.randomBytes(32) as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
			const k2 = await getSubtleCrypto().importKey('raw', CKeyManager.randomBytes(32) as BufferSource, { name: 'AES-GCM' }, false, ['encrypt', 'decrypt'])
			const p1 = new CWebCryptoEncryptionProvider(k1, { kid: 'v1' })

			const uuidRow = await p1.encrypt({ id: null, uuid: 'uuid-99', secret: 'u-sec', updatedAt: 1 }, { fields: ['secret'] })
			const keyRow = await p1.encrypt({ key: 'pk-88', secret: 'k-sec', updatedAt: 1 }, { fields: ['secret'] })

			expect(bindFieldAad({ id: null, uuid: 'uuid-99' }, 'secret').aad).toBe(buildAadString({ id: null, uuid: 'uuid-99' }, 'secret'))
			expect(bindFieldAad({ key: 'pk-88' }, 'secret').aad).toBe(buildAadString({ key: 'pk-88' }, 'secret'))

			const migrated = await reencryptBatch([uuidRow, keyRow], {
				targetKid: 'v2',
				keyring: { v1: k1, v2: k2 },
				encryptedFields: ['secret'],
				strict: true
			})
			expect(migrated.migratedCount).toBe(2)
		})
	})

	describe('6. SyntaxError Plaintext Leak Sanitization & Stream Cipher Zeroing (AC 6)', () => {
		it('never leaks decrypted plaintext prefix in SyntaxError across NodeCrypto, AES-CBC, RSA, and ECDH', async () => {
			const sensitivePlaintext = 'TOP_SECRET_LEAK_TOKEN_12345'

			// 1. NodeCrypto (sync & async, value & field)
			const raw32 = Buffer.from(CKeyManager.randomBytes(32))
			const nodeProv = new CNodeCryptoEncryptionProvider(raw32)
			const ivNode = crypto.randomBytes(12)
			const nodeCipher = crypto.createCipheriv('aes-256-gcm', raw32, ivNode)
			const ctNode = Buffer.concat([nodeCipher.update(sensitivePlaintext, 'utf8'), nodeCipher.final(), nodeCipher.getAuthTag()])
			const badNodeEnv: IEncryptedPayload = {
				__encrypted: true,
				ciphertext: ctNode.toString('base64'),
				iv: ivNode.toString('base64'),
				alg: 'AES-GCM'
			}
			for (const run of [
				() => nodeProv.decryptValueSync(badNodeEnv),
				() => nodeProv.decryptValue(badNodeEnv)
			]) {
				let caught: any
				try { await run() } catch (e) { caught = e }
				expect(caught).toBeInstanceOf(SyntaxError)
				expect(caught.message).not.toContain('TOP_SECRET')
			}

			// 2. AES-CBC
			const subtle = getSubtleCrypto()
			const raw64 = CKeyManager.randomBytes(64)
			const cbcProv = new CWebCryptoAESCBCProvider(raw64)
			const encKey = await subtle.importKey('raw', raw64.slice(0, 32) as BufferSource, { name: 'AES-CBC' }, false, ['encrypt'])
			const macKey = await subtle.importKey('raw', raw64.slice(32, 64) as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
			const ivCbc = CKeyManager.randomBytes(16)
			const ctCbc = new Uint8Array(await subtle.encrypt({ name: 'AES-CBC', iv: ivCbc as BufferSource }, encKey, new TextEncoder().encode(sensitivePlaintext)))
			const macIn = new Uint8Array(ivCbc.length + ctCbc.length)
			macIn.set(ivCbc, 0)
			macIn.set(ctCbc, ivCbc.length)
			const tagCbc = await subtle.sign('HMAC', macKey, macIn)
			const badCbcEnv: IEncryptedPayload = {
				__encrypted: true,
				ciphertext: CKeyManager.toBase64(ctCbc),
				iv: CKeyManager.toBase64(ivCbc),
				tag: CKeyManager.toBase64(tagCbc),
				alg: 'AES-CBC-256+HMAC-SHA-256'
			}
			let cbcErr: any
			try { await cbcProv.decryptValue(badCbcEnv) } catch (e) { cbcErr = e }
			expect(cbcErr).toBeInstanceOf(SyntaxError)
			expect(cbcErr.message).not.toContain('TOP_SECRET')

			// 3. RSA-OAEP (decryptValue & decrypt fields)
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsaProv = new CRSAEncryptionProvider(rsaPair)
			const aesKey = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
			const rawAes = await subtle.exportKey('raw', aesKey)
			const wrappedKey = await subtle.encrypt({ name: 'RSA-OAEP' }, rsaPair.publicKey, rawAes)
			const ivRsa = CKeyManager.randomBytes(12)
			const aadStr = String(bindFieldAad({ id: 1 }, 's').aad)
			const ctRsaVal = await subtle.encrypt({ name: 'AES-GCM', iv: ivRsa as BufferSource }, aesKey, new TextEncoder().encode(sensitivePlaintext))
			const ctRsaField = await subtle.encrypt(
				{ name: 'AES-GCM', iv: ivRsa as BufferSource, additionalData: new TextEncoder().encode(aadStr) as BufferSource },
				aesKey,
				new TextEncoder().encode(sensitivePlaintext)
			)
			const badRsaVal: IEncryptedPayload = {
				__encrypted: true,
				ciphertext: CKeyManager.toBase64(ctRsaVal),
				iv: CKeyManager.toBase64(ivRsa),
				wrappedKey: CKeyManager.toBase64(wrappedKey),
				alg: 'RSA-OAEP-2048+AES-GCM-256'
			}
			const badRsaField: IEncryptedPayload = {
				...badRsaVal,
				ciphertext: CKeyManager.toBase64(ctRsaField),
				aad: true
			}
			let rsaValErr: any
			try { await rsaProv.decryptValue(badRsaVal) } catch (e) { rsaValErr = e }
			expect(rsaValErr).toBeInstanceOf(SyntaxError)
			expect(rsaValErr.message).not.toContain('TOP_SECRET')

			let rsaFieldErr: any
			try { await rsaProv.decrypt({ id: 1, s: badRsaField }, { fields: ['s'] }) } catch (e) { rsaFieldErr = e }
			expect(rsaFieldErr).toBeInstanceOf(SyntaxError)
			expect(rsaFieldErr.message).not.toContain('TOP_SECRET')

			// 4. ECDH (decryptValue & decrypt fields)
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const ecdhProv = new CECDHEncryptionProvider(ecdhPair)
			const ephPair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair
			const sharedBits = await subtle.deriveBits({ name: 'ECDH', public: ecdhPair.publicKey }, ephPair.privateKey, 256)
			const hkdfBase = await subtle.importKey('raw', sharedBits, 'HKDF', false, ['deriveKey'])
			const saltEcdh = CKeyManager.randomBytes(16)
			const ecdhDataKey = await subtle.deriveKey(
				{ name: 'HKDF', salt: saltEcdh as BufferSource, info: new TextEncoder().encode('katlux-ecdh-aes-gcm') as BufferSource, hash: 'SHA-256' },
				hkdfBase,
				{ name: 'AES-GCM', length: 256 },
				false,
				['encrypt']
			)
			const epkJwk = await subtle.exportKey('jwk', ephPair.publicKey)
			const ivEcdh = CKeyManager.randomBytes(12)
			const ctEcdhVal = await subtle.encrypt({ name: 'AES-GCM', iv: ivEcdh as BufferSource }, ecdhDataKey, new TextEncoder().encode(sensitivePlaintext))
			const badEcdhEnv: IEncryptedPayload = {
				__encrypted: true,
				ciphertext: CKeyManager.toBase64(ctEcdhVal),
				iv: CKeyManager.toBase64(ivEcdh),
				epk: epkJwk,
				salt: CKeyManager.toBase64(saltEcdh),
				alg: 'ECDH-P-256+AES-GCM-256'
			}
			let ecdhErr: any
			try { await ecdhProv.decryptValue(badEcdhEnv) } catch (e) { ecdhErr = e }
			expect(ecdhErr).toBeInstanceOf(SyntaxError)
			expect(ecdhErr.message).not.toContain('TOP_SECRET')
		})

		it('zeroes phraseBytes in CWebCryptoStreamCipher.resolveWrappingKey', async () => {
			const encodedArrays: Uint8Array[] = []
			const origEncode = TextEncoder.prototype.encode
			const spy = vi.spyOn(TextEncoder.prototype, 'encode').mockImplementation(function (this: TextEncoder, input?: string) {
				const buf = origEncode.call(this, input)
				if (input === 'stream-passphrase-to-zero') {
					encodedArrays.push(buf)
				}
				return buf
			})

			try {
				const blob = new Blob(['hello stream cipher'])
				const encryptedBlob = await encryptBlob(blob, { key: 'stream-passphrase-to-zero' })
				const decryptedBlob = await decryptBlob(encryptedBlob, { key: 'stream-passphrase-to-zero' })
				expect(await decryptedBlob.text()).toBe('hello stream cipher')

				expect(encodedArrays.length).toBeGreaterThanOrEqual(2)
				for (const arr of encodedArrays) {
					expect(arr.every(b => b === 0)).toBe(true)
				}
			} finally {
				spy.mockRestore()
			}
		})
	})
})
