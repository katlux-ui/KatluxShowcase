import { describe, it, expect, vi } from 'vitest'
import * as crypto from 'node:crypto'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '../../services/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CNodeCryptoEncryptionProvider } from '../../services/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CRSAEncryptionProvider } from '../../services/EncryptionProvider/CRSAEncryptionProvider'
import { CECDHEncryptionProvider } from '../../services/EncryptionProvider/CECDHEncryptionProvider'
import { createEncryptionProvider } from '../../services/EncryptionProvider/encryptionFactory'
import { isRawKeyOrCryptoKey } from '../../services/EncryptionProvider/encryptionHelpers'
import { attachSaltDerivationBudget, getSaltDerivationBudget, getSubtleCrypto } from '../../services/EncryptionProvider/cryptoUtils'
import { reencryptBatch } from '../../services/EncryptionProvider/reencrypt/reencryptBatch'
import { buildEncryptionContext, isDataEncrypted } from '../../services/DataProvider/encryptionHelpers'
import { RequestProvider } from '../../services/RequestProvider/RequestProvider'
import { buildRequestEncryptionContext, isPayloadEncrypted } from '../../services/RequestProvider/requestHelpers/requestIdentityHelpers'
import { decryptResponsePayloadIfNeeded } from '../../services/RequestProvider/requestHelpers/requestExecutionHelpers'

describe('BUG-096: Strict Mode KDF, Plaintext Detection, Option Forwarding & Salt Budget', () => {
	describe('1. M1 — Async Key Providers, 64-byte CBC Keys & { encKey, macKey } under strict: true', () => {
		it('accepts async TKeyProvider returning CryptoKey or 32-byte raw key under strict: true across WebCrypto & Node', async () => {
			const subtle = getSubtleCrypto()
			const aesKey = await subtle.generateKey({ name: 'AES-GCM', length: 256 }, true, ['encrypt', 'decrypt'])
			const webProvider = new CWebCryptoEncryptionProvider(async () => aesKey)
			const encWeb = await webProvider.encrypt({ ok: 'async-cryptokey' }, { strict: true })
			expect(await webProvider.decrypt(encWeb, { strict: true })).toEqual({ ok: 'async-cryptokey' })

			const raw32 = new Uint8Array(crypto.randomBytes(32))
			const webRawProvider = new CWebCryptoEncryptionProvider(async () => raw32)
			const encWebRaw = await webRawProvider.encrypt({ ok: 'async-raw-32' }, { strict: true })
			expect(await webRawProvider.decrypt(encWebRaw, { strict: true })).toEqual({ ok: 'async-raw-32' })

			const nodeRawProvider = new CNodeCryptoEncryptionProvider(async () => Buffer.from(raw32))
			const encNode = await nodeRawProvider.encrypt({ ok: 'async-node-buf-32' }, { strict: true })
			expect(await nodeRawProvider.decrypt(encNode, { strict: true })).toEqual({ ok: 'async-node-buf-32' })
		})

		it('rejects async TKeyProvider returning string passphrase for kdf: none / missing kdf under strict: true unless allowInsecureKdf: true', async () => {
			const legacyEnvelope = {
				__encrypted: true,
				alg: 'AES-GCM',
				ciphertext: 'dGVzdA==',
				iv: 'MDEyMzQ1Njc4OWFi'
			}
			const webProvider = new CWebCryptoEncryptionProvider(async () => 'async-human-passphrase')
			await expect(webProvider.decrypt(legacyEnvelope, { strict: true })).rejects.toThrow(/ERR_INSECURE_KDF/)
			await expect(webProvider.decrypt(legacyEnvelope, { strict: true, allowInsecureKdf: true })).rejects.not.toThrow(/ERR_INSECURE_KDF/)

			const nodeProvider = new CNodeCryptoEncryptionProvider(async () => 'async-human-passphrase')
			await expect(nodeProvider.decrypt(legacyEnvelope, { strict: true })).rejects.toThrow(/ERR_INSECURE_KDF/)
			await expect(nodeProvider.decrypt(legacyEnvelope, { strict: true, allowInsecureKdf: true })).rejects.not.toThrow(/ERR_INSECURE_KDF/)
		})

		it('accepts 64-byte raw keys and { encKey, macKey } pairs (sync and async) in CWebCryptoAESCBCProvider under strict: true', async () => {
			const raw64 = new Uint8Array(crypto.randomBytes(64))
			const cbcRaw64 = new CWebCryptoAESCBCProvider(raw64)
			const enc64 = await cbcRaw64.encrypt({ secret: 'cbc-64' }, { strict: true })
			expect(enc64.kdf).toBeUndefined()
			expect(await cbcRaw64.decrypt(enc64, { strict: true })).toEqual({ secret: 'cbc-64' })

			const cbcAsync64 = new CWebCryptoAESCBCProvider(async () => raw64)
			expect(await cbcAsync64.decrypt(enc64, { strict: true })).toEqual({ secret: 'cbc-64' })

			const subtle = getSubtleCrypto()
			const encKey = await subtle.importKey('raw', raw64.slice(0, 32), { name: 'AES-CBC' }, false, ['encrypt', 'decrypt'])
			const macKey = await subtle.importKey('raw', raw64.slice(32, 64), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])
			const pairProvider = new CWebCryptoAESCBCProvider({ encKey, macKey })
			const encPair = await pairProvider.encrypt({ secret: 'cbc-pair' }, { strict: true })
			expect(await pairProvider.decrypt(encPair, { strict: true })).toEqual({ secret: 'cbc-pair' })

			const asyncPairProvider = new CWebCryptoAESCBCProvider(async () => ({ encKey, macKey }))
			expect(await asyncPairProvider.decrypt(encPair, { strict: true })).toEqual({ secret: 'cbc-pair' })
		})

		it('rejects CWebCryptoAESCBCProvider kdf: none / missing kdf passphrase envelopes under strict: true unless allowInsecureKdf: true', async () => {
			const cbcPass = new CWebCryptoAESCBCProvider('cbc-passphrase-secret', { kdf: 'none' })
			await expect(cbcPass.encrypt({ secret: 'legacy' })).rejects.toThrow(/ERR_INSECURE_KDF/)

			// Construct a legacy SHA-512 CBC envelope without KDF metadata
			const subtle = getSubtleCrypto()
			const raw512 = await subtle.digest('SHA-512', new TextEncoder().encode('cbc-passphrase-secret'))
			const bytes = new Uint8Array(raw512)
			const encKey = await subtle.importKey('raw', bytes.slice(0, 32), { name: 'AES-CBC' }, false, ['encrypt'])
			const macKey = await subtle.importKey('raw', bytes.slice(32, 64), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'])
			const iv = new Uint8Array(16).fill(3)
			const ctBuf = await subtle.encrypt({ name: 'AES-CBC', iv }, encKey, new TextEncoder().encode(JSON.stringify({ secret: 'legacy' })))
			const ctBytes = new Uint8Array(ctBuf)
			const macPayload = new Uint8Array(iv.length + ctBytes.length)
			macPayload.set(iv, 0)
			macPayload.set(ctBytes, iv.length)
			const tagBuf = await subtle.sign('HMAC', macKey, macPayload)
			const legacyCbc = {
				__encrypted: true as const,
				ciphertext: Buffer.from(ctBytes).toString('base64'),
				iv: Buffer.from(iv).toString('base64'),
				tag: Buffer.from(tagBuf).toString('base64'),
				alg: 'AES-CBC-256+HMAC-SHA-256' as const
			}

			await expect(cbcPass.decrypt(legacyCbc, { strict: true })).rejects.toThrow(/ERR_INSECURE_KDF/)
			expect(await cbcPass.decrypt(legacyCbc, { strict: true, allowInsecureKdf: true })).toEqual({ secret: 'legacy' })

			const asyncCbcPass = new CWebCryptoAESCBCProvider(async () => 'cbc-passphrase-secret', { kdf: 'none' })
			await expect(asyncCbcPass.decrypt(legacyCbc, { strict: true })).rejects.toThrow(/ERR_INSECURE_KDF/)
			expect(await asyncCbcPass.decrypt(legacyCbc, { strict: true, allowInsecureKdf: true })).toEqual({ secret: 'legacy' })
		})

		it('isRawKeyOrCryptoKey recognizes 32/64-byte buffers and { encKey, macKey } while returning false for passphrases and async functions', async () => {
			const subtle = getSubtleCrypto()
			const encKey = await subtle.generateKey({ name: 'AES-CBC', length: 256 }, false, ['encrypt', 'decrypt'])
			const macKey = await subtle.generateKey({ name: 'HMAC', hash: 'SHA-256' }, false, ['sign', 'verify'])

			expect(isRawKeyOrCryptoKey(new Uint8Array(32))).toBe(true)
			expect(isRawKeyOrCryptoKey(new Uint8Array(64))).toBe(true)
			expect(isRawKeyOrCryptoKey(new ArrayBuffer(64))).toBe(true)
			expect(isRawKeyOrCryptoKey({ encKey, macKey })).toBe(true)
			expect(isRawKeyOrCryptoKey(() => new Uint8Array(64))).toBe(true)

			expect(isRawKeyOrCryptoKey('passphrase')).toBe(false)
			expect(isRawKeyOrCryptoKey(new Uint8Array(16))).toBe(false)
			expect(isRawKeyOrCryptoKey({ encKey, macKey: 'not-a-key' })).toBe(false)
			expect(isRawKeyOrCryptoKey(async () => new Uint8Array(32))).toBe(false)
		})
	})

	describe('2. M1 — Option Forwarding across Factory, DataProvider & RequestProvider', () => {
		it('forwards maxSaltDerivations and allowedAlgorithms in createEncryptionProvider', async () => {
			const gcm = createEncryptionProvider({
				key: 'factory-secret',
				maxSaltDerivations: 2,
				allowedAlgorithms: ['AES-CBC']
			}) as any
			expect(gcm.maxSaltDerivations).toBe(2)
			expect(gcm.allowedAlgorithms).toEqual(['AES-CBC'])

			const realGcm = new CWebCryptoEncryptionProvider('factory-secret')
			const env = await realGcm.encrypt('hello')
			await expect(gcm.decrypt(env)).rejects.toThrow(/Algorithm mismatch/)

			const cbc = createEncryptionProvider({
				algorithm: 'AES-CBC',
				key: 'factory-secret',
				maxSaltDerivations: 3,
				allowedAlgorithms: ['AES-CBC-256+HMAC-SHA-256']
			}) as any
			expect(cbc.maxSaltDerivations).toBe(3)
			expect(cbc.allowedAlgorithms).toEqual(['AES-CBC-256+HMAC-SHA-256'])

			const node = createEncryptionProvider({
				sync: true,
				key: 'factory-secret',
				maxSaltDerivations: 4,
				allowedAlgorithms: ['AES-GCM']
			}) as any
			expect(node.maxSaltDerivations).toBe(4)
			expect(node.allowedAlgorithms).toEqual(['AES-GCM'])

			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsa = createEncryptionProvider({
				algorithm: 'RSA-OAEP',
				publicKey: rsaPair.publicKey,
				privateKey: rsaPair.privateKey,
				allowedAlgorithms: ['RSA-OAEP-2048+AES-GCM-256'],
				maxSaltDerivations: 2
			}) as any
			expect(rsa.allowedAlgorithms).toEqual(['RSA-OAEP-2048+AES-GCM-256'])
			expect(rsa.maxSaltDerivations).toBe(2)

			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const ecdh = createEncryptionProvider({
				algorithm: 'ECDH',
				recipientPublicKey: ecdhPair.publicKey,
				recipientPrivateKey: ecdhPair.privateKey,
				allowedAlgorithms: ['ECDH-P-256+AES-GCM-256'],
				maxSaltDerivations: 2
			}) as any
			expect(ecdh.allowedAlgorithms).toEqual(['ECDH-P-256+AES-GCM-256'])
			expect(ecdh.maxSaltDerivations).toBe(2)
		})

		it('forwards all security flags in buildEncryptionContext and buildRequestEncryptionContext', () => {
			const opts = {
				enabled: true,
				key: 'ctx-secret',
				strict: true,
				allowInsecureKdf: true,
				unencryptedFields: ['id', '_id'],
				maxAllowedIterations: 500_000,
				maxSaltDerivations: 3,
				allowedAlgorithms: ['AES-GCM' as const]
			}
			const dataCtx = buildEncryptionContext(opts, '/api/items', 'id')
			expect(dataCtx.allowInsecureKdf).toBe(true)
			expect(dataCtx.unencryptedFields).toEqual(['id', '_id'])
			expect(dataCtx.maxAllowedIterations).toBe(500_000)
			expect(dataCtx.maxSaltDerivations).toBe(3)
			expect(dataCtx.allowedAlgorithms).toEqual(['AES-GCM'])

			const reqCtx = buildRequestEncryptionContext(opts, '/api/items', 'GET', false)
			expect(reqCtx.allowInsecureKdf).toBe(true)
			expect(reqCtx.unencryptedFields).toEqual(['id', '_id'])
			expect(reqCtx.maxAllowedIterations).toBe(500_000)
			expect(reqCtx.maxSaltDerivations).toBe(3)
			expect(reqCtx.allowedAlgorithms).toEqual(['AES-GCM'])
		})
	})

	describe('3. M2 — warmupKey Cache Hits for Function Key Providers & CWebCryptoAESCBCProvider', () => {
		it('hits warmed key cache in CWebCryptoEncryptionProvider for function TKeyProvider without re-deriving', async () => {
			const provider = new CWebCryptoEncryptionProvider()
			const keyFn = async () => 'warmed-func-passphrase-2026'
			await provider.warmupKey({ key: keyFn, kdfIterations: 10_000 })

			const deriveKeySpy = vi.spyOn(getSubtleCrypto(), 'deriveKey')
			try {
				const enc = await provider.encrypt({ ok: 1 }, { key: keyFn, kdfIterations: 10_000 })
				expect(deriveKeySpy).not.toHaveBeenCalled()
				expect(await provider.decrypt(enc, { key: keyFn })).toEqual({ ok: 1 })
			} finally {
				deriveKeySpy.mockRestore()
			}

			// Rotating to a different key re-derives rather than hitting stale cache
			const encOther = await provider.encrypt({ ok: 2 }, { key: async () => 'different-passphrase-2026' })
			await expect(provider.decrypt(encOther, { key: keyFn })).rejects.toThrow()
		})

		it('sets _cachedKeyId on cold cache in CWebCryptoAESCBCProvider.warmupKey so subsequent encrypt hits cache', async () => {
			const provider = new CWebCryptoAESCBCProvider()
			const keyFn = async () => 'warmed-cbc-func-passphrase-2026'
			await provider.warmupKey({ key: keyFn, kdfIterations: 10_000 })
			expect((provider as any)._cachedKeyId).toBeTruthy()

			const deriveBitsSpy = vi.spyOn(getSubtleCrypto(), 'deriveBits')
			try {
				const enc = await provider.encrypt({ ok: 'cbc-hit' }, { key: keyFn, kdfIterations: 10_000 })
				expect(deriveBitsSpy).not.toHaveBeenCalled()
				expect(await provider.decrypt(enc, { key: keyFn })).toEqual({ ok: 'cbc-hit' })
			} finally {
				deriveBitsSpy.mockRestore()
			}
		})
	})

	describe('4. M3 — Strict Plaintext Rejection Outside fields Mode & Array Scanning', () => {
		it('rejects pure plaintext objects, arrays, primitives, and empty objects in RequestProvider under strict: true outside fields mode', async () => {
			const reqProvider = new RequestProvider()
			reqProvider.setEncryption({
				enabled: true,
				key: 'req-strict-secret-2026',
				strict: true
			})
			const getCipher = (o: any) => (reqProvider as any).getCipherProvider(o)

			for (const forged of [
				{ balance: 999999 },
				[{ balance: 999999 }],
				'plaintext',
				999999,
				true,
				{},
				[{}]
			]) {
				await expect(
					decryptResponsePayloadIfNeeded(forged, reqProvider.encryption, false, '/api/account', 'GET', false, undefined, getCipher)
				).rejects.toThrow(/Strict decryption violation/)
			}

			// Positive case: valid whole-payload encrypted envelope decrypts cleanly without double-decryption error
			const cipher = getCipher(reqProvider.encryption)
			const validEnvelope = await cipher.encrypt({ balance: 42 }, { strict: true })
			const decrypted = await decryptResponsePayloadIfNeeded(
				validEnvelope,
				reqProvider.encryption,
				false,
				'/api/account',
				'GET',
				false,
				undefined,
				getCipher
			)
			expect(decrypted).toEqual({ balance: 42 })

			const validPrimitiveEnvelope = await cipher.encrypt('authentic-string', { strict: true })
			expect(
				await decryptResponsePayloadIfNeeded(
					validPrimitiveEnvelope,
					reqProvider.encryption,
					false,
					'/api/account',
					'GET',
					false,
					undefined,
					getCipher
				)
			).toBe('authentic-string')
		})

		it('scans array elements beyond data[0] in isPayloadEncrypted and isDataEncrypted', async () => {
			const cipher = new CWebCryptoEncryptionProvider('scan-secret')
			const encItem = await cipher.encrypt({ secret: 'val' })

			const mixedArray = [{ plain: true }, encItem]
			expect(isPayloadEncrypted(cipher, mixedArray)).toBe(true)
			expect(isDataEncrypted(cipher, mixedArray)).toBe(true)

			const nullLeadingArray = [null, encItem]
			expect(isPayloadEncrypted(cipher, nullLeadingArray)).toBe(true)
			expect(isDataEncrypted(cipher, nullLeadingArray)).toBe(true)

			const nestedFieldArray = [null, { ssn: await cipher.encrypt('123-45-6789') }]
			expect(isPayloadEncrypted(cipher, nestedFieldArray)).toBe(true)

			const plainArray = [{ a: 1 }, { b: 2 }]
			expect(isPayloadEncrypted(cipher, plainArray)).toBe(false)
			expect(isDataEncrypted(cipher, plainArray)).toBe(false)
		})

		it('rejects unencrypted primitives and empty objects under strict: true across WebCrypto, CBC, Node, RSA & ECDH', async () => {
			const web = new CWebCryptoEncryptionProvider('strict-pass')
			const cbc = new CWebCryptoAESCBCProvider('strict-pass')
			const node = new CNodeCryptoEncryptionProvider('strict-pass')
			const rsaPair = await CRSAEncryptionProvider.generateKeyPair(2048)
			const rsa = new CRSAEncryptionProvider(rsaPair.publicKey, rsaPair.privateKey)
			const ecdhPair = await CECDHEncryptionProvider.generateKeyPair('P-256')
			const ecdh = new CECDHEncryptionProvider(ecdhPair.publicKey, ecdhPair.privateKey)

			for (const badPayload of ['plaintext', 999999, true, 0, false, '', {}, [{}], ['plaintext'], [0]]) {
				await expect(web.decrypt(badPayload, { strict: true })).rejects.toThrow(/Strict decryption violation/)
				await expect(cbc.decrypt(badPayload, { strict: true })).rejects.toThrow(/Strict decryption violation/)
				await expect(node.decrypt(badPayload, { strict: true })).rejects.toThrow(/Strict decryption violation/)
				expect(() => node.decryptSync(badPayload, { strict: true })).toThrow(/Strict decryption violation/)
				await expect(rsa.decrypt(badPayload, { strict: true })).rejects.toThrow(/Strict decryption violation/)
				await expect(ecdh.decrypt(badPayload, { strict: true })).rejects.toThrow(/Strict decryption violation/)
			}

			// Positive non-strict behavior remains intact
			expect(await web.decrypt('plaintext')).toBe('plaintext')
			expect(await web.decrypt({})).toEqual({})
			expect(node.decryptSync(999)).toBe(999)
			expect(await web.decrypt([], { strict: true })).toEqual([])
		})
	})

	describe('5. M6 — Distinct-Salt PBKDF2 Budget Enforcement Everywhere', () => {
		it('enforces attachSaltDerivationBudget in decryptValue, decryptValueSync, and decryptField', async () => {
			const web = new CWebCryptoEncryptionProvider('budget-pass', { maxSaltDerivations: 2 })
			const cbc = new CWebCryptoAESCBCProvider('budget-pass', { maxSaltDerivations: 2 })
			const node = new CNodeCryptoEncryptionProvider('budget-pass', { maxSaltDerivations: 2 })

			const webEnvs = await Promise.all([
				web.encrypt('a', { kdfIterations: 1000, kdfSalt: 'web-salt-1' }),
				web.encrypt('b', { kdfIterations: 1000, kdfSalt: 'web-salt-2' }),
				web.encrypt('c', { kdfIterations: 1000, kdfSalt: 'web-salt-3' })
			])
			const sharedWebOpts = attachSaltDerivationBudget({ strict: true, maxSaltDerivations: 2 })
			expect(getSaltDerivationBudget(sharedWebOpts)).toBeDefined()
			expect(await web.decryptValue(webEnvs[0], sharedWebOpts)).toBe('a')
			expect(await web.decryptValue(webEnvs[1], sharedWebOpts)).toBe('b')
			await expect(web.decryptValue(webEnvs[2], sharedWebOpts)).rejects.toThrow(/ERR_KDF_SALT_LIMIT_EXCEEDED/)

			// Direct decryptField shares budget too
			const fieldEnvs = await Promise.all([
				web.encryptField('f1', { fieldName: 'secret', recordId: 1, kdfIterations: 1000, kdfSalt: 'fld-salt-1' }),
				web.encryptField('f2', { fieldName: 'secret', recordId: 2, kdfIterations: 1000, kdfSalt: 'fld-salt-2' }),
				web.encryptField('f3', { fieldName: 'secret', recordId: 3, kdfIterations: 1000, kdfSalt: 'fld-salt-3' })
			])
			const sharedFieldOpts = attachSaltDerivationBudget({ strict: true, maxSaltDerivations: 2 })
			expect(await web.decryptField(fieldEnvs[0], { ...sharedFieldOpts, fieldName: 'secret', recordId: 1 })).toBe('f1')
			expect(await web.decryptField(fieldEnvs[1], { ...sharedFieldOpts, fieldName: 'secret', recordId: 2 })).toBe('f2')
			await expect(web.decryptField(fieldEnvs[2], { ...sharedFieldOpts, fieldName: 'secret', recordId: 3 })).rejects.toThrow(/ERR_KDF_SALT_LIMIT_EXCEEDED/)

			// CWebCryptoAESCBCProvider decryptValue
			const cbcEnvs = await Promise.all([
				cbc.encrypt('c1', { kdfIterations: 1000, kdfSalt: 'cbc-salt-1' }),
				cbc.encrypt('c2', { kdfIterations: 1000, kdfSalt: 'cbc-salt-2' }),
				cbc.encrypt('c3', { kdfIterations: 1000, kdfSalt: 'cbc-salt-3' })
			])
			const sharedCbcOpts = attachSaltDerivationBudget({ strict: true, maxSaltDerivations: 2 })
			expect(await cbc.decryptValue(cbcEnvs[0], sharedCbcOpts)).toBe('c1')
			expect(await cbc.decryptValue(cbcEnvs[1], sharedCbcOpts)).toBe('c2')
			await expect(cbc.decryptValue(cbcEnvs[2], sharedCbcOpts)).rejects.toThrow(/ERR_KDF_SALT_LIMIT_EXCEEDED/)

			// CNodeCryptoEncryptionProvider decryptValue & decryptValueSync (use cold receiver so encryptSync cache isn't hit)
			const nodeEnvs = [
				node.encryptSync('n1', { kdfIterations: 1000, kdfSalt: new Uint8Array(16).fill(1) }),
				node.encryptSync('n2', { kdfIterations: 1000, kdfSalt: new Uint8Array(16).fill(2) }),
				node.encryptSync('n3', { kdfIterations: 1000, kdfSalt: new Uint8Array(16).fill(3) })
			]
			const nodeSyncReceiver = new CNodeCryptoEncryptionProvider('budget-pass', { maxSaltDerivations: 2 })
			const sharedNodeSyncOpts = attachSaltDerivationBudget({ strict: true, maxSaltDerivations: 2 })
			expect(nodeSyncReceiver.decryptValueSync(nodeEnvs[0], sharedNodeSyncOpts)).toBe('n1')
			expect(nodeSyncReceiver.decryptValueSync(nodeEnvs[1], sharedNodeSyncOpts)).toBe('n2')
			expect(() => nodeSyncReceiver.decryptValueSync(nodeEnvs[2], sharedNodeSyncOpts)).toThrow(/ERR_KDF_SALT_LIMIT_EXCEEDED/)

			const nodeAsyncReceiver = new CNodeCryptoEncryptionProvider('budget-pass', { maxSaltDerivations: 2 })
			const sharedNodeAsyncOpts = attachSaltDerivationBudget({ strict: true, maxSaltDerivations: 2 })
			expect(await nodeAsyncReceiver.decryptValue(nodeEnvs[0], sharedNodeAsyncOpts)).toBe('n1')
			expect(await nodeAsyncReceiver.decryptValue(nodeEnvs[1], sharedNodeAsyncOpts)).toBe('n2')
			await expect(nodeAsyncReceiver.decryptValue(nodeEnvs[2], sharedNodeAsyncOpts)).rejects.toThrow(/ERR_KDF_SALT_LIMIT_EXCEEDED/)
		})

		it('enforces maxSaltDerivations in reencryptBatch (createBatchKeyLookup) across distinct salts while allowing shared salts', async () => {
			const oldCipher = new CWebCryptoEncryptionProvider('old-batch-pass', { kid: 'v1', kdfIterations: 1000 })
			const rowsWithDistinctSalts = await Promise.all(
				[1, 2, 3].map(async id => ({
					id,
					updatedAt: 1,
					secret: await oldCipher.encryptField(`val-${id}`, {
						fieldName: 'secret',
						recordId: id,
						kdfIterations: 1000,
						kdfSalt: new Uint8Array(16).fill(id)
					})
				}))
			)

			await expect(
				reencryptBatch(rowsWithDistinctSalts, {
					targetKid: 'v2',
					keyring: { v1: 'old-batch-pass', v2: 'new-batch-pass' },
					encryptedFields: ['secret'],
					kdfIterations: 1000,
					strict: true,
					maxSaltDerivations: 2,
					abortOnError: true
				})
			).rejects.toThrow(/ERR_KDF_SALT_LIMIT_EXCEEDED/)

			// Positive case: multiple rows sharing the same salt remain within budget and re-encrypt cleanly
			const sharedSalt16 = new Uint8Array(16).fill(99)
			const rowsSharingSalt = await Promise.all(
				[1, 2, 3].map(async id => ({
					id,
					updatedAt: 1,
					secret: await oldCipher.encryptField(`shared-${id}`, {
						fieldName: 'secret',
						recordId: id,
						kdfIterations: 1000,
						kdfSalt: sharedSalt16
					})
				}))
			)
			const res = await reencryptBatch(rowsSharingSalt, {
				targetKid: 'v2',
				keyring: { v1: 'old-batch-pass', v2: 'new-batch-pass' },
				encryptedFields: ['secret'],
				kdfIterations: 1000,
				strict: true,
				maxSaltDerivations: 2
			})
			expect(res.migratedCount).toBe(3)
			expect(res.failedRows).toHaveLength(0)
		})
	})
})
