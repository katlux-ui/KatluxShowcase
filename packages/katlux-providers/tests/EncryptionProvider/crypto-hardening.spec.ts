import { describe, it, expect, vi, beforeEach } from 'vitest'
import {
	CKeyManager,
	CWebCryptoEncryptionProvider,
	CNodeCryptoEncryptionProvider,
	CWebCryptoAESCBCProvider,
	createEncryptionStream,
	createDecryptionStream,
	reencryptBatch,
	reencryptDataset,
	CLocalStorageKeyPinningStore,
	CMemoryKeyPinningStore
} from '../../services/EncryptionProvider/index'
import type {
	IEncryptedPayload,
	ISignedKeyResetAttestation
} from '../../services/EncryptionProvider/types'

describe('Cryptographic Primitives, Key Lifecycle & Storage Hardening', () => {
	const passphrase = 'test-master-passphrase-2026!'

	// ── 1. KDF & Iteration Guardrails ──────────────────────────────────────────
	describe('1. KDF & Iteration Guardrails', () => {
		it('rejects envelope with missing or none kdf in strict: true mode (WebCrypto & NodeCrypto)', async () => {
			const webProvider = new CWebCryptoEncryptionProvider(passphrase)
			const nodeProvider = new CNodeCryptoEncryptionProvider(passphrase)

			// Legacy envelope with kdf missing (defaults to none / raw SHA-256)
			const legacyEnvelope: IEncryptedPayload = {
				__encrypted: true,
				alg: 'AES-GCM',
				ciphertext: 'dGVzdC1jaXBoZXJ0ZXh0',
				iv: 'MDEyMzQ1Njc4OWFi',
				tag: 'MDEyMzQ1Njc4OWFiY2RlZg=='
			}

			// In strict: true mode without allowInsecureKdf, WebCrypto must reject with ERR_INSECURE_KDF
			await expect(
				webProvider.decrypt(legacyEnvelope, { strict: true })
			).rejects.toThrow(/ERR_INSECURE_KDF/)

			await expect(
				webProvider.decryptValue(legacyEnvelope, { strict: true })
			).rejects.toThrow(/ERR_INSECURE_KDF/)

			// NodeCrypto must also reject under strict mode
			await expect(
				nodeProvider.decrypt(legacyEnvelope, { strict: true })
			).rejects.toThrow(/ERR_INSECURE_KDF/)

			expect(() =>
				nodeProvider.decryptValueSync(legacyEnvelope, { strict: true })
			).toThrow(/ERR_INSECURE_KDF/)
		})

		it('allows kdf: "none" in strict mode when allowInsecureKdf: true is explicitly provided (decryption-only)', async () => {
			const webProvider = new CWebCryptoEncryptionProvider(passphrase)
			const plainText = { secret: 'legacy-data-123' }

			// Encrypt with kdf: 'none' is unconditionally blocked
			const blockedProvider = new CWebCryptoEncryptionProvider(passphrase, { kdf: 'none', allowInsecureKdf: true })
			await expect(blockedProvider.encrypt(plainText)).rejects.toThrow(/ERR_INSECURE_KDF/)

			// Construct a legacy unsalted SHA-256 envelope
			const subtle = (globalThis as any).crypto.subtle
			const enc = new TextEncoder()
			const keyHash = await subtle.digest('SHA-256', enc.encode(passphrase))
			const cryptoKey = await subtle.importKey('raw', keyHash, { name: 'AES-GCM' }, false, ['encrypt'])
			const iv = (globalThis as any).crypto.getRandomValues(new Uint8Array(12))
			const ciphertextBuf = await subtle.encrypt({ name: 'AES-GCM', iv }, cryptoKey, enc.encode(JSON.stringify(plainText)))
			const legacyEnvelope: IEncryptedPayload = {
				__encrypted: true,
				ciphertext: CKeyManager.toBase64(ciphertextBuf),
				iv: CKeyManager.toBase64(iv),
				alg: 'AES-GCM'
			}

			// Rejected in both non-strict and strict: true modes without allowInsecureKdf: true
			await expect(webProvider.decrypt(legacyEnvelope)).rejects.toThrow(/ERR_INSECURE_KDF/)
			await expect(webProvider.decrypt(legacyEnvelope, { strict: true })).rejects.toThrow(/ERR_INSECURE_KDF/)

			// With allowInsecureKdf: true, it successfully decrypts (and warns)
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			try {
				const decrypted = await webProvider.decrypt(legacyEnvelope, {
					strict: true,
					allowInsecureKdf: true
				})
				expect(decrypted).toEqual(plainText)
				expect(warnSpy).toHaveBeenCalledWith(expect.stringContaining('WARNING: Decrypting a legacy envelope with no KDF'))
			} finally {
				warnSpy.mockRestore()
			}
		})

		it('enforces PBKDF2 iteration ceiling (default 1,000,000) and rejects excessive iterations with ERR_EXCESSIVE_KDF_ITERATIONS', async () => {
			const webProvider = new CWebCryptoEncryptionProvider(passphrase)
			const nodeProvider = new CNodeCryptoEncryptionProvider(passphrase)

			// Malicious envelope specifying 1,500,000 iterations to cause CPU exhaustion DoS
			const maliciousEnvelope: IEncryptedPayload = {
				__encrypted: true,
				alg: 'AES-GCM',
				ciphertext: 'dGVzdC1jaXBoZXJ0ZXh0',
				iv: 'MDEyMzQ1Njc4OWFi',
				tag: 'MDEyMzQ1Njc4OWFiY2RlZg==',
				kdf: 'PBKDF2',
				salt: 'MDEyMzQ1Njc4OWFiY2RlZg==',
				iter: 1_500_000
			}

			// WebCrypto rejects with ERR_EXCESSIVE_KDF_ITERATIONS
			await expect(
				webProvider.decrypt(maliciousEnvelope)
			).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)

			await expect(
				webProvider.decryptValue(maliciousEnvelope)
			).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)

			// NodeCrypto rejects with ERR_EXCESSIVE_KDF_ITERATIONS
			await expect(
				nodeProvider.decrypt(maliciousEnvelope)
			).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)

			expect(() =>
				nodeProvider.decryptValueSync(maliciousEnvelope)
			).toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
		})

		it('permits OWASP 600,000 iterations by default and enforces explicit maxAllowedIterations ceilings', async () => {
			const owaspProvider = new CWebCryptoEncryptionProvider(passphrase)

			// Encrypt with OWASP-recommended 600,000 iterations
			const owaspEncrypted = await owaspProvider.encrypt(
				{ balance: 600 },
				{ kdfIterations: 600_000 }
			)
			expect(owaspEncrypted.iter).toBe(600_000)

			// Default provider permits 600,000 iterations (ceiling is 1,000,000)
			const owaspDecrypted = await owaspProvider.decrypt(owaspEncrypted)
			expect(owaspDecrypted).toEqual({ balance: 600 })

			// Explicit lower ceiling rejects 600,000 iterations
			const restrictedProvider = new CWebCryptoEncryptionProvider(passphrase, {
				maxAllowedIterations: 350_000
			})
			await expect(
				restrictedProvider.decrypt(owaspEncrypted)
			).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)

			// Explicit higher ceiling allows > 1,000,000 iterations
			const highIterProvider = new CWebCryptoEncryptionProvider(passphrase, {
				maxAllowedIterations: 1_200_000
			})
			await expect(
				owaspProvider.decrypt(owaspEncrypted, { maxAllowedIterations: 500_000 })
			).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
			expect(await highIterProvider.decrypt(owaspEncrypted)).toEqual({ balance: 600 })
		})
	})

	// ── 2. Key Extractability & CBC Cipher ─────────────────────────────────────
	describe('2. Key Extractability & CBC Cipher', () => {
		it('allows CWebCryptoAESCBCProvider to accept non-extractable key pairs { encKey, macKey }', async () => {
			const subtle = globalThis.crypto.subtle

			// Generate non-extractable AES-CBC key
			const encKey = await subtle.generateKey(
				{ name: 'AES-CBC', length: 256 },
				false, // extractable: false
				['encrypt', 'decrypt']
			)
			expect(encKey.extractable).toBe(false)

			// Generate non-extractable HMAC key
			const macKey = await subtle.generateKey(
				{ name: 'HMAC', hash: 'SHA-256' },
				false, // extractable: false
				['sign', 'verify']
			)
			expect(macKey.extractable).toBe(false)

			// Initialize CBC provider with non-extractable keypair
			const cbcProvider = new CWebCryptoAESCBCProvider({ encKey, macKey })

			const secretMessage = { patient: 'John Doe', condition: 'Confidential' }
			const encrypted = await cbcProvider.encrypt(secretMessage)

			expect(encrypted.alg).toBe('AES-CBC-256+HMAC-SHA-256')
			expect(encrypted.__encrypted).toBe(true)

			const decrypted = await cbcProvider.decrypt(encrypted)
			expect(decrypted).toEqual(secretMessage)
		})

		it('enforces allowedKids whitelist in CBC provider decryptValue', async () => {
			const cbcProvider = new CWebCryptoAESCBCProvider(passphrase, {
				kid: 'trusted-cbc-key-v1',
				allowedKids: ['trusted-cbc-key-v1']
			})

			const payload = await cbcProvider.encrypt({ note: 'Secure document' })
			expect(payload.kid).toBe('trusted-cbc-key-v1')

			// Decrypts successfully with authorized kid
			const valid = await cbcProvider.decrypt(payload)
			expect(valid).toEqual({ note: 'Secure document' })

			// Tampered envelope with unauthorized kid is rejected
			const forgedPayload: IEncryptedPayload = {
				...payload,
				kid: 'untrusted-cbc-attacker-key'
			}

			await expect(
				cbcProvider.decrypt(forgedPayload)
			).rejects.toThrow(/Unauthorized key: kid 'untrusted-cbc-attacker-key' is not in allowedKids/)

			await expect(
				cbcProvider.decryptValue(forgedPayload)
			).rejects.toThrow(/Unauthorized key: kid 'untrusted-cbc-attacker-key' is not in allowedKids/)
		})
	})

	// ── 3. Stream Cipher Key Semantics ─────────────────────────────────────────
	describe('3. Stream Cipher Key Semantics', () => {
		async function streamToBytes(
			readable: ReadableStream<Uint8Array>,
			writable: WritableStream<Uint8Array>,
			chunks: Uint8Array[]
		): Promise<Uint8Array> {
			const writer = writable.getWriter()
			const reader = readable.getReader()

			const writePromise = (async () => {
				for (const c of chunks) {
					await writer.write(c)
				}
				await writer.close()
			})()

			const outChunks: Uint8Array[] = []
			while (true) {
				const { done, value } = await reader.read()
				if (done) break
				if (value) outChunks.push(value)
			}
			await writePromise

			const totalLen = outChunks.reduce((acc, c) => acc + c.length, 0)
			const res = new Uint8Array(totalLen)
			let off = 0
			for (const c of outChunks) {
				res.set(c, off)
				off += c.length
			}
			return res
		}

		it('derives a 256-bit AES-KW key from a human passphrase via PBKDF2 for stream encryption/decryption', async () => {
			const streamPassphrase = 'human-readable-stream-passphrase-2026'
			const originalData = new TextEncoder().encode('Large streaming chunk data payload to be encrypted via Web Streams')

			const encStream = await createEncryptionStream({
				key: streamPassphrase,
				chunkSize: 4096
			})

			const ciphertext = await streamToBytes(encStream.readable, encStream.writable, [originalData])
			expect(ciphertext.length).toBeGreaterThan(originalData.length)

			// Decrypt using the same human passphrase
			const decStream = await createDecryptionStream({
				key: streamPassphrase
			})

			const decrypted = await streamToBytes(decStream.readable, decStream.writable, [ciphertext])
			expect(new TextDecoder().decode(decrypted)).toBe('Large streaming chunk data payload to be encrypted via Web Streams')
		})
	})

	// ── 4. Migration Tool Resilience (reencryptDataset.ts) ───────────────────────
	describe('4. Migration Tool Resilience', () => {
		it('returns success: false and aborted: true when reencryptDataset is cancelled via AbortSignal', async () => {
			const controller = new AbortController()

			// Pre-abort the signal
			controller.abort()

			const mockRows = [
				{ id: '1', version: 1, secret: { __encrypted: true, kid: 'v1', alg: 'AES-GCM', ciphertext: 'a', iv: 'b' } }
			]

			const result = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v1: 'pass-v1', v2: 'pass-v2' },
				encryptedFields: ['secret'],
				fetchBatch: async () => ({ rows: mockRows }),
				updateRow: async () => true,
				signal: controller.signal
			})

			expect(result.success).toBe(false)
			expect(result.aborted).toBe(true)
			expect(result.completed).toBe(false)
		})

		it('returns aborted: true in reencryptBatch when signal is aborted', async () => {
			const controller = new AbortController()
			controller.abort()

			const rows = [
				{ id: '1', version: 1, secret: { __encrypted: true, kid: 'v1', alg: 'AES-GCM', ciphertext: 'a', iv: 'b' } }
			]

			const batchRes = await reencryptBatch(rows, {
				targetKid: 'v2',
				keyring: { v1: 'pass-v1', v2: 'pass-v2' },
				encryptedFields: ['secret'],
				signal: controller.signal
			})

			expect(batchRes.aborted).toBe(true)
		})

		it('reencryptBatch flags records lacking version field in strict: true mode', async () => {
			const rows = [
				{ id: 'rec-no-version', secret: { __encrypted: true, kid: 'v1', alg: 'AES-GCM', ciphertext: 'a', iv: 'b' } }
			]

			const batchRes = await reencryptBatch(rows, {
				targetKid: 'v2',
				keyring: { v1: 'pass-v1', v2: 'pass-v2' },
				encryptedFields: ['secret'],
				strict: true
			})

			expect(batchRes.failedRows.length).toBe(1)
			expect(String(batchRes.failedRows[0].error)).toMatch(/lacks required concurrency version field/)
		})

		it('supports async onProgress callback with persistent checkpoint payload', async () => {
			const checkpoints: any[] = []

			const provider = new CWebCryptoEncryptionProvider('v1-pass')
			const env1 = await provider.encrypt('secret-1', { kid: 'v1' })
			const env2 = await provider.encrypt('secret-2', { kid: 'v1' })

			const mockRows = [
				{ id: 'row-1', version: 1, secret: env1 },
				{ id: 'row-2', version: 1, secret: env2 }
			]

			let fetched = false
			const result = await reencryptDataset({
				targetKid: 'v2',
				keyring: { v1: 'v1-pass', v2: 'v2-pass' },
				encryptedFields: ['secret'],
				allowUnboundAadFallback: true,
				fetchBatch: async () => {
					if (!fetched) {
						fetched = true
						return { rows: mockRows, totalCount: 2 }
					}
					return { rows: [] }
				},
				updateRow: async () => true,
				onProgress: async (progress) => {
					// Simulate async checkpoint persistence
					await new Promise((r) => setTimeout(r, 10))
					checkpoints.push(progress.checkpoint)
				}
			})

			expect(result.success).toBe(true)
			expect(checkpoints.length).toBe(1)
			expect(checkpoints[0]).toEqual({
				lastProcessedId: 'row-2',
				count: 2
			})
		})
	})

	// ── 5. Key Pinning Hardening & Attestation ─────────────────────────────────
	describe('5. Key Pinning Hardening & Attestation', () => {
		it('CKeyManager.verifyAttestation rejects attestations with version !== 1', async () => {
			const authorityPair = await CKeyManager.generateECDHKeyPair('P-256')
			// Generate signing authority key
			const signAuthorityPair = await globalThis.crypto.subtle.generateKey(
				{ name: 'ECDSA', namedCurve: 'P-256' },
				true,
				['sign', 'verify']
			)
			const authorityPubSpki = await globalThis.crypto.subtle.exportKey('spki', signAuthorityPair.publicKey)
			const authFp = await CKeyManager.getKeyFingerprint(signAuthorityPair.publicKey)

			const invalidAttestation: any = {
				version: 2, // invalid version
				entityId: 'user-001',
				oldFingerprint: 'SHA256:old',
				newFingerprint: 'SHA256:new',
				sequence: 1,
				issuedAt: Date.now(),
				expiresAt: Date.now() + 60_000,
				authorityFingerprint: authFp
			}

			const sig = await CKeyManager.sign(invalidAttestation, signAuthorityPair.privateKey)
			const signedAttestation: ISignedKeyResetAttestation = {
				attestation: invalidAttestation,
				signature: sig
			}

			await expect(
				CKeyManager.verifyAttestation(signedAttestation, {
					[authFp]: signAuthorityPair.publicKey
				})
			).rejects.toThrow(/ERR_KEY_ATTESTATION_INVALID: Unsupported attestation version "2"/)
		})

		it('CKeyManager.verifyAttestation passes when version === 1 and signature is valid', async () => {
			const signAuthorityPair = await globalThis.crypto.subtle.generateKey(
				{ name: 'ECDSA', namedCurve: 'P-256' },
				true,
				['sign', 'verify']
			)
			const authorityPubSpki = await globalThis.crypto.subtle.exportKey('spki', signAuthorityPair.publicKey)
			const authFp = await CKeyManager.getKeyFingerprint(signAuthorityPair.publicKey)

			const signed = await CKeyManager.signKeyResetAttestation(
				{
					entityId: 'user-002',
					oldFingerprint: 'SHA256:old-fp',
					newFingerprint: 'SHA256:new-fp',
					sequence: 1,
					expiresAt: Date.now() + 60_000,
					authorityFingerprint: authFp
				},
				signAuthorityPair.privateKey,
				signAuthorityPair.publicKey
			)

			const verified = await CKeyManager.verifyAttestation(signed, {
				[authFp]: signAuthorityPair.publicKey
			})
			expect(verified.version).toBe(1)
			expect(verified.entityId).toBe('user-002')
		})

		it('CLocalStorageKeyPinningStore throws ERR_SSR_STORAGE_UNAVAILABLE in SSR environments without localStorage', async () => {
			const store = new CLocalStorageKeyPinningStore('ssr-test')

			// Temporarily simulate SSR environment where localStorage is undefined
			const originalLocalStorage = globalThis.localStorage
			try {
				delete (globalThis as Record<string, unknown>).localStorage

				await expect(store.get('entity-1')).rejects.toThrow(/ERR_SSR_STORAGE_UNAVAILABLE/)
				await expect(
					store.compareAndSet('entity-1', null, {
						entityId: 'entity-1',
						fingerprint: 'fp',
						pinnedAt: Date.now(),
						attestationSequence: 0
					})
				).rejects.toThrow(/ERR_SSR_STORAGE_UNAVAILABLE/)
				await expect(store.delete('entity-1')).rejects.toThrow(/ERR_SSR_STORAGE_UNAVAILABLE/)
				await expect(store.clear()).rejects.toThrow(/ERR_SSR_STORAGE_UNAVAILABLE/)
			} finally {
				globalThis.localStorage = originalLocalStorage
			}
		})
	})
})
