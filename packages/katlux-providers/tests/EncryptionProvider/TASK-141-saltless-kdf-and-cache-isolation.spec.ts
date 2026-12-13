import { describe, it, expect, vi } from 'vitest'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '#providers/EncryptionProvider/CWebCryptoAESCBCProvider'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import {
	createEncryptionStream,
	createDecryptionStream
} from '#providers/EncryptionProvider/CWebCryptoStreamCipher'
import { reencryptBatch } from '#providers/EncryptionProvider/reencryptDataset'
import {
	MIN_PBKDF2_ITERATIONS,
	DEFAULT_PBKDF2_ITERATIONS,
	assertValidPbkdf2Iterations,
	assertValidKdfSalt,
	assertValidKdfEnvelopePolicy,
	resolveAndValidatePbkdf2Iterations,
	attachSaltDerivationBudget,
	claimSaltDerivationSlotSync,
	acquireSaltDerivationSlot
} from '#providers/EncryptionProvider/cryptoUtils'
import type { IEncryptedPayload } from '#providers/EncryptionProvider/types'

async function runStream(chunks: Uint8Array[], stream: TransformStream<Uint8Array, Uint8Array>): Promise<Uint8Array> {
	const writer = stream.writable.getWriter()
	const reader = stream.readable.getReader()
	const output: Uint8Array[] = []
	const readAll = (async () => {
		while (true) {
			const { done, value } = await reader.read()
			if (done) break
			output.push(value)
		}
	})()
	const writeAll = (async () => {
		try {
			for (const chunk of chunks) {
				await writer.write(chunk)
			}
			await writer.close()
		} catch (err) {
			await writer.abort(err).catch(() => {})
			throw err
		}
	})()
	await Promise.all([writeAll, readAll])
	const total = output.reduce((acc, c) => acc + c.byteLength, 0)
	const merged = new Uint8Array(total)
	let offset = 0
	for (const c of output) {
		merged.set(c, offset)
		offset += c.byteLength
	}
	return merged
}

describe('TASK-141: Saltless PBKDF2/HKDF Rejection, KDF Floor/Ceiling Validation & Cache Isolation', () => {
	const secret = 'task-141-master-passphrase-secret!'
	const validIv12 = CKeyManager.toBase64(new Uint8Array(12).fill(7))
	const validIv16 = CKeyManager.toBase64(new Uint8Array(16).fill(8))
	const validTag16 = CKeyManager.toBase64(new Uint8Array(16).fill(9))
	const validTag32 = CKeyManager.toBase64(new Uint8Array(32).fill(10))
	const validSalt16 = CKeyManager.toBase64(new Uint8Array(16).fill(11))
	const dummyCiphertext = CKeyManager.toBase64(new Uint8Array(32).fill(12))

	describe('1. Unified KDF floor / ceiling / salt validator (cryptoUtils)', () => {
		it('rejects missing, empty, or whitespace KDF salts for PBKDF2 and HKDF', () => {
			for (const kdf of ['PBKDF2', 'pbkdf2', 'HKDF', 'hkdf']) {
				expect(() => assertValidKdfSalt(kdf, undefined)).toThrow(/ERR_MISSING_KDF_SALT/)
				expect(() => assertValidKdfSalt(kdf, null)).toThrow(/ERR_MISSING_KDF_SALT/)
				expect(() => assertValidKdfSalt(kdf, '')).toThrow(/ERR_MISSING_KDF_SALT/)
				expect(() => assertValidKdfSalt(kdf, '   ')).toThrow(/ERR_MISSING_KDF_SALT/)
				expect(() => assertValidKdfSalt(kdf, new Uint8Array(0))).toThrow(/ERR_MISSING_KDF_SALT/)
				expect(() => assertValidKdfSalt(kdf, new ArrayBuffer(0))).toThrow(/ERR_MISSING_KDF_SALT/)
			}
			// Positive: non-empty string and binary salts pass, and 'none' does not require salt
			expect(() => assertValidKdfSalt('PBKDF2', validSalt16)).not.toThrow()
			expect(() => assertValidKdfSalt('HKDF', new Uint8Array(16).fill(1))).not.toThrow()
			expect(() => assertValidKdfSalt('none', undefined)).not.toThrow()
		})

		it('enforces PBKDF2 iteration floor and ceiling without silently clamping', () => {
			for (const bad of [0, -1, 1, 500, MIN_PBKDF2_ITERATIONS - 1, 1000.5, Number.NaN, '1000' as any]) {
				expect(() => assertValidPbkdf2Iterations(bad)).toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			}
			expect(() => assertValidPbkdf2Iterations(1_000_001)).toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
			expect(() => assertValidPbkdf2Iterations(Number.POSITIVE_INFINITY)).toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)

			// Nullish coalescing ensures explicit 0 is rejected rather than defaulting to 600,000
			expect(() => resolveAndValidatePbkdf2Iterations({ iterationsOverride: 0 })).toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			expect(() => resolveAndValidatePbkdf2Iterations({ optionsIterations: 1 })).toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)

			// Positive bounds
			expect(assertValidPbkdf2Iterations(MIN_PBKDF2_ITERATIONS)).toBe(MIN_PBKDF2_ITERATIONS)
			expect(assertValidPbkdf2Iterations(100_000)).toBe(100_000)
			expect(resolveAndValidatePbkdf2Iterations({})).toBe(DEFAULT_PBKDF2_ITERATIONS)
			expect(resolveAndValidatePbkdf2Iterations({ defaultIterations: 100_000 })).toBe(100_000)
		})

		it('validates combined envelope KDF policy consistently', () => {
			expect(() =>
				assertValidKdfEnvelopePolicy({ kdf: 'PBKDF2', salt: undefined, iterations: 1 })
			).toThrow(/ERR_MISSING_KDF_SALT/)
			expect(() =>
				assertValidKdfEnvelopePolicy({ kdf: 'PBKDF2', salt: validSalt16, iterations: 1 })
			).toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			expect(() =>
				assertValidKdfEnvelopePolicy({ kdf: 'PBKDF2', salt: validSalt16, iterations: 1_500_000 })
			).toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
			expect(() =>
				assertValidKdfEnvelopePolicy({ kdf: 'PBKDF2', salt: validSalt16, iterations: 100_000 })
			).not.toThrow()
		})
	})

	describe('2. Reject saltless PBKDF2/HKDF envelopes across all providers and reencryptBatch', () => {
		const saltlessGcmPbkdf2: IEncryptedPayload = {
			__encrypted: true,
			alg: 'AES-GCM',
			ciphertext: dummyCiphertext,
			iv: validIv12,
			tag: validTag16,
			kdf: 'PBKDF2',
			iter: 1
		}
		const saltlessGcmHkdf: IEncryptedPayload = {
			__encrypted: true,
			alg: 'AES-GCM',
			ciphertext: dummyCiphertext,
			iv: validIv12,
			tag: validTag16,
			kdf: 'HKDF'
		}
		const emptySaltGcmPbkdf2: IEncryptedPayload = {
			...saltlessGcmPbkdf2,
			salt: '   ',
			iter: 100_000
		}
		const saltlessCbcPbkdf2: IEncryptedPayload = {
			__encrypted: true,
			alg: 'AES-CBC-256+HMAC-SHA-256',
			ciphertext: dummyCiphertext,
			iv: validIv16,
			tag: validTag32,
			kdf: 'PBKDF2',
			iter: 1
		}
		const saltlessCbcHkdf: IEncryptedPayload = {
			__encrypted: true,
			alg: 'AES-CBC-256+HMAC-SHA-256',
			ciphertext: dummyCiphertext,
			iv: validIv16,
			tag: validTag32,
			kdf: 'HKDF'
		}

		it('rejects saltless PBKDF2 and HKDF envelopes in WebCrypto GCM, NodeCrypto (sync & async), and WebCrypto CBC', async () => {
			// Include constructor kdfSalt to prove inbound decrypt never falls back to provider kdfSalt
			const web = new CWebCryptoEncryptionProvider(secret, { kdfSalt: 'provider-default-salt' })
			const node = new CNodeCryptoEncryptionProvider(secret, { kdfSalt: 'provider-default-salt' })
			const cbc = new CWebCryptoAESCBCProvider(secret, { kdfSalt: 'provider-default-salt' })

			for (const bad of [saltlessGcmPbkdf2, saltlessGcmHkdf, emptySaltGcmPbkdf2]) {
				await expect(web.decrypt(bad)).rejects.toThrow(/ERR_MISSING_KDF_SALT/)
				await expect(web.decrypt(bad, { strict: true })).rejects.toThrow(/ERR_MISSING_KDF_SALT/)
				await expect(web.decryptValue(bad)).rejects.toThrow(/ERR_MISSING_KDF_SALT/)

				await expect(node.decrypt(bad)).rejects.toThrow(/ERR_MISSING_KDF_SALT/)
				await expect(node.decrypt(bad, { strict: true })).rejects.toThrow(/ERR_MISSING_KDF_SALT/)
				await expect(node.decryptValue(bad)).rejects.toThrow(/ERR_MISSING_KDF_SALT/)

				expect(() => node.decryptSync(bad)).toThrow(/ERR_MISSING_KDF_SALT/)
				expect(() => node.decryptSync(bad, { strict: true })).toThrow(/ERR_MISSING_KDF_SALT/)
				expect(() => node.decryptValueSync(bad)).toThrow(/ERR_MISSING_KDF_SALT/)
			}

			for (const badCbc of [saltlessCbcPbkdf2, saltlessCbcHkdf]) {
				await expect(cbc.decrypt(badCbc)).rejects.toThrow(/ERR_MISSING_KDF_SALT/)
				await expect(cbc.decrypt(badCbc, { strict: true })).rejects.toThrow(/ERR_MISSING_KDF_SALT/)
				await expect(cbc.decryptValue(badCbc)).rejects.toThrow(/ERR_MISSING_KDF_SALT/)
			}

			// Positive: valid salted PBKDF2 and HKDF envelopes still decrypt cleanly
			const webSalted = await web.encrypt({ ok: 'web' }, { kdfIterations: 1_000 })
			expect(await web.decrypt(webSalted)).toEqual({ ok: 'web' })
			const nodeSalted = node.encryptSync({ ok: 'node' }, { kdfIterations: 1_000 })
			expect(node.decryptSync(nodeSalted)).toEqual({ ok: 'node' })
			const cbcSalted = await cbc.encrypt({ ok: 'cbc' }, { kdfIterations: 1_000 })
			expect(await cbc.decrypt(cbcSalted)).toEqual({ ok: 'cbc' })
		})

		it('rejects saltless PBKDF2/HKDF envelopes in reencryptBatch', async () => {
			const rowPbkdf2 = {
				id: 'row-1',
				updatedAt: 1,
				secret: { ...saltlessGcmPbkdf2, kid: 'v1' }
			}
			const rowHkdf = {
				id: 'row-2',
				updatedAt: 1,
				secret: { ...saltlessGcmHkdf, kid: 'v1' }
			}

			await expect(
				reencryptBatch([rowPbkdf2], {
					targetKid: 'v2',
					keyring: { v1: secret, v2: 'new-passphrase' },
					encryptedFields: ['secret'],
					kdfIterations: 1_000
				})
			).rejects.toThrow(/ERR_MISSING_KDF_SALT/)

			await expect(
				reencryptBatch([rowHkdf], {
					targetKid: 'v2',
					keyring: { v1: secret, v2: 'new-passphrase' },
					encryptedFields: ['secret'],
					kdfIterations: 1_000
				})
			).rejects.toThrow(/ERR_MISSING_KDF_SALT/)
		})
	})

	describe('3. Prevent cache poisoning & iteration downgrade; enforce strict outbound/inbound cache isolation', () => {
		const saltlessLowIter: IEncryptedPayload = {
			__encrypted: true,
			alg: 'AES-GCM',
			ciphertext: dummyCiphertext,
			iv: validIv12,
			tag: validTag16,
			kdf: 'PBKDF2',
			iter: 1
		}

		it('does not poison outbound encryption cache or downgrade iterations after failed saltless or valid low-iteration decrypts (WebCrypto GCM & NodeCrypto)', async () => {
			// Reproduce exact TASK-141 scenario: explicit kdfIterations: 600_000 with omitted kdf, non-strict, strict, and keyring
			const webDefault = new CWebCryptoEncryptionProvider(secret, { kdfIterations: 600_000 })
			const webKeyring = new CWebCryptoEncryptionProvider(undefined, {
				keys: { v1: secret },
				activeKid: 'v1',
				kdfIterations: 600_000
			})
			const nodeDefault = new CNodeCryptoEncryptionProvider(secret, { kdfIterations: 600_000 })
			const nodeKeyring = new CNodeCryptoEncryptionProvider(undefined, {
				keys: { v1: secret },
				activeKid: 'v1',
				kdfIterations: 600_000
			})

			// 1. Attempt to decrypt malicious saltless { kdf: 'PBKDF2', iter: 1 } envelopes
			await expect(webDefault.decrypt(saltlessLowIter)).rejects.toThrow(/ERR_MISSING_KDF_SALT/)
			await expect(webKeyring.decrypt({ ...saltlessLowIter, kid: 'v1' }, { strict: true })).rejects.toThrow(/ERR_MISSING_KDF_SALT/)
			expect(() => nodeDefault.decryptSync(saltlessLowIter)).toThrow(/ERR_MISSING_KDF_SALT/)
			await expect(nodeDefault.decrypt(saltlessLowIter)).rejects.toThrow(/ERR_MISSING_KDF_SALT/)
			expect(() => nodeKeyring.decryptSync({ ...saltlessLowIter, kid: 'v1' }, { strict: true })).toThrow(/ERR_MISSING_KDF_SALT/)

			// Outbound primary & keyring caches must remain completely empty after decryption attempts
			expect((webDefault as any)._cachedKey).toBeUndefined()
			expect((webDefault as any)._keyringCache.size).toBe(0)
			expect((webKeyring as any)._cachedKey).toBeUndefined()
			expect((webKeyring as any)._keyringCache.size).toBe(0)
			expect((nodeDefault as any)._cachedKey).toBeUndefined()
			expect((nodeDefault as any)._keyringCache.size).toBe(0)
			expect((nodeKeyring as any)._cachedKey).toBeUndefined()
			expect((nodeKeyring as any)._keyringCache.size).toBe(0)

			// 2. Even a VALID decryption of a lower-iteration (1,000) salted envelope must NEVER populate outbound encrypt caches
			const lowIterSender = new CWebCryptoEncryptionProvider(secret, { kdfIterations: 1_000 })
			const validLowIterEnv = await lowIterSender.encrypt({ msg: 'edge-payload' })
			expect(validLowIterEnv.iter).toBe(1_000)

			expect(await webDefault.decrypt(validLowIterEnv)).toEqual({ msg: 'edge-payload' })
			expect(nodeDefault.decryptSync(validLowIterEnv)).toEqual({ msg: 'edge-payload' })
			expect(await nodeDefault.decrypt(validLowIterEnv)).toEqual({ msg: 'edge-payload' })

			expect((webDefault as any)._cachedKey).toBeUndefined()
			expect((webDefault as any)._keyringCache.size).toBe(0)
			expect((nodeDefault as any)._cachedKey).toBeUndefined()
			expect((nodeDefault as any)._keyringCache.size).toBe(0)

			// 3. Subsequent encrypt calls MUST use configured 600,000 iterations, never downgraded to 1,000
			const webOut = await webDefault.encrypt({ write: 'web' })
			expect(webOut.iter).toBe(600_000)
			const webKeyringOut = await webKeyring.encrypt({ write: 'web-kr' })
			expect(webKeyringOut.iter).toBe(600_000)

			const nodeOutSync = nodeDefault.encryptSync({ write: 'node-sync' })
			expect(nodeOutSync.iter).toBe(600_000)
			const nodeKeyringOut = nodeKeyring.encryptSync({ write: 'node-kr' })
			expect(nodeKeyringOut.iter).toBe(600_000)
		})

		it('isolates outbound _encryptSaltCache from inbound _decryptSaltCache across WebCrypto GCM, NodeCrypto, and CBC', async () => {
			const web = new CWebCryptoEncryptionProvider(secret, { kdfIterations: 1_000 })
			const node = new CNodeCryptoEncryptionProvider(secret, { kdfIterations: 1_000 })
			const cbc = new CWebCryptoAESCBCProvider(secret, { kdfIterations: 1_000 })

			// Outbound encrypt with explicit kdfSalt must NOT populate _decryptSaltCache
			const webEnv = await web.encrypt({ a: 1 }, { kdfSalt: 'explicit-out-salt' })
			expect((web as any)._decryptSaltCache.size).toBe(0)
			expect((web as any)._encryptSaltCache.size).toBe(1)

			const nodeEnv = node.encryptSync({ a: 2 }, { kdfSalt: 'explicit-out-salt' })
			expect((node as any)._decryptSaltCache.size).toBe(0)
			expect((node as any)._encryptSaltCache.size).toBe(1)

			const cbcEnv = await cbc.encrypt({ a: 3 }, { kdfSalt: 'explicit-out-salt' })
			expect((cbc as any)._decryptSaltCache.size).toBe(0)
			expect((cbc as any)._encryptSaltCache.size).toBe(1)

			// Inbound decrypt populates _decryptSaltCache only and leaves _cachedKey/_cachedEncKey untouched
			expect(await web.decrypt(webEnv)).toEqual({ a: 1 })
			expect((web as any)._decryptSaltCache.size).toBe(1)
			expect((web as any)._cachedKey).toBeUndefined()

			expect(node.decryptSync(nodeEnv)).toEqual({ a: 2 })
			expect((node as any)._decryptSaltCache.size).toBe(1)
			expect((node as any)._cachedKey).toBeUndefined()

			expect(await cbc.decrypt(cbcEnv)).toEqual({ a: 3 })
			expect((cbc as any)._decryptSaltCache.size).toBe(1)
			expect((cbc as any)._cachedEncKey).toBeUndefined()

			// clearKeys() evicts all caches (and zeroes Node buffers)
			const cachedNodeEncryptBuf = (node as any)._encryptSaltCache.values().next().value.key as Buffer
			const cachedNodeDecryptBuf = (node as any)._decryptSaltCache.values().next().value.key as Buffer
			web.clearKeys()
			node.clearKeys()
			cbc.clearKeys()

			expect((web as any)._encryptSaltCache.size).toBe(0)
			expect((web as any)._decryptSaltCache.size).toBe(0)
			expect((node as any)._encryptSaltCache.size).toBe(0)
			expect((node as any)._decryptSaltCache.size).toBe(0)
			expect(cachedNodeEncryptBuf.every((b: number) => b === 0)).toBe(true)
			expect(cachedNodeDecryptBuf.every((b: number) => b === 0)).toBe(true)
			expect((cbc as any)._encryptSaltCache.size).toBe(0)
			expect((cbc as any)._decryptSaltCache.size).toBe(0)
		})
	})

	describe('4. Enforce minimum PBKDF2 iteration floor on read & write and respect constructor kdfIterations when kdf is omitted', () => {
		it('rejects salted envelopes with below-minimum iter (1, 0, 999) on decrypt across all providers and reencryptBatch', async () => {
			const web = new CWebCryptoEncryptionProvider(secret)
			const node = new CNodeCryptoEncryptionProvider(secret)
			const cbc = new CWebCryptoAESCBCProvider(secret)

			for (const badIter of [1, 0, -5, 999]) {
				const badGcm: IEncryptedPayload = {
					__encrypted: true,
					alg: 'AES-GCM',
					ciphertext: dummyCiphertext,
					iv: validIv12,
					tag: validTag16,
					kdf: 'PBKDF2',
					salt: validSalt16,
					iter: badIter
				}
				const badCbc: IEncryptedPayload = {
					__encrypted: true,
					alg: 'AES-CBC-256+HMAC-SHA-256',
					ciphertext: dummyCiphertext,
					iv: validIv16,
					tag: validTag32,
					kdf: 'PBKDF2',
					salt: validSalt16,
					iter: badIter
				}

				await expect(web.decrypt(badGcm)).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
				await expect(node.decrypt(badGcm)).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
				expect(() => node.decryptSync(badGcm)).toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
				await expect(cbc.decrypt(badCbc)).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)

				await expect(
					reencryptBatch([{ id: 1, updatedAt: 1, secret: { ...badGcm, kid: 'v1' } }], {
						targetKid: 'v2',
						keyring: { v1: secret, v2: 'new-pass' },
						encryptedFields: ['secret'],
						kdfIterations: 1_000
					})
				).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			}
		})

		it('rejects below-minimum kdfIterations on write across providers, CKeyManager, CWebCryptoStreamCipher, and reencryptBatch while respecting valid constructor kdfIterations (100_000) when kdf is omitted', async () => {
			// Negative: below-minimum write iterations rejected everywhere
			const webLow = new CWebCryptoEncryptionProvider(secret, { kdfIterations: 1 })
			const nodeLow = new CNodeCryptoEncryptionProvider(secret, { kdfIterations: 1 })
			const cbcLow = new CWebCryptoAESCBCProvider(secret, { kdfIterations: 1 })

			await expect(webLow.encrypt({ x: 1 })).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			await expect(nodeLow.encrypt({ x: 1 })).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			expect(() => nodeLow.encryptSync({ x: 1 })).toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			await expect(cbcLow.encrypt({ x: 1 })).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			await expect(CKeyManager.deriveKey(secret, { kdf: 'pbkdf2', iterations: 1 })).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			await expect(
				runStream([new TextEncoder().encode('hello')], createEncryptionStream({ key: secret, kdfIterations: 1 }))
			).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			await expect(
				reencryptBatch([{ id: 1, updatedAt: 1, secret: 'plain' }], {
					targetKid: 'v2',
					keyring: { v2: secret },
					encryptedFields: ['secret'],
					kdfIterations: 1
				})
			).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)

			// Positive: constructor kdfIterations: 100_000 is respected even when `kdf` option is omitted
			const webEdge = new CWebCryptoEncryptionProvider(secret, { kdfIterations: 100_000 })
			const nodeEdge = new CNodeCryptoEncryptionProvider(secret, { kdfIterations: 100_000 })
			const cbcEdge = new CWebCryptoAESCBCProvider(secret, { kdfIterations: 100_000 })

			const webEdgeEnv = await webEdge.encrypt({ edge: 'web' })
			expect(webEdgeEnv.iter).toBe(100_000)
			expect(await webEdge.decrypt(webEdgeEnv)).toEqual({ edge: 'web' })

			const nodeEdgeEnv = nodeEdge.encryptSync({ edge: 'node' })
			expect(nodeEdgeEnv.iter).toBe(100_000)
			expect(nodeEdge.decryptSync(nodeEdgeEnv)).toEqual({ edge: 'node' })

			const cbcEdgeEnv = await cbcEdge.encrypt({ edge: 'cbc' })
			expect(cbcEdgeEnv.iter).toBe(100_000)
			expect(await cbcEdge.decrypt(cbcEdgeEnv)).toEqual({ edge: 'cbc' })

			// Stream cipher also rejects below-minimum iterations on decryption stream with ERR_INSUFFICIENT_KDF_ITERATIONS
			const encryptedStream = await runStream(
				[new TextEncoder().encode('stream-data')],
				createEncryptionStream({ key: secret, kdfIterations: 100_000 })
			)
			await expect(
				runStream([encryptedStream], createDecryptionStream({ key: secret, kdfIterations: 1 }))
			).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			const decryptedStream = await runStream(
				[encryptedStream],
				createDecryptionStream({ key: secret, kdfIterations: 100_000 })
			)
			expect(new TextDecoder().decode(decryptedStream)).toBe('stream-data')
		})
	})

	describe('5. Salt budget cannot be bypassed via saltless envelopes or empty salt keys', () => {
		it('rejects batches of saltless PBKDF2 envelopes with varying iteration counts without invoking PBKDF2', async () => {
			const web = new CWebCryptoEncryptionProvider(secret, { maxSaltDerivations: 2 })
			const node = new CNodeCryptoEncryptionProvider(secret, { maxSaltDerivations: 2 })

			const saltlessBatch = Array.from({ length: 10 }, (_, i) => ({
				id: i + 1,
				secret: {
					__encrypted: true,
					alg: 'AES-GCM',
					ciphertext: dummyCiphertext,
					iv: validIv12,
					tag: validTag16,
					kdf: 'PBKDF2',
					iter: 1_000 + i
				} as IEncryptedPayload
			}))

			const deriveSpy = vi.spyOn(CKeyManager, 'deriveKey')
			try {
				const webResult = await web.decrypt(saltlessBatch, { fields: ['secret'], onDecryptError: true })
				expect(deriveSpy).not.toHaveBeenCalled()
				for (const row of webResult) {
					expect(row.secret).toBe('[⚠ Decryption Error]')
					expect(String(row.__decryptErrors?.secret?.message)).toContain('ERR_MISSING_KDF_SALT')
				}

				const nodeSyncResult = node.decryptSync(saltlessBatch, { fields: ['secret'], onDecryptError: true })
				for (const row of nodeSyncResult) {
					expect(row.secret).toBe('[⚠ Decryption Error]')
					expect(String(row.__decryptErrors?.secret?.message)).toContain('ERR_MISSING_KDF_SALT')
				}
			} finally {
				deriveSpy.mockRestore()
			}
		})

		it('rejects empty saltKey in claimSaltDerivationSlotSync and acquireSaltDerivationSlot when budget is active', async () => {
			const budgetOpts = attachSaltDerivationBudget({ strict: true, maxSaltDerivations: 2 })
			expect(() => claimSaltDerivationSlotSync(budgetOpts, '')).toThrow(/ERR_MISSING_KDF_SALT/)
			await expect(acquireSaltDerivationSlot(budgetOpts, '', async () => 'nope')).rejects.toThrow(/ERR_MISSING_KDF_SALT/)

			// Positive: valid distinct keys consume budget normally and enforce hard cap
			claimSaltDerivationSlotSync(budgetOpts, 'salt-a')
			claimSaltDerivationSlotSync(budgetOpts, 'salt-b')
			expect(() => claimSaltDerivationSlotSync(budgetOpts, 'salt-c')).toThrow(/ERR_KDF_SALT_LIMIT_EXCEEDED/)
		})
	})
})

