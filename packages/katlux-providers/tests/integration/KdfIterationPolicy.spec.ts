import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CWebCryptoEncryptionProvider } from '#providers/EncryptionProvider/CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from '#providers/EncryptionProvider/CNodeCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from '#providers/EncryptionProvider/CWebCryptoAESCBCProvider'
import {
	createEncryptionStream,
	createDecryptionStream,
	encryptBlob,
	decryptBlob
} from '#providers/EncryptionProvider/CWebCryptoStreamCipher'
import { EncryptionProviderFactory } from '#providers/EncryptionProvider/encryptionFactory'
import { CKeyManager } from '#providers/EncryptionProvider/CKeyManager'
import { CSearchIndex } from '#providers/EncryptionProvider/CSearchIndex'
import { reencryptBatch } from '#providers/EncryptionProvider/reencryptDataset'
import {
	MIN_PBKDF2_ITERATIONS,
	DEFAULT_PBKDF2_ITERATIONS,
	resolveAndValidatePbkdf2Iterations
} from '#providers/EncryptionProvider/cryptoUtils'

async function runStream(
	inputChunks: Uint8Array[],
	transformStream: TransformStream<Uint8Array, Uint8Array>
): Promise<Uint8Array> {
	const reader = transformStream.readable.getReader()
	const writer = transformStream.writable.getWriter()

	let writeErr: unknown
	const writePromise = (async () => {
		try {
			for (const chunk of inputChunks) {
				await writer.write(chunk)
			}
			await writer.close()
		} catch (err) {
			writeErr = err
		}
	})()

	const outputChunks: Uint8Array[] = []
	try {
		while (true) {
			const { done, value } = await reader.read()
			if (done) break
			if (value) outputChunks.push(value)
		}
	} finally {
		await writePromise
	}

	if (writeErr) throw writeErr

	const totalLen = outputChunks.reduce((acc, chunk) => acc + chunk.byteLength, 0)
	const result = new Uint8Array(totalLen)
	let offset = 0
	for (const chunk of outputChunks) {
		result.set(chunk, offset)
		offset += chunk.byteLength
	}
	return result
}

describe('KDF Iteration Policy', () => {
	const secret = 'kdf-policy-passphrase-secret-key!'
	const hmacSecret = 'kdf-policy-dedicated-hmac-secret!'

	beforeEach(() => {
		CKeyManager.clearBlindIndexKeyCache()
	})

	describe('Constructor kdfIterations respected when kdf is omitted', () => {
		it('uses explicit valid constructor kdfIterations (100_000) in WebCrypto GCM, Node (async + sync), and CBC even when kdf is omitted', async () => {
			const webProvider = new CWebCryptoEncryptionProvider(secret, { kdfIterations: 100_000 })
			const nodeProvider = new CNodeCryptoEncryptionProvider(secret, { kdfIterations: 100_000 })
			const cbcProvider = new CWebCryptoAESCBCProvider(secret, { kdfIterations: 100_000 })

			const webEnv = await webProvider.encrypt({ runtime: 'edge-web' })
			expect(webEnv.kdf).toBe('PBKDF2')
			expect(webEnv.iter).toBe(100_000)
			expect(await webProvider.decrypt(webEnv)).toEqual({ runtime: 'edge-web' })

			const nodeSyncEnv = nodeProvider.encryptSync({ runtime: 'node-sync' })
			expect(nodeSyncEnv.kdf).toBe('PBKDF2')
			expect(nodeSyncEnv.iter).toBe(100_000)
			expect(nodeProvider.decryptSync(nodeSyncEnv)).toEqual({ runtime: 'node-sync' })

			const nodeAsyncEnv = await nodeProvider.encrypt({ runtime: 'node-async' })
			expect(nodeAsyncEnv.kdf).toBe('PBKDF2')
			expect(nodeAsyncEnv.iter).toBe(100_000)
			expect(await nodeProvider.decrypt(nodeAsyncEnv)).toEqual({ runtime: 'node-async' })

			const cbcEnv = await cbcProvider.encrypt({ runtime: 'edge-cbc' })
			expect(cbcEnv.kdf).toBe('PBKDF2')
			expect(cbcEnv.iter).toBe(100_000)
			expect(await cbcProvider.decrypt(cbcEnv)).toEqual({ runtime: 'edge-cbc' })
		})

		it('preserves constructor kdfIterations across static .create() helpers and EncryptionProviderFactory when kdf is omitted', async () => {
			const webCreated = CWebCryptoEncryptionProvider.create({ key: secret, kdfIterations: 100_000 })
			const nodeCreated = CNodeCryptoEncryptionProvider.create({ key: secret, kdfIterations: 100_000 })
			const factoryDefault = EncryptionProviderFactory.create({ key: secret, kdfIterations: 100_000 })
			const factoryGcm = EncryptionProviderFactory.aesGcm({ key: secret, kdfIterations: 100_000 })
			const factoryNode = EncryptionProviderFactory.node({ key: secret, kdfIterations: 100_000 })
			const factoryCbc = EncryptionProviderFactory.aesCbc({ key: secret, kdfIterations: 100_000 })

			const [e1, e2, e3, e4, e5, e6] = await Promise.all([
				webCreated.encrypt({ p: 1 }),
				nodeCreated.encrypt({ p: 2 }),
				factoryDefault.encrypt({ p: 3 }),
				factoryGcm.encrypt({ p: 4 }),
				factoryNode.encrypt({ p: 5 }),
				factoryCbc.encrypt({ p: 6 })
			])

			for (const env of [e1, e2, e3, e4, e5, e6]) {
				expect(env.kdf).toBe('PBKDF2')
				expect(env.iter).toBe(100_000)
			}
		})

		it('warms up and caches outbound keys at constructor kdfIterations (100_000) when kdf is omitted', async () => {
			const webProvider = new CWebCryptoEncryptionProvider(secret, { kdfIterations: 100_000 })
			await webProvider.warmupKey()

			const deriveSpy = vi.spyOn(CKeyManager, 'deriveKey')
			try {
				const env = await webProvider.encrypt({ warmed: true })
				expect(env.iter).toBe(100_000)
				expect(deriveSpy).not.toHaveBeenCalled()
			} finally {
				deriveSpy.mockRestore()
			}

			const nodeProvider = new CNodeCryptoEncryptionProvider(secret, { kdfIterations: 100_000 })
			nodeProvider.warmupKeySync()
			const nodeEnv = nodeProvider.encryptSync({ warmed: true })
			expect(nodeEnv.iter).toBe(100_000)
			expect(nodeProvider.decryptSync(nodeEnv)).toEqual({ warmed: true })
		})

		it('forwards constructor and per-call kdfIterations into computeBlindIndex and CSearchIndex', async () => {
			const webProvider = new CWebCryptoEncryptionProvider(secret, {
				hmacKey: hmacSecret,
				kdfIterations: 100_000
			})
			const directKey100k = await CKeyManager.deriveBlindIndexHmacKey(hmacSecret, { kdfIterations: 100_000 })
			const expectedToken = await CKeyManager.computeBlindIndex('alice@example.com', directKey100k, { field: 'email' })

			const providerToken = await webProvider.computeBlindIndex('alice@example.com', { field: 'email' })
			expect(providerToken).toBe(expectedToken)

			// Per-call options object containing only kdfIterations is recognized as options (not keyMaterial)
			const directKeyMin = await CKeyManager.deriveBlindIndexHmacKey(hmacSecret, { kdfIterations: MIN_PBKDF2_ITERATIONS })
			const expectedUnscopedMin = await CKeyManager.computeBlindIndex('alice@example.com', directKeyMin)
			const perCallToken = await webProvider.computeBlindIndex('alice@example.com', { kdfIterations: MIN_PBKDF2_ITERATIONS })
			expect(perCallToken).toBe(expectedUnscopedMin)

			const searchIndex = new CSearchIndex(hmacSecret, ['email'], { kdfIterations: 100_000 })
			const indexToken = await searchIndex.computeToken('alice@example.com', 'email')
			expect(indexToken).toBe(expectedToken)
		})

		it('supports explicit valid kdfIterations (100_000) and self-describing v3 header decryption in CWebCryptoStreamCipher streams and blobs', async () => {
			const payload = new TextEncoder().encode('edge-compatible-stream-payload')
			const encrypted = await runStream(
				[payload],
				createEncryptionStream({ key: secret, kdfIterations: 100_000 })
			)
			const decryptedExplicit = await runStream(
				[encrypted],
				createDecryptionStream({ key: secret, kdfIterations: 100_000 })
			)
			expect(new TextDecoder().decode(decryptedExplicit)).toBe('edge-compatible-stream-payload')

			// Self-describing v3 header allows omitting kdfIterations on decrypt
			const decryptedSelfDescribing = await runStream(
				[encrypted],
				createDecryptionStream({ key: secret })
			)
			expect(new TextDecoder().decode(decryptedSelfDescribing)).toBe('edge-compatible-stream-payload')

			const blob = new Blob(['edge-blob-payload'], { type: 'text/plain' })
			const encryptedBlob = await encryptBlob(blob, { key: secret, kdfIterations: 100_000 })
			const decryptedBlob = await decryptBlob(encryptedBlob, { key: secret }, 'text/plain')
			expect(await decryptedBlob.text()).toBe('edge-blob-payload')
		})
	})

	describe('Below-minimum kdfIterations rejected on write without silent clamping', () => {
		const invalidLowValues = [1, 0, -10, MIN_PBKDF2_ITERATIONS - 1, Number.NaN, 1000.5]

		it('rejects below-minimum, zero, negative, NaN, and non-integer kdfIterations in unified validator', () => {
			for (const invalid of invalidLowValues) {
				expect(() =>
					resolveAndValidatePbkdf2Iterations({ optionsIterations: invalid, context: '[Test]' })
				).toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			}

			expect(resolveAndValidatePbkdf2Iterations({})).toBe(DEFAULT_PBKDF2_ITERATIONS)
			expect(resolveAndValidatePbkdf2Iterations({ optionsIterations: MIN_PBKDF2_ITERATIONS })).toBe(MIN_PBKDF2_ITERATIONS)
			expect(resolveAndValidatePbkdf2Iterations({ defaultIterations: 100_000 })).toBe(100_000)
		})

		it('rejects below-minimum kdfIterations across WebCrypto GCM, Node (async + sync), and CBC on write', async () => {
			for (const low of invalidLowValues) {
				const webLow = new CWebCryptoEncryptionProvider(secret, { kdfIterations: low })
				const nodeLow = new CNodeCryptoEncryptionProvider(secret, { kdfIterations: low })
				const cbcLow = new CWebCryptoAESCBCProvider(secret, { kdfIterations: low })

				await expect(webLow.encrypt({ v: 1 })).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
				await expect(nodeLow.encrypt({ v: 1 })).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
				expect(() => nodeLow.encryptSync({ v: 1 })).toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
				await expect(cbcLow.encrypt({ v: 1 })).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			}
		})

		it('rejects per-call below-minimum kdfIterations override even after valid warmup', async () => {
			const webProvider = new CWebCryptoEncryptionProvider(secret, { kdfIterations: MIN_PBKDF2_ITERATIONS })
			await webProvider.warmupKey()
			await expect(webProvider.encrypt({ v: 1 }, { kdfIterations: 1 })).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)

			const nodeProvider = new CNodeCryptoEncryptionProvider(secret, { kdfIterations: MIN_PBKDF2_ITERATIONS })
			nodeProvider.warmupKeySync()
			expect(() => nodeProvider.encryptSync({ v: 1 }, { kdfIterations: 1 })).toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			await expect(nodeProvider.encrypt({ v: 1 }, { kdfIterations: 0 })).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
		})

		it('rejects below-minimum kdfIterations in CWebCryptoStreamCipher streams and blobs', async () => {
			const sample = new TextEncoder().encode('stream-secret')
			for (const low of [1, 0, -1, 999, Number.NaN]) {
				await expect(
					runStream([sample], createEncryptionStream({ key: secret, kdfIterations: low }))
				).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			}

			const validEncrypted = await runStream(
				[sample],
				createEncryptionStream({ key: secret, kdfIterations: MIN_PBKDF2_ITERATIONS })
			)
			await expect(
				runStream([validEncrypted], createDecryptionStream({ key: secret, kdfIterations: 1 }))
			).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)

			const blob = new Blob(['blob-secret'])
			await expect(encryptBlob(blob, { key: secret, kdfIterations: 1 })).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			const validBlob = await encryptBlob(blob, { key: secret, kdfIterations: MIN_PBKDF2_ITERATIONS })
			await expect(decryptBlob(validBlob, { key: secret, kdfIterations: 1 })).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
		})

		it('rejects below-minimum kdfIterations across CKeyManager, CSearchIndex, computeBlindIndex, and reencryptBatch', async () => {
			for (const low of [1, 0, -5, 999, Number.NaN, 1000.5]) {
				await expect(
					CKeyManager.deriveKey(secret, { kdf: 'pbkdf2', iterations: low })
				).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)

				await expect(
					CKeyManager.deriveAuthAndEncryptionKeys(secret, undefined, { iterations: low })
				).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)

				await expect(
					CKeyManager.deriveBlindIndexHmacKey(hmacSecret, { kdfIterations: low })
				).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
			}

			const lowIndex = new CSearchIndex(hmacSecret, ['email'], { kdfIterations: 1 })
			await expect(lowIndex.computeToken('alice@example.com', 'email')).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)

			const lowProvider = new CWebCryptoEncryptionProvider(secret, { hmacKey: hmacSecret, kdfIterations: 1 })
			await expect(lowProvider.computeBlindIndex('alice@example.com', { field: 'email' })).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)

			const validProvider = new CWebCryptoEncryptionProvider(secret, { hmacKey: hmacSecret, kdfIterations: MIN_PBKDF2_ITERATIONS })
			await expect(validProvider.computeBlindIndex('alice@example.com', { kdfIterations: 1 })).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)

			await expect(
				reencryptBatch([{ id: 1, updatedAt: 1, secret: 'plain' }], {
					targetKid: 'v2',
					keyring: { v2: secret },
					encryptedFields: ['secret'],
					kdfIterations: 1
				})
			).rejects.toThrow(/ERR_INSUFFICIENT_KDF_ITERATIONS/)
		})
	})

	describe('Exact floor and ceiling boundary enforcement', () => {
		it('accepts exact floor (1_000) and rejects values above maxAllowedIterations across providers and blind indexing', async () => {
			const webFloor = new CWebCryptoEncryptionProvider(secret, {
				hmacKey: hmacSecret,
				kdfIterations: MIN_PBKDF2_ITERATIONS,
				maxAllowedIterations: 2_000
			})
			const env = await webFloor.encrypt({ boundary: 'floor' })
			expect(env.iter).toBe(MIN_PBKDF2_ITERATIONS)
			expect(await webFloor.decrypt(env)).toEqual({ boundary: 'floor' })

			const token = await webFloor.computeBlindIndex('alice@example.com', { field: 'email' })
			expect(token).toMatch(/^[0-9a-f]{64}$/)

			// Above ceiling rejected with ERR_EXCESSIVE_KDF_ITERATIONS
			await expect(webFloor.encrypt({ boundary: 'over' }, { kdfIterations: 2_001 })).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
			await expect(webFloor.computeBlindIndex('alice@example.com', { kdfIterations: 2_001 })).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
			await expect(
				CKeyManager.deriveBlindIndexHmacKey(hmacSecret, { kdfIterations: 2_001, maxAllowedIterations: 2_000 })
			).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
			await expect(
				CKeyManager.deriveBlindIndexHmacKey(hmacSecret, { kdfIterations: Number.POSITIVE_INFINITY })
			).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)

			const overIndex = new CSearchIndex(hmacSecret, ['email'], { kdfIterations: 2_001, maxAllowedIterations: 2_000 })
			await expect(overIndex.computeToken('alice@example.com', 'email')).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)

			await expect(
				runStream(
					[new TextEncoder().encode('x')],
					createEncryptionStream({ key: secret, kdfIterations: 2_001, maxAllowedIterations: 2_000 })
				)
			).rejects.toThrow(/ERR_EXCESSIVE_KDF_ITERATIONS/)
		})
	})
})
