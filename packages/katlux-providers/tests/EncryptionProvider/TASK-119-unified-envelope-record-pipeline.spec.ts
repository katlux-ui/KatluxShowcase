import { describe, it, expect, vi } from 'vitest'
import * as crypto from 'node:crypto'
import type { AEncryptionProvider } from '#providers/EncryptionProvider/AEncryptionProvider'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '#providers/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CRSAEncryptionProvider } from '#providers/EncryptionProvider/CRSAEncryptionProvider'
import { CECDHEncryptionProvider } from '#providers/EncryptionProvider/CECDHEncryptionProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { CMemoryKeyPinningStore } from '#providers/EncryptionProvider/CKeyPinningStore'
import { getSubtleCrypto } from '#providers/EncryptionProvider/cryptoUtils'
import { parseDecryptedJsonSafely, aadToBytes, combineCiphertextAndTag, normalizeDecryptError } from '#providers/EncryptionProvider/encryptionHelpers'
import type { IEncryptedPayload } from '#providers/EncryptionProvider/types'

describe('TASK-119: Unified EncryptionProvider Envelope & Record Pipeline', () => {
	describe('(a) RSA & ECDH Per-Record Shared DEK Isolation & Single-Unwrap Concurrency', () => {
		it('isolates per-record shared DEK across array rows and deduplicates RSA unwrap under Promise.all', async () => {
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsa = new CRSAEncryptionProvider(rsaPair)

			const rows = [
				{ id: 1, a: 'r1-a', b: 'r1-b', c: 'r1-c' },
				{ id: 2, a: 'r2-a', b: 'r2-b', c: 'r2-c' }
			]
			const encryptedRows = await rsa.encrypt(rows, { fields: ['a', 'b', 'c'] })

			// Within each row, fields share one wrappedKey; across rows, wrappedKeys are distinct
			expect(encryptedRows[0].a.sharedKey).toBe(true)
			expect(encryptedRows[0].b.sharedKey).toBe(true)
			expect(encryptedRows[0].a.wrappedKey).toBe(encryptedRows[0].b.wrappedKey)
			expect(encryptedRows[0].b.wrappedKey).toBe(encryptedRows[0].c.wrappedKey)
			expect(encryptedRows[1].a.wrappedKey).toBe(encryptedRows[1].b.wrappedKey)
			expect(encryptedRows[0].a.wrappedKey).not.toBe(encryptedRows[1].a.wrappedKey)

			// Preserve valueEncryption: false when no fields match
			const unmatched = await rsa.encrypt([{ id: 9, plain: 'untouched' }], {
				fields: ['missingField'],
				valueEncryption: false
			})
			expect(unmatched).toEqual([{ id: 9, plain: 'untouched' }])

			// Single-unwrap concurrency under Promise.all
			const subtle = getSubtleCrypto()
			const decryptSpy = vi.spyOn(subtle, 'decrypt')
			try {
				const decryptedRows = await rsa.decrypt(encryptedRows, { fields: ['a', 'b', 'c'] })
				expect(decryptedRows).toEqual(rows)

				const rsaUnwrapCalls = decryptSpy.mock.calls.filter(
					([alg]) => typeof alg === 'object' && (alg as Algorithm).name === 'RSA-OAEP'
				)
				// 2 rows -> 2 distinct wrappedKeys -> exactly 2 RSA-OAEP unwraps for 6 encrypted fields
				expect(rsaUnwrapCalls.length).toBe(2)

				decryptSpy.mockClear()
				const decSingle = await rsa.decrypt(encryptedRows[0], { fields: ['a', 'b', 'c'] })
				expect(decSingle).toEqual(rows[0])
				const singleRsaCalls = decryptSpy.mock.calls.filter(
					([alg]) => typeof alg === 'object' && (alg as Algorithm).name === 'RSA-OAEP'
				)
				// 3 fields in 1 record -> exactly 1 RSA-OAEP unwrap under Promise.all
				expect(singleRsaCalls.length).toBe(1)
			} finally {
				decryptSpy.mockRestore()
			}
		})

		it('isolates per-record ephemeral ECDH keys across array rows and deduplicates key agreement under Promise.all', async () => {
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const ecdh = new CECDHEncryptionProvider(ecdhPair)

			const rows = [
				{ id: 1, a: 'e1-a', b: 'e1-b', c: 'e1-c' },
				{ id: 2, a: 'e2-a', b: 'e2-b', c: 'e2-c' }
			]
			const encryptedRows = await ecdh.encrypt(rows, { fields: ['a', 'b', 'c'] })

			expect(encryptedRows[0].a.epk.x).toBe(encryptedRows[0].b.epk.x)
			expect(encryptedRows[0].a.salt).toBe(encryptedRows[0].b.salt)
			expect(encryptedRows[1].a.epk.x).toBe(encryptedRows[1].b.epk.x)
			expect(encryptedRows[0].a.epk.x).not.toBe(encryptedRows[1].a.epk.x)

			// Preserve valueEncryption: false when no fields match
			const unmatched = await ecdh.encrypt({ id: 9, plain: 'untouched' }, {
				fields: ['missingField'],
				valueEncryption: false
			})
			expect(unmatched).toEqual({ id: 9, plain: 'untouched' })

			const subtle = getSubtleCrypto()
			const deriveBitsSpy = vi.spyOn(subtle, 'deriveBits')
			try {
				const decSingle = await ecdh.decrypt(encryptedRows[0], { fields: ['a', 'b', 'c'] })
				expect(decSingle).toEqual(rows[0])
				expect(deriveBitsSpy).toHaveBeenCalledTimes(1)
			} finally {
				deriveBitsSpy.mockRestore()
			}
		})

		it('preserves RSA legacy top-level wrappedKey fallback and preserveDomainWrappedKey semantics', async () => {
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsa = new CRSAEncryptionProvider(rsaPair)

			const enc = await rsa.encrypt({ id: 1, a: 'alpha', b: 'beta' }, { fields: ['a', 'b'] })
			const topWrappedKey = enc.a.wrappedKey!
			// Legacy format: top-level wrappedKey + field with sharedKey:true and no per-field wrappedKey
			const legacyRecord = {
				id: 1,
				wrappedKey: topWrappedKey,
				a: { __encrypted: true, ciphertext: enc.a.ciphertext, iv: enc.a.iv, sharedKey: true, alg: enc.a.alg, aad: true },
				b: { __encrypted: true, ciphertext: enc.b.ciphertext, iv: enc.b.iv, sharedKey: true, alg: enc.b.alg, aad: true }
			}
			const decLegacy = await rsa.decrypt(legacyRecord, { fields: ['a', 'b'] })
			expect(decLegacy).toEqual({ id: 1, wrappedKey: topWrappedKey, a: 'alpha', b: 'beta' })

			// Legacy format 2: injected root wrappedKey matching field wrappedKey is cleaned up
			const injectedLegacy = {
				id: 1,
				wrappedKey: topWrappedKey,
				a: { ...enc.a },
				b: { ...enc.b }
			}
			const decCleaned = await rsa.decrypt(injectedLegacy, { fields: ['a', 'b'] })
			expect(decCleaned).toEqual({ id: 1, a: 'alpha', b: 'beta' })
			expect(decCleaned.wrappedKey).toBeUndefined()

			// preserveDomainWrappedKey: true keeps result.wrappedKey even when equal to field wrappedKey
			const domainPreserved = {
				id: 1,
				wrappedKey: topWrappedKey,
				a: { ...enc.a, preserveDomainWrappedKey: true }
			}
			const decPreserved = await rsa.decrypt(domainPreserved, { fields: ['a'] })
			expect(decPreserved.wrappedKey).toBe(topWrappedKey)
			expect(decPreserved.a).toBe('alpha')
		})
	})

	describe('(b) buildLegacyRequestContextOptions & allowUnboundAadFallback Across All 5 Providers', () => {
		it('supports legacy request-context AAD and unbound AAD fallback across all 5 providers + NodeCrypto sync without re-running KDF/unwrap', async () => {
			const raw32 = CKeyManager.randomBytes(32)
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const nodeProv = new CNodeCryptoEncryptionProvider(Buffer.from(raw32))

			const providers: Array<{ name: string; p: any; sync?: boolean }> = [
				{ name: 'WebCrypto-GCM', p: new CWebCryptoEncryptionProvider(raw32) },
				{ name: 'WebCrypto-CBC', p: new CWebCryptoAESCBCProvider(raw32) },
				{ name: 'RSA-OAEP', p: new CRSAEncryptionProvider(rsaPair) },
				{ name: 'ECDH', p: new CECDHEncryptionProvider(ecdhPair) },
				{ name: 'NodeCrypto-Async', p: nodeProv },
				{ name: 'NodeCrypto-Sync', p: nodeProv, sync: true }
			]

			for (const { p, sync } of providers) {
				// 1. Legacy request context AAD (pre-BUG-015 order with un-normalized tracking param in URL)
				const legacyReqAad = 'aad:|record:42|req:GET:/api/items?_t=999|field:secret'
				const legacyReqEnv = sync
					? p.encryptValueSync('legacy-req-val', { aad: legacyReqAad })
					: await p.encryptValue('legacy-req-val', { aad: legacyReqAad })
				const legacyRec = { id: 42, secret: legacyReqEnv }

				const reqCtxOpts = {
					fields: ['secret'],
					bindRequestContextAad: true,
					url: '/api/items?_t=999',
					method: 'GET'
				}

				if (sync) {
					expect(() => p.decryptSync(legacyRec, reqCtxOpts)).toThrow()
					const okLegacy = p.decryptSync(legacyRec, { ...reqCtxOpts, allowUnboundAadFallback: true })
					expect(okLegacy.secret).toBe('legacy-req-val')
					expect(() => p.decryptSync(legacyRec, { ...reqCtxOpts, strict: true, allowUnboundAadFallback: true })).toThrow()
				} else {
					await expect(p.decrypt(legacyRec, reqCtxOpts)).rejects.toThrow()
					const okLegacy = await p.decrypt(legacyRec, { ...reqCtxOpts, allowUnboundAadFallback: true })
					expect(okLegacy.secret).toBe('legacy-req-val')
					await expect(p.decrypt(legacyRec, { ...reqCtxOpts, strict: true, allowUnboundAadFallback: true })).rejects.toThrow()
				}

				// 2. Unbound envelope fallback in decryptValue and record decrypt
				const unboundEnv = sync
					? p.encryptValueSync('unbound-val')
					: await p.encryptValue('unbound-val')

				if (sync) {
					expect(() => p.decryptValueSync(unboundEnv, { aad: 'tenant:1' })).toThrow()
					expect(p.decryptValueSync(unboundEnv, { aad: 'tenant:1', allowUnboundAadFallback: true })).toBe('unbound-val')
				} else {
					await expect(p.decryptValue(unboundEnv, { aad: 'tenant:1' })).rejects.toThrow()
					expect(await p.decryptValue(unboundEnv, { aad: 'tenant:1', allowUnboundAadFallback: true })).toBe('unbound-val')
				}
			}

			// Verify unbound AAD fallback in decryptValue does NOT re-run RSA unwrap
			const rsa = new CRSAEncryptionProvider(rsaPair)
			const rsaUnbound = await rsa.encryptValue('single-unwrap-unbound')
			const decryptSpy = vi.spyOn(getSubtleCrypto(), 'decrypt')
			try {
				expect(await rsa.decryptValue(rsaUnbound, { aad: 'tenant:1', allowUnboundAadFallback: true })).toBe('single-unwrap-unbound')
				const rsaUnwrapCalls = decryptSpy.mock.calls.filter(
					([alg]) => typeof alg === 'object' && (alg as Algorithm).name === 'RSA-OAEP'
				)
				expect(rsaUnwrapCalls.length).toBe(1)
			} finally {
				decryptSpy.mockRestore()
			}

			// DEBT-058: Verify WebCrypto-GCM and WebCrypto-CBC do not re-run _resolveDecryptKeyMaterial on field-level AAD fallback retries
			for (const provider of [new CWebCryptoEncryptionProvider(raw32), new CWebCryptoAESCBCProvider(raw32)]) {
				const legacyEnv = await provider.encryptValue('legacy-field-val', {
					aad: 'aad:|record:7|req:GET:/api/items?_t=1|field:secret'
				})
				const resolveKeySpy = vi.spyOn(provider as any, '_resolveDecryptKeyMaterial')
				try {
					const dec = await provider.decrypt(
						{ id: 7, secret: legacyEnv },
						{
							fields: ['secret'],
							bindRequestContextAad: true,
							url: '/api/items?_t=1',
							method: 'GET',
							allowUnboundAadFallback: true
						}
					)
					expect(dec.secret).toBe('legacy-field-val')
					expect(resolveKeySpy).toHaveBeenCalledTimes(1)
				} finally {
					resolveKeySpy.mockRestore()
				}
			}
		})
	})

	describe('(c) SyntaxError Plaintext Redaction & Buffer Zeroing Across All 5 Providers + NodeCrypto Sync', () => {
		it('zeroes decrypted byte buffer in finally and redacts plaintext in SyntaxError', () => {
			const secret = 'SECRET_JSON_PREFIX_SHOULD_NOT_LEAK'
			const rawBytes = new TextEncoder().encode(secret)
			let caught: any
			try {
				parseDecryptedJsonSafely(rawBytes, 'TestProvider')
			} catch (err) {
				caught = err
			}
			expect(caught).toBeInstanceOf(SyntaxError)
			expect(caught.message).toBe('[TestProvider] Decryption failed: Malformed JSON payload.')
			expect(caught.message).not.toContain('SECRET_JSON_PREFIX')
			// Buffer must be zeroed even when JSON.parse throws
			expect(rawBytes.every(b => b === 0)).toBe(true)

			// Also verify codec helpers
			expect(aadToBytes(undefined)).toBeUndefined()
			expect(aadToBytes('')).toBeUndefined()
			expect(aadToBytes('abc')?.byteLength).toBe(3)
			expect(() => combineCiphertextAndTag(new Uint8Array([1, 2]), new Uint8Array(8), 16, 'TestProvider')).toThrow(/Authentication tag must be exactly 16 bytes/)
			expect(normalizeDecryptError(new SyntaxError('Unexpected token S in JSON'), 'TestProvider').message).toBe('[TestProvider] Decryption failed: Malformed JSON payload.')
		})

		it('redacts plaintext in SyntaxError across WebCrypto-GCM, WebCrypto-CBC, RSA, ECDH, NodeCrypto async & sync', async () => {
			const leakMarker = 'ULTRA_SECRET_PLAINTEXT_MARKER_98765'
			const subtle = getSubtleCrypto()
			const raw32 = CKeyManager.randomBytes(32)
			const raw64 = CKeyManager.randomBytes(64)

			// WebCrypto-GCM & NodeCrypto
			const gcmProv = new CWebCryptoEncryptionProvider(raw32)
			const nodeProv = new CNodeCryptoEncryptionProvider(Buffer.from(raw32))
			const iv12 = crypto.randomBytes(12)
			const c = crypto.createCipheriv('aes-256-gcm', raw32, iv12)
			const ctGcm = Buffer.concat([c.update(leakMarker, 'utf8'), c.final(), c.getAuthTag()])
			const badGcmEnv: IEncryptedPayload = {
				__encrypted: true,
				ciphertext: ctGcm.toString('base64'),
				iv: iv12.toString('base64'),
				alg: 'AES-GCM'
			}

			// WebCrypto-CBC
			const cbcProv = new CWebCryptoAESCBCProvider(raw64)
			const cbcEncKey = await subtle.importKey('raw', raw64.slice(0, 32) as BufferSource, { name: 'AES-CBC' }, false, ['encrypt'])
			const cbcMacKey = await subtle.importKey('raw', raw64.slice(32, 64) as BufferSource, { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
			const iv16 = CKeyManager.randomBytes(16)
			const ctCbc = new Uint8Array(await subtle.encrypt({ name: 'AES-CBC', iv: iv16 as BufferSource }, cbcEncKey, new TextEncoder().encode(leakMarker)))
			const macIn = CWebCryptoAESCBCProvider.buildMacPayload(iv16, ctCbc)
			const tagCbc = await subtle.sign('HMAC', cbcMacKey, macIn)
			const badCbcEnv: IEncryptedPayload = {
				__encrypted: true,
				ciphertext: CKeyManager.toBase64(ctCbc),
				iv: CKeyManager.toBase64(iv16),
				tag: CKeyManager.toBase64(tagCbc),
				alg: 'AES-CBC-256+HMAC-SHA-256'
			}

			// RSA-OAEP
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsaProv = new CRSAEncryptionProvider(rsaPair)
			const rsaDek = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt'])
			const wrappedKey = await subtle.encrypt({ name: 'RSA-OAEP' }, rsaPair.publicKey, await subtle.exportKey('raw', rsaDek))
			const ctRsa = await subtle.encrypt({ name: 'AES-GCM', iv: iv12 as BufferSource }, rsaDek, new TextEncoder().encode(leakMarker))
			const badRsaEnv: IEncryptedPayload = {
				__encrypted: true,
				ciphertext: CKeyManager.toBase64(ctRsa),
				iv: iv12.toString('base64'),
				wrappedKey: CKeyManager.toBase64(wrappedKey),
				alg: 'RSA-OAEP-2048+AES-GCM-256'
			}

			// ECDH
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const ecdhProv = new CECDHEncryptionProvider(ecdhPair)
			const ephPair = await subtle.generateKey({ name: 'ECDH', namedCurve: 'P-256' }, true, ['deriveBits']) as CryptoKeyPair
			const sharedBits = await subtle.deriveBits({ name: 'ECDH', public: ecdhPair.publicKey }, ephPair.privateKey, 256)
			const hkdfBase = await subtle.importKey('raw', sharedBits, 'HKDF', false, ['deriveKey'])
			const salt = CKeyManager.randomBytes(16)
			const ecdhDek = await subtle.deriveKey(
				{ name: 'HKDF', salt: salt as BufferSource, info: new TextEncoder().encode('katlux-ecdh-aes-gcm') as BufferSource, hash: 'SHA-256' },
				hkdfBase,
				{ name: 'AES-GCM', length: 256 },
				false,
				['encrypt']
			)
			const ctEcdh = await subtle.encrypt({ name: 'AES-GCM', iv: iv12 as BufferSource }, ecdhDek, new TextEncoder().encode(leakMarker))
			const badEcdhEnv: IEncryptedPayload = {
				__encrypted: true,
				ciphertext: CKeyManager.toBase64(ctEcdh),
				iv: iv12.toString('base64'),
				epk: await subtle.exportKey('jwk', ephPair.publicKey),
				salt: CKeyManager.toBase64(salt),
				alg: 'ECDH-P-256+AES-GCM-256'
			}

			const checks: Array<() => Promise<any> | any> = [
				() => gcmProv.decryptValue(badGcmEnv),
				() => nodeProv.decryptValue(badGcmEnv),
				() => nodeProv.decryptValueSync(badGcmEnv),
				() => cbcProv.decryptValue(badCbcEnv),
				() => rsaProv.decryptValue(badRsaEnv),
				() => ecdhProv.decryptValue(badEcdhEnv)
			]

			for (const run of checks) {
				let caught: any
				try {
					await run()
				} catch (err) {
					caught = err
				}
				expect(caught).toBeInstanceOf(SyntaxError)
				expect(caught.message).toContain('Malformed JSON payload')
				expect(caught.message).not.toContain('ULTRA_SECRET')
			}
		})
	})

	describe('(d) Cross-Algorithm Rejection in Non-Strict Mode', () => {
		it('always rejects envelopes from mismatched algorithms even when strict: false', async () => {
			const raw32 = CKeyManager.randomBytes(32)
			const gcm = new CWebCryptoEncryptionProvider(raw32)
			const cbc = new CWebCryptoAESCBCProvider(raw32)
			const node = new CNodeCryptoEncryptionProvider(Buffer.from(raw32))
			const rsa = new CRSAEncryptionProvider(await CRSAEncryptionProvider.generateKeyPair(2048))
			const ecdh = new CECDHEncryptionProvider(await CECDHEncryptionProvider.generateKeyPair('P-256'))

			const gcmEnv = await gcm.encryptValue('payload')
			const cbcEnv = await cbc.encryptValue('payload')
			const rsaEnv = await rsa.encryptValue('payload')
			const ecdhEnv = await ecdh.encryptValue('payload')

			// Non-strict (strict: false / omitted) rejections
			await expect(gcm.decrypt(cbcEnv, { strict: false })).rejects.toThrow(/Unsupported or mismatched algorithm/)
			await expect(gcm.decrypt(rsaEnv, { strict: false })).rejects.toThrow(/Unsupported or mismatched algorithm/)
			await expect(cbc.decrypt(gcmEnv, { strict: false })).rejects.toThrow(/Wrong provider: expected AES-CBC/)
			await expect(node.decrypt(cbcEnv, { strict: false })).rejects.toThrow(/Unsupported or mismatched algorithm/)
			expect(() => node.decryptSync(cbcEnv, { strict: false })).toThrow(/Unsupported or mismatched algorithm/)
			await expect(rsa.decrypt({ ...ecdhEnv, wrappedKey: 'dummy' }, { strict: false })).rejects.toThrow(/Unsupported or mismatched algorithm/)
			await expect(ecdh.decrypt({ ...rsaEnv, epk: ecdhEnv.epk }, { strict: false })).rejects.toThrow(/Unsupported or mismatched algorithm/)
		})
	})

	describe('(e) strictViolationKeys & onDecryptError / __decryptErrors Routing', () => {
		it('routes strictViolationKeys and corrupt field errors via onDecryptError and populates __decryptErrors across all 5 providers + NodeCrypto sync', async () => {
			const raw32 = CKeyManager.randomBytes(32)
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const nodeProv = new CNodeCryptoEncryptionProvider(Buffer.from(raw32))

			const providers: Array<{ name: string; p: any; sync?: boolean }> = [
				{ name: 'WebCrypto-GCM', p: new CWebCryptoEncryptionProvider(raw32) },
				{ name: 'WebCrypto-CBC', p: new CWebCryptoAESCBCProvider(raw32) },
				{ name: 'RSA-OAEP', p: new CRSAEncryptionProvider(rsaPair) },
				{ name: 'ECDH', p: new CECDHEncryptionProvider(ecdhPair) },
				{ name: 'NodeCrypto-Async', p: nodeProv },
				{ name: 'NodeCrypto-Sync', p: nodeProv, sync: true }
			]

			for (const { p, sync } of providers) {
				const rec = { id: 1, good: 'valid-secret', bad: 'will-corrupt', plainLeak: 'unencrypted' }
				const enc = sync
					? p.encryptSync(rec, { fields: ['good', 'bad'] })
					: await p.encrypt(rec, { fields: ['good', 'bad'] })

				// Tamper ciphertext of `bad`
				enc.bad = { ...enc.bad, ciphertext: Buffer.from('corrupted-ciphertext-bytes-123456').toString('base64') }

				const seenFields: string[] = []
				const opts = {
					fields: ['good', 'bad', 'plainLeak'],
					unencryptedFields: ['id'],
					strict: true,
					onDecryptError: (info: any) => {
						seenFields.push(info.field)
						return `ERR:${info.field}`
					}
				}

				const dec = sync ? p.decryptSync(enc, opts) : await p.decrypt(enc, opts)
				expect(dec.id).toBe(1)
				expect(dec.good).toBe('valid-secret')
				expect(dec.bad).toBe('ERR:bad')
				expect(dec.plainLeak).toBe('ERR:plainLeak')
				expect(dec.__decryptErrors.bad).toBeInstanceOf(Error)
				expect(dec.__decryptErrors.plainLeak).toBeInstanceOf(Error)
				expect(seenFields).toContain('bad')
				expect(seenFields).toContain('plainLeak')
			}
		})
	})

	describe('(f) Asymmetric ECDSA Signature Verification & TOFU Key Pinning', () => {
		it('signs and verifies RSA & ECDH envelopes and rejects tampered/missing signatures', async () => {
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const sigPair = await CKeyManager.generateECDSAKeyPair('P-256')

			for (const prov of [new CRSAEncryptionProvider(rsaPair), new CECDHEncryptionProvider(ecdhPair)] as AEncryptionProvider[]) {
				const signed = await prov.encrypt(
					{ id: 10, secret: 'signed-field' },
					{ fields: ['secret'], senderSigningPrivateKey: sigPair.privateKey }
				)
				expect(typeof signed.secret.signature).toBe('string')

				const verified = await prov.decrypt(signed, {
					fields: ['secret'],
					senderVerifyPublicKey: sigPair.publicKey,
					requireSenderSignature: true
				})
				expect(verified.secret).toBe('signed-field')

				// Tampered signature rejected
				const tampered = {
					...signed,
					secret: { ...signed.secret, signature: Buffer.from('invalid-sig').toString('base64') }
				}
				await expect(
					prov.decrypt(tampered, {
						fields: ['secret'],
						senderVerifyPublicKey: sigPair.publicKey,
						requireSenderSignature: true
					})
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_INVALID/)

				// Missing signature rejected when requireSenderSignature: true
				const unsigned = await prov.encrypt({ id: 10, secret: 'unsigned' }, { fields: ['secret'] })
				await expect(
					prov.decrypt(unsigned, {
						fields: ['secret'],
						senderVerifyPublicKey: sigPair.publicKey,
						requireSenderSignature: true
					})
				).rejects.toThrow(/ERR_SENDER_SIGNATURE_MISSING/)
			}
		})

		it('enforces TOFU key pinning on RSA & ECDH record encryption via pinningStore', async () => {
			const rsaPair1 = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsaPair2 = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsaStore = new CMemoryKeyPinningStore()
			const rsaPinProvider = new CRSAEncryptionProvider({
				publicKey: rsaPair1.publicKey,
				privateKey: rsaPair1.privateKey,
				pinningStore: rsaStore,
				pinEntityId: 'peer-rsa-1'
			})

			await rsaPinProvider.encrypt({ id: 1, s: 'first-pin' }, { fields: ['s'] })
			expect(await rsaStore.get('peer-rsa-1')).toBeTruthy()
			// Rotating to unattested different publicKey for the same entity rejects
			await expect(
				rsaPinProvider.encrypt({ id: 2, s: 'rogue-key' }, { fields: ['s'], publicKey: rsaPair2.publicKey })
			).rejects.toThrow(/ERR_KEY_PIN_MISMATCH|PIN_MISMATCH|pin/i)

			const ecdhPair1 = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const ecdhPair2 = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const ecdhStore = new CMemoryKeyPinningStore()
			const ecdhPinProvider = new CECDHEncryptionProvider({
				recipientPublicKey: ecdhPair1.publicKey,
				recipientPrivateKey: ecdhPair1.privateKey,
				pinningStore: ecdhStore,
				pinEntityId: 'peer-ecdh-1'
			})

			await ecdhPinProvider.encrypt({ id: 1, s: 'first-pin' }, { fields: ['s'] })
			expect(await ecdhStore.get('peer-ecdh-1')).toBeTruthy()
			await expect(
				ecdhPinProvider.encrypt({ id: 2, s: 'rogue-key' }, { fields: ['s'], recipientPublicKey: ecdhPair2.publicKey })
			).rejects.toThrow(/ERR_KEY_PIN_MISMATCH|PIN_MISMATCH|pin/i)
		})
	})
})
