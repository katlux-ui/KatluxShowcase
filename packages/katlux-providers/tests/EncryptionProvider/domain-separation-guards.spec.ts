import { describe, it, expect, vi, beforeEach } from 'vitest'
import { CKeyManager } from '../../services/EncryptionProvider/CKeyManager'
import { CSearchIndex } from '../../services/EncryptionProvider/CSearchIndex'
import { reencryptBatch } from '../../services/EncryptionProvider/reencryptDataset'
import { CFlatClientDataProvider } from '../../services/DataProvider/CFlatClientDataProvider'
import { EDataFilterOperator } from '../../services/types'
import { CWebCryptoEncryptionProvider } from '../../services/EncryptionProvider/CWebCryptoEncryptionProvider'
import type { IBlindIndexKeyring } from '../../services/EncryptionProvider/types'

describe('Searchable Encryption Domain Separation, Ingest Validation, Sorting Guards & Migration', () => {
	let hmacKey: CryptoKey

	beforeEach(async () => {
		hmacKey = await CKeyManager.deriveBlindIndexHmacKey('super-secret-hmac-seed-for-testing-123')
	})

	describe('1. Cryptographic Domain Separation in CKeyManager', () => {
		it('prevents cross-field collisions for identical term values', async () => {
			const billingToken = await CKeyManager.computeBlindIndex('NYC', hmacKey, {
				field: 'billing_city',
				type: 'eq'
			})
			const shippingToken = await CKeyManager.computeBlindIndex('NYC', hmacKey, {
				field: 'shipping_city',
				type: 'eq'
			})

			expect(billingToken).toBeDefined()
			expect(shippingToken).toBeDefined()
			expect(billingToken).toHaveLength(64)
			expect(shippingToken).toHaveLength(64)
			// Cross-field domain separation ensures tokens differ
			expect(billingToken).not.toBe(shippingToken)
		})

		it('prevents cross-type collisions between exact-match and trigram tokens', async () => {
			const exactToken = await CKeyManager.computeBlindIndex('NYC', hmacKey, {
				field: 'city',
				type: 'eq'
			})
			const trigramToken = await CKeyManager.computeBlindIndex('NYC', hmacKey, {
				field: 'city',
				type: 'tri'
			})

			expect(exactToken).not.toBe(trigramToken)
		})

		it('prevents type collisions when field is omitted', async () => {
			const eqToken = await CKeyManager.computeBlindIndex('NYC', hmacKey, { type: 'eq' })
			const triToken = await CKeyManager.computeBlindIndex('NYC', hmacKey, { type: 'tri' })

			expect(eqToken).not.toBe(triToken)
		})

		it('maintains backward compatibility when domain context is not supplied', async () => {
			const token1 = await CKeyManager.computeBlindIndex('ACME Corp', hmacKey)
			const token2 = await CKeyManager.computeBlindIndex(' acme corp ', hmacKey)

			expect(token1).toBe(token2)
			expect(token1).toHaveLength(64)
		})
	})

	describe('2. Sorting Guard on Encrypted Columns (ADataProvider.setSortList)', () => {
		it('emits a development warning when sorting on an encrypted column without shadow buckets', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			const provider = new CFlatClientDataProvider({
				encryption: {
					enabled: true,
					key: 'test-encryption-key-phrase',
					fields: ['salary', 'ssn']
				}
			})

			provider.setSortList([{ field: 'salary', direction: 'asc' }])

			expect(warnSpy).toHaveBeenCalledWith(
				expect.stringContaining('Direct sorting on encrypted column "salary" is not supported without shadow buckets')
			)

			warnSpy.mockRestore()
		})

		it('does NOT warn when sorting on a non-encrypted column', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			const provider = new CFlatClientDataProvider({
				encryption: {
					enabled: true,
					key: 'test-encryption-key-phrase',
					fields: ['salary', 'ssn']
				}
			})

			provider.setSortList([{ field: 'id', direction: 'asc' }])

			expect(warnSpy).not.toHaveBeenCalled()
			warnSpy.mockRestore()
		})

		it('does NOT warn when sorting on an encrypted column configured with a shadow bucket', () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})

			const provider = new CFlatClientDataProvider({
				encryption: {
					enabled: true,
					key: 'test-encryption-key-phrase',
					fields: ['salary'],
					rangeBuckets: {
						salary: { type: 'stepped', step: 10000, allowSensitiveBucket: true }
					}
				} as any
			})

			provider.setSortList([{ field: 'salary', direction: 'asc' }])

			expect(warnSpy).not.toHaveBeenCalled()
			warnSpy.mockRestore()
		})
	})

	describe('3. Ingest Validation for Pre-Computed Blind Index Tokens', () => {
		it('accepts and indexes valid 64-character lowercase hex HMAC-SHA256 tokens', async () => {
			const index = new CSearchIndex('test-hmac-key', ['tin'])
			const validToken = 'a'.repeat(64)

			const row = {
				id: 1,
				tin: { __encrypted: true, ciphertext: 'mock', iv: 'mock' },
				tin_bidx: validToken
			}

			await index.indexRow(row)

			const entry = index.getEntry(row, 'tin')
			expect(entry).toBeDefined()
			expect(entry?.token).toBe(validToken)
		})

		it('rejects and warns on malformed or non-hex pre-computed tokens', async () => {
			const warnSpy = vi.spyOn(console, 'warn').mockImplementation(() => {})
			const index = new CSearchIndex('test-hmac-key', ['tin'])

			const rowInvalidLen = {
				id: 2,
				tin: { __encrypted: true, ciphertext: 'mock', iv: 'mock' },
				tin_bidx: 'tooshort'
			}

			await index.indexRow(rowInvalidLen)

			const entry = index.getEntry(rowInvalidLen, 'tin')
			expect(entry).toBeUndefined()
			expect(warnSpy).toHaveBeenCalledWith(
				expect.stringContaining('does not match valid 64-character lowercase hex format')
			)

			warnSpy.mockRestore()
		})
	})

	describe('4. Trigram Migration Support in reencryptBatch', () => {
		it('re-indexes trigram substring tokens under the target key during key rotation', async () => {
			const dataKeyV1 = await CKeyManager.generateAESKey()
			const dataKeyV2 = await CKeyManager.generateAESKey()

			const hmacV1 = await CKeyManager.deriveBlindIndexHmacKey('hmac-seed-v1')
			const hmacV2 = await CKeyManager.deriveBlindIndexHmacKey('hmac-seed-v2')

			const blindKeyring: IBlindIndexKeyring = {
				activeKid: 'bidx-v2',
				keys: {
					'bidx-v1': { key: hmacV1, status: 'search-only' },
					'bidx-v2': { key: hmacV2, status: 'active' }
				}
			}

			const cipherV1 = new CWebCryptoEncryptionProvider(dataKeyV1)
			const encryptedEnvelope = await cipherV1.encryptValue('Supercalifragilistic', { kid: 'v1' })

			const row = {
				id: 101,
				bio: encryptedEnvelope,
				updatedAt: 1
			}

			const result = await reencryptBatch([row], {
				targetKid: 'v2',
				keyring: { v1: dataKeyV1, v2: dataKeyV2 },
				encryptedFields: ['bio'],
				trigramFields: ['bio'],
				allowUnboundAadFallback: true,
				blindIndex: {
					fields: ['bio'],
					keyring: blindKeyring
				}
			})

			expect(result.migratedCount).toBe(1)
			const patch: any = result.rows[0].patch
			expect(patch.bio_bidx).toBeDefined()
			expect(patch.bio_trigrams).toBeDefined()
			expect(Array.isArray(patch.bio_trigrams)).toBe(true)
			expect((patch.bio_trigrams as string[]).length).toBeGreaterThan(0)

			// Verify all generated trigram tokens are valid 64-char hex strings
			for (const token of patch.bio_trigrams as string[]) {
				expect(token).toMatch(/^[a-f0-9]{64}$/)
			}

			// Verify trigrams were generated using active key bidx-v2
			const expectedFirstTrigramToken = await CKeyManager.computeWriteBlindIndex('sup', blindKeyring, {
				field: 'bio',
				type: 'tri'
			})
			expect(patch.bio_trigrams).toContain(expectedFirstTrigramToken)
		})
	})
})
