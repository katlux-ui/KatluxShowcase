import { describe, it, expect, vi } from 'vitest'
import { CWebCryptoEncryptionProvider } from './CWebCryptoEncryptionProvider'
import { CNodeCryptoEncryptionProvider } from './CNodeCryptoEncryptionProvider'
import { CWebCryptoAESCBCProvider } from './CWebCryptoAESCBCProvider'
import { CSearchIndex } from './CSearchIndex'
import { CKeyManager } from './CKeyManager'

const randomBytesSpy = vi.fn()

vi.mock('node:crypto', async (importOriginal) => {
	const actual = await importOriginal<typeof import('node:crypto')>()
	return {
		...actual,
		randomBytes: (...args: any[]) => {
			randomBytesSpy(...args)
			return (actual.randomBytes as any)(...args)
		}
	}
})

describe('C5: IV & Nonce Uniqueness Security Integration Tests (TASK-025-5)', () => {
	const secretKey = '32-bytes-super-secret-key-katlux!'
	const testPayload = { message: 'confidential payroll record', salary: 125000 }

	describe('GCM IV Uniqueness (WebCrypto & Node)', () => {
		it('generates 10,000 globally unique, 12-byte IVs and distinct ciphertexts in CNodeCryptoEncryptionProvider', () => {
			const provider = new CNodeCryptoEncryptionProvider(secretKey)
			const iterations = 10000
			const ivs: string[] = []
			const ciphertexts: string[] = []

			for (let i = 0; i < iterations; i++) {
				const env = provider.encryptValueSync(testPayload)
				ivs.push(env.iv!)
				ciphertexts.push(env.ciphertext)
			}

			// 1. Strict size uniqueness: zero duplicates among 10,000 encryptions
			expect(ivs).toHaveLength(iterations)
			const uniqueIvs = new Set(ivs)
			expect(uniqueIvs.size).toBe(iterations)

			// 2. Strict ciphertext diversity (different IVs produce completely distinct ciphertext buffers)
			const uniqueCiphertexts = new Set(ciphertexts)
			expect(uniqueCiphertexts.size).toBe(iterations)

			// 3. Exactly 12 bytes (96 bits) standard GCM nonce length
			const sampleIvBytes = CKeyManager.fromBase64(ivs[0])
			expect(sampleIvBytes.byteLength).toBe(12)
			const lastIvBytes = CKeyManager.fromBase64(ivs[iterations - 1])
			expect(lastIvBytes.byteLength).toBe(12)
		})

		it('generates 10,000 globally unique, 12-byte IVs and distinct ciphertexts in CWebCryptoEncryptionProvider', async () => {
			const provider = new CWebCryptoEncryptionProvider(secretKey)
			await provider.warmupKey()

			const iterations = 10000
			const chunkSize = 1000
			const ivs: string[] = []
			const ciphertexts: string[] = []

			for (let i = 0; i < iterations; i += chunkSize) {
				const batchPromises = Array.from({ length: chunkSize }, () => provider.encryptValue(testPayload))
				const results = await Promise.all(batchPromises)
				for (const res of results) {
					ivs.push(res.iv!)
					ciphertexts.push(res.ciphertext)
				}
			}

			// 1. Strict size uniqueness: zero duplicates among 10,000 encryptions
			expect(ivs).toHaveLength(iterations)
			const uniqueIvs = new Set(ivs)
			expect(uniqueIvs.size).toBe(iterations)

			// 2. Strict ciphertext diversity
			const uniqueCiphertexts = new Set(ciphertexts)
			expect(uniqueCiphertexts.size).toBe(iterations)

			// 3. Exactly 12 bytes
			const sampleIvBytes = CKeyManager.fromBase64(ivs[0])
			expect(sampleIvBytes.byteLength).toBe(12)
			const midIvBytes = CKeyManager.fromBase64(ivs[5000])
			expect(midIvBytes.byteLength).toBe(12)
		})
	})

	describe('AES-CBC IV Uniqueness', () => {
		it('generates strictly unique, 16-byte IVs and distinct ciphertexts in CWebCryptoAESCBCProvider', async () => {
			const provider = new CWebCryptoAESCBCProvider(secretKey)
			await provider.warmupKey()

			const iterations = 1000
			const chunkSize = 200
			const ivs: string[] = []
			const ciphertexts: string[] = []

			for (let i = 0; i < iterations; i += chunkSize) {
				const batchPromises = Array.from({ length: chunkSize }, () => provider.encryptValue(testPayload))
				const results = await Promise.all(batchPromises)
				for (const res of results) {
					ivs.push(res.iv!)
					ciphertexts.push(res.ciphertext)
				}
			}

			// 1. All IVs are strictly unique
			expect(ivs).toHaveLength(iterations)
			const uniqueIvs = new Set(ivs)
			expect(uniqueIvs.size).toBe(iterations)

			// 2. All ciphertexts are distinct
			const uniqueCiphertexts = new Set(ciphertexts)
			expect(uniqueCiphertexts.size).toBe(iterations)

			// 3. Exactly 16 bytes (128 bits) standard AES-CBC IV length
			const sampleIvBytes = CKeyManager.fromBase64(ivs[0])
			expect(sampleIvBytes.byteLength).toBe(16)
			const lastIvBytes = CKeyManager.fromBase64(ivs[iterations - 1])
			expect(lastIvBytes.byteLength).toBe(16)
		})
	})

	describe('Field-Level & Bulk/Batch Distinct IVs', () => {
		it('generates 20 distinct IVs across 20 sibling encrypted fields in a single record', async () => {
			const fieldCount = 20
			const record: Record<string, string> = { id: 'rec-sibling-101' }
			const fields: string[] = []
			for (let i = 1; i <= fieldCount; i++) {
				const fieldName = `field_${i}`
				record[fieldName] = `Sensitive-Value-${i}`
				fields.push(fieldName)
			}

			// 1. CWebCryptoEncryptionProvider
			const webCryptoProvider = new CWebCryptoEncryptionProvider(secretKey)
			await webCryptoProvider.warmupKey()
			const webCryptoResult = await webCryptoProvider.encrypt(record, { fields })
			const webCryptoIvs = fields.map(f => webCryptoResult[f].iv)
			expect(new Set(webCryptoIvs).size).toBe(fieldCount)
			for (const iv of webCryptoIvs) {
				expect(CKeyManager.fromBase64(iv).byteLength).toBe(12)
			}

			// 2. CNodeCryptoEncryptionProvider (sync & async)
			const nodeProvider = new CNodeCryptoEncryptionProvider(secretKey)
			const nodeAsyncResult = await nodeProvider.encrypt(record, { fields })
			const nodeAsyncIvs = fields.map(f => nodeAsyncResult[f].iv)
			expect(new Set(nodeAsyncIvs).size).toBe(fieldCount)
			for (const iv of nodeAsyncIvs) {
				expect(CKeyManager.fromBase64(iv).byteLength).toBe(12)
			}

			const nodeSyncResult = nodeProvider.encryptSync(record, { fields })
			const nodeSyncIvs = fields.map(f => nodeSyncResult[f].iv)
			expect(new Set(nodeSyncIvs).size).toBe(fieldCount)
			for (const iv of nodeSyncIvs) {
				expect(CKeyManager.fromBase64(iv).byteLength).toBe(12)
			}

			// 3. CWebCryptoAESCBCProvider
			const cbcProvider = new CWebCryptoAESCBCProvider(secretKey)
			await cbcProvider.warmupKey()
			const cbcResult = await cbcProvider.encrypt(record, { fields })
			const cbcIvs = fields.map(f => cbcResult[f].iv)
			expect(new Set(cbcIvs).size).toBe(fieldCount)
			for (const iv of cbcIvs) {
				expect(CKeyManager.fromBase64(iv).byteLength).toBe(16)
			}
		})

		it('generates independent IVs per element in bulk/batch array encryption', async () => {
			const rowCount = 50
			const rows = Array.from({ length: rowCount }, (_, i) => ({
				id: `row-${i}`,
				secret: 'identical-secret-payload-across-all-rows'
			}))

			const provider = new CWebCryptoEncryptionProvider(secretKey)
			await provider.warmupKey()
			const encryptedRows = await provider.encrypt(rows, { fields: ['secret'] })

			expect(encryptedRows).toHaveLength(rowCount)
			const ivs = encryptedRows.map((r: any) => r.secret.iv)
			expect(new Set(ivs).size).toBe(rowCount)

			// All ciphertexts must be distinct despite identical plaintext
			const ciphertexts = encryptedRows.map((r: any) => r.secret.ciphertext)
			expect(new Set(ciphertexts).size).toBe(rowCount)
		})
	})

	describe('RNG Invocation Verification', () => {
		it('invokes cryptographically secure RNG once per encryption operation in WebCrypto and Node', async () => {
			// 1. WebCrypto: crypto.getRandomValues must be called per operation
			const getRandomValuesSpy = vi.spyOn(globalThis.crypto, 'getRandomValues')
			const webCryptoProvider = new CWebCryptoEncryptionProvider(secretKey)
			await webCryptoProvider.warmupKey()

			const initialCalls = getRandomValuesSpy.mock.calls.length
			const opCount = 10

			for (let i = 0; i < opCount; i++) {
				await webCryptoProvider.encryptValue(`test-data-${i}`)
			}

			const callsAfter = getRandomValuesSpy.mock.calls.length
			// Every operation MUST invoke getRandomValues to obtain fresh IV
			expect(callsAfter - initialCalls).toBeGreaterThanOrEqual(opCount)

			getRandomValuesSpy.mockRestore()

			// 2. Node: crypto.randomBytes must be called with length 12
			randomBytesSpy.mockClear()
			const nodeProvider = new CNodeCryptoEncryptionProvider(secretKey)

			for (let i = 0; i < opCount; i++) {
				nodeProvider.encryptValueSync(`test-data-${i}`)
			}

			expect(randomBytesSpy.mock.calls.length).toBeGreaterThanOrEqual(opCount)

			// Check that 12 bytes was requested for GCM IVs
			const has12ByteCall = randomBytesSpy.mock.calls.some(([len]) => len === 12)
			expect(has12ByteCall).toBe(true)
		})
	})

	describe('Deterministic Search Tokens vs IV Segregation', () => {
		it('ensures CSearchIndex blind index tokens are deterministic by design and strictly segregated from IVs', async () => {
			const searchIndex = new CSearchIndex(secretKey, ['searchField'])
			const searchTerm = 'Alice Smith'

			// 1. Blind index token must be completely deterministic for exact search
			const token1 = await searchIndex.computeToken(searchTerm)
			const token2 = await searchIndex.computeToken(searchTerm)
			expect(token1).toBe(token2)
			expect(typeof token1).toBe('string')
			expect(token1.length).toBe(64) // HMAC-SHA256 hex string

			// 2. Encryption provider encrypts the same term non-deterministically
			const provider = new CWebCryptoEncryptionProvider(secretKey)
			const env1 = await provider.encryptValue(searchTerm)
			const env2 = await provider.encryptValue(searchTerm)

			// IVs and ciphertexts are completely non-deterministic and independent
			expect(env1.iv).not.toBe(env2.iv)
			expect(env1.ciphertext).not.toBe(env2.ciphertext)

			// Search token has no IV attribute and cannot be used as an encrypted envelope
			expect((token1 as any).iv).toBeUndefined()
			expect((token1 as any).__encrypted).toBeUndefined()
			expect(provider.isEncrypted(token1)).toBe(false)
		})
	})
})
